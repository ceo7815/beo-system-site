import { createHmac, timingSafeEqual } from "node:crypto";
import { signPayload, verifyPayload } from "./crypto";
import type { Order, PaymentProviderId } from "./types";

const TIMEOUT_MS = 8000;

export type CheckoutStart = {
  provider: PaymentProviderId;
  redirectUrl: string;
  providerRef: string;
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
  const value = (process.env.ACADEMY_PAYMENT_PROVIDER || "test").toLowerCase();
  if (value === "cardcom" || value === "stripe" || value === "test") return value;
  return "test";
}

export async function startCheckout(order: Order, requestUrl: string): Promise<CheckoutStart> {
  const provider = order.provider;
  if (provider === "cardcom") return startCardcom(order, requestUrl);
  if (provider === "stripe") return startStripe(order, requestUrl);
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
