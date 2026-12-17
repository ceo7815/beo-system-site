import { createHmac, timingSafeEqual } from "node:crypto";
import { signPayload, verifyPayload } from "./crypto";
import { academyUrl } from "./public-url";
import type { Order, PaymentProviderId } from "./types";

const TIMEOUT_MS = 8000;

export type CheckoutStart = {
  provider: PaymentProviderId;
  redirectUrl: string;
  providerRef: string;
  chargeFils?: number | null;
  chargeCurrency?: "AED" | null;
};

export type WebhookResult = {
  orderId: string;
  providerRef: string;
  status: "paid" | "failed";
};

function originFrom(requestUrl: string): string {
  const url = new URL(requestUrl);
  return `${url.protocol}//${url.host}`;
}

export function paymentProvider(): PaymentProviderId {
  const value = (process.env.ACADEMY_PAYMENT_PROVIDER || "ziina").toLowerCase();
  if (value === "cardcom" || value === "stripe" || value === "test" || value === "ziina") return value;
  return "ziina";
}

export function ilsToAedRate(): number {
  const rate = Number(process.env.ACADEMY_ILS_TO_AED);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("ziina-rate-missing");
  return rate;
}

/** AED fils for an ILS amount. Ziina charges 100 AED as 10000 fils. Rate is AED per 1 ILS. */
export function ilsToAedFils(ils: number, rate = ilsToAedRate()): number {
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("ziina-rate-missing");
  if (!Number.isFinite(ils) || ils < 0) throw new Error("ziina-rejected");
  return Math.round(ils * rate * 100);
}

const ZIINA_API = "https://api-v2.ziina.com/api";
/** Documented minimum charge is 2 AED. */
export const ZIINA_MIN_FILS = 200;
/** Source IPs from https://docs.ziina.com/api-reference/webhook */
export const ZIINA_WEBHOOK_IPS = ["3.29.184.186", "3.29.190.95", "20.233.47.127", "13.202.161.181"] as const;

export function ziinaClientIp(request: Request): string {
  const cloudflare = request.headers.get("cf-connecting-ip")?.trim() || "";
  if (cloudflare) return cloudflare;
  const forwarded = (request.headers.get("x-forwarded-for") || "").split(",")[0]?.trim() || "";
  return forwarded || request.headers.get("x-real-ip")?.trim() || "";
}

export function verifyZiinaHmac(raw: string, header: string, secret: string): boolean {
  const candidate = header.trim().toLowerCase();
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function startCheckout(order: Order, requestUrl: string): Promise<CheckoutStart> {
  const provider = order.provider;
  if (provider === "cardcom") return startCardcom(order, requestUrl);
  if (provider === "stripe") return startStripe(order, requestUrl);
  if (provider === "ziina") return startZiina(order, requestUrl);
  return startTest(order, requestUrl);
}

function startTest(order: Order, requestUrl: string): CheckoutStart {
  const origin = originFrom(requestUrl);
  const sig = signPayload(`test:${order.id}`);
  return {
    provider: "test",
    providerRef: `test_${order.id}`,
    redirectUrl: `${origin}/academy/checkout/test?order=${encodeURIComponent(order.id)}&sig=${sig}`,
  };
}

export function verifyTestSignature(orderId: string, sig: string): boolean {
  return verifyPayload(`test:${orderId}`, sig);
}

async function startCardcom(order: Order, requestUrl: string): Promise<CheckoutStart> {
  const terminal = process.env.CARDCOM_TERMINAL_NUMBER || "";
  const apiName = process.env.CARDCOM_API_NAME || "";
  const apiPassword = process.env.CARDCOM_API_PASSWORD || "";
  if (!terminal || !apiName || !apiPassword) {
    throw new Error("cardcom-not-configured");
  }
  const origin = originFrom(requestUrl);
  const body = {
    TerminalNumber: Number(terminal),
    ApiName: apiName,
    ApiPassword: apiPassword,
    Amount: order.totalIls,
    Operation: "ChargeOnly",
    ISOCoinId: 1,
    ReturnValue: order.id,
    SuccessRedirectUrl: `${origin}/academy/checkout/return?order=${encodeURIComponent(order.id)}`,
    FailedRedirectUrl: `${origin}/academy/checkout/return?order=${encodeURIComponent(order.id)}&status=failed`,
    WebHookUrl: `${origin}/academy/api/webhooks/cardcom`,
    ProductName: order.items.map((item) => item.title).join(", ").slice(0, 200),
    NumOfPayments: Math.max(1, order.installments || 1),
    Document: { Name: "Beo Academy", Email: "" },
  };
  const response = await fetch("https://secure.cardcom.solutions/api/v11/LowProfile/Create", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("cardcom-http");
  const payload = (await response.json()) as { ResponseCode?: number; LowProfileId?: string; Url?: string; Description?: string };
  if (payload.ResponseCode !== 0 || !payload.Url) {
    throw new Error(payload.Description || "cardcom-rejected");
  }
  return { provider: "cardcom", redirectUrl: payload.Url, providerRef: String(payload.LowProfileId || "") };
}

export async function parseCardcomWebhook(request: Request): Promise<WebhookResult> {
  const secret = process.env.CARDCOM_WEBHOOK_SECRET || "";
  if (!secret) throw new Error("cardcom-not-configured");
  const header = request.headers.get("x-cardcom-secret") || "";
  if (header !== secret) throw new Error("cardcom-signature");
  const text = await request.text();
  const params = text.trim().startsWith("{") ? (JSON.parse(text) as Record<string, string>) : Object.fromEntries(new URLSearchParams(text));
  const orderId = String(params.ReturnValue || params.returnValue || "");
  const code = String(params.ResponseCode || params.responseCode || "");
  const deal = String(params.InternalDealNumber || params.LowProfileId || "");
  if (!orderId) throw new Error("cardcom-order");
  return { orderId, providerRef: deal, status: code === "0" ? "paid" : "failed" };
}

async function startStripe(order: Order, requestUrl: string): Promise<CheckoutStart> {
  // Stripe Checkout here is a single charge. Installments stay on Cardcom and the test provider.
  const secret = process.env.STRIPE_SECRET_KEY || "";
  if (!secret) throw new Error("stripe-not-configured");
  const origin = originFrom(requestUrl);
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("success_url", `${origin}/academy/checkout/return?order=${encodeURIComponent(order.id)}&session_id={CHECKOUT_SESSION_ID}`);
  form.set("cancel_url", `${origin}/academy/checkout?course=${encodeURIComponent(order.courseSlugs[0] || "")}&canceled=1`);
  form.set("client_reference_id", order.id);
  form.set("metadata[orderId]", order.id);
  form.set("line_items[0][quantity]", "1");
  form.set("line_items[0][price_data][currency]", "ils");
  form.set("line_items[0][price_data][unit_amount]", String(order.totalIls * 100));
  form.set("line_items[0][price_data][product_data][name]", order.items.map((item) => item.title).join(" + ").slice(0, 200) || "Beo Academy");
  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/x-www-form-urlencoded" },
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("stripe-http");
  const payload = (await response.json()) as { id?: string; url?: string };
  if (!payload.url || !payload.id) throw new Error("stripe-rejected");
  return { provider: "stripe", redirectUrl: payload.url, providerRef: payload.id };
}

function parseStripeSignature(header: string, raw: string, secret: string): boolean {
  const parts = Object.fromEntries(
    header.split(",").map((piece) => {
      const [key, value] = piece.split("=");
      return [key, value];
    }),
  );
  const timestamp = parts.t;
  const v1 = header
    .split(",")
    .filter((piece) => piece.startsWith("v1="))
    .map((piece) => piece.slice(3));
  if (!timestamp || v1.length === 0) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
  return v1.some((candidate) => {
    const a = Buffer.from(candidate);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

export async function parseStripeWebhook(request: Request): Promise<WebhookResult> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!secret) throw new Error("stripe-not-configured");
  const raw = await request.text();
  const header = request.headers.get("stripe-signature") || "";
  if (!parseStripeSignature(header, raw, secret)) throw new Error("stripe-signature");
  const event = JSON.parse(raw) as {
    type?: string;
    data?: { object?: { metadata?: { orderId?: string }; client_reference_id?: string; id?: string; payment_status?: string } };
  };
  const session = event.data?.object;
  const orderId = session?.metadata?.orderId || session?.client_reference_id || "";
  if (!orderId) throw new Error("stripe-order");
  const paid = event.type === "checkout.session.completed" && session?.payment_status === "paid";
  return { orderId, providerRef: session?.id || "", status: paid ? "paid" : "failed" };
}

/** Ziina rejects charges under 2 AED (200 fils). */
export function ziinaFilsForOrder(totalIls: number, allowMinimumFloor: boolean): number {
  const fils = ilsToAedFils(totalIls);
  if (fils >= ZIINA_MIN_FILS) return fils;
  if (allowMinimumFloor) return ZIINA_MIN_FILS;
  throw new Error("ziina-amount");
}

async function startZiina(order: Order, requestUrl: string): Promise<CheckoutStart> {
  const key = process.env.ZIINA_API_KEY || "";
  if (!key) throw new Error("ziina-not-configured");
  void requestUrl;
  const fils = order.locale === "ar" ? (order.totalAed ?? 0) * 100 : ziinaFilsForOrder(order.totalIls, order.courseSlugs.includes("payment-test"));
  if (fils < ZIINA_MIN_FILS) throw new Error("ziina-amount");
  const locale = order.locale === "ar" ? "ar" : "he";
  const course = order.courseSlugs[0] || "";
  const response = await fetch(`${ZIINA_API}/payment_intent`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      amount: fils,
      currency_code: "AED",
      message: order.items.map((item) => item.title).join(", ").slice(0, 200) || "Beo Academy",
      success_url: academyUrl(`/thank-you?order=${encodeURIComponent(order.id)}&intent={PAYMENT_INTENT_ID}`, locale),
      cancel_url: academyUrl(`/checkout?course=${encodeURIComponent(course)}&canceled=1&intent={PAYMENT_INTENT_ID}`, locale),
      failure_url: academyUrl(`/checkout/return?order=${encodeURIComponent(order.id)}&status=failed&intent={PAYMENT_INTENT_ID}`, locale),
      test: process.env.ZIINA_TEST_MODE === "1",
      operation_id: order.id,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("ziina-http");
  const payload = (await response.json()) as { id?: string; redirect_url?: string };
  if (!payload.id || !payload.redirect_url) throw new Error("ziina-rejected");
  return {
    provider: "ziina",
    redirectUrl: payload.redirect_url,
    providerRef: payload.id,
    chargeFils: fils,
    chargeCurrency: "AED",
  };
}

export async function fetchZiinaIntent(id: string): Promise<{ id: string; status: string; operation_id: string }> {
  const key = process.env.ZIINA_API_KEY || "";
  if (!key) throw new Error("ziina-not-configured");
  if (!/^[\w-]+$/.test(id)) throw new Error("ziina-rejected");
  const response = await fetch(`${ZIINA_API}/payment_intent/${encodeURIComponent(id)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("ziina-http");
  const payload = (await response.json()) as { id?: string; status?: string; operation_id?: string };
  if (!payload.id || !payload.status) throw new Error("ziina-rejected");
  return { id: payload.id, status: payload.status, operation_id: payload.operation_id || "" };
}

export async function parseZiinaWebhook(
  request: Request,
): Promise<{ event: string; intentId: string; operationId: string; status: string }> {
  const secret = process.env.ZIINA_WEBHOOK_SECRET || "";
  if (!secret) throw new Error("ziina-not-configured");
  if (!ZIINA_WEBHOOK_IPS.includes(ziinaClientIp(request) as (typeof ZIINA_WEBHOOK_IPS)[number])) {
    throw new Error("ziina-signature");
  }
  const raw = await request.text();
  const header = request.headers.get("x-hmac-signature") || "";
  if (!header || !verifyZiinaHmac(raw, header, secret)) throw new Error("ziina-signature");
  const payload = JSON.parse(raw) as { event?: string; data?: { id?: string; status?: string; operation_id?: string } };
  const intentId = String(payload.data?.id || "");
  const operationId = String(payload.data?.operation_id || "");
  const status = String(payload.data?.status || "");
  const event = String(payload.event || "");
  if (event === "payment_intent.status.updated" && !intentId && !operationId) throw new Error("ziina-order");
  return { event, intentId, operationId, status };
}
