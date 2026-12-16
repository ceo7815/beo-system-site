import { academyPixelId } from "./meta-id";

const TIMEOUT_MS = 8000;

export type MetaEventName = "PageView" | "ViewContent" | "InitiateCheckout" | "Purchase";
export type MetaCurrency = "ILS" | "AED";

export type MetaEvent = {
  eventName: MetaEventName;
  eventId: string;
  eventSourceUrl?: string;
  value?: number;
  currency?: MetaCurrency;
  contentIds?: string[];
  contentName?: string;
  contentType?: "product";
  clientIp?: string | null;
  userAgent?: string | null;
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  fbp?: string | null;
  fbc?: string | null;
};

export function capiToken(): string {
  return (process.env.ACADEMY_META_CAPI_TOKEN || process.env.META_CAPI_ACCESS_TOKEN || "").trim();
}

export function metaTestEventCode(): string {
  return (process.env.ACADEMY_META_TEST_EVENT_CODE || process.env.META_TEST_EVENT_CODE || "").trim();
}

export function metaConfigured(): boolean {
  return Boolean(academyPixelId()) && Boolean(capiToken());
}

/** Purchase dedup id shared by the thank-you pixel and the server CAPI call. */
export function purchaseEventId(orderId: string): string {
  return orderId;
}

export function commerceValue(order: { locale: "he" | "ar"; totalIls: number; totalAed: number | null }): { value: number; currency: MetaCurrency } {
  if (order.locale === "ar") return { value: order.totalAed ?? 519, currency: "AED" };
  return { value: order.totalIls, currency: "ILS" };
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizePhone(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  return digits;
}

export function normalizeFirstName(value: string): string {
  const first = value.trim().split(/\s+/)[0] || "";
  return first.toLowerCase().replace(/[^\p{L}]/gu, "");
}

export async function sha256(value: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(value).digest("hex");
}

export function clientIpAddress(header: string | null | undefined): string | null {
  const first = (header || "").split(",")[0]?.trim() || "";
  return first || null;
}

export async function buildMetaPayload(event: MetaEvent): Promise<{ data: Record<string, unknown>[]; test_event_code?: string }> {
  const userData: Record<string, string> = {};
  const ip = clientIpAddress(event.clientIp);
  if (ip) userData.client_ip_address = ip;
  if (event.userAgent) userData.client_user_agent = event.userAgent;
  if (event.email && normalizeEmail(event.email)) userData.em = await sha256(normalizeEmail(event.email));
  const phone = event.phone ? normalizePhone(event.phone) : "";
  if (phone) userData.ph = await sha256(phone);
  const firstName = event.firstName ? normalizeFirstName(event.firstName) : "";
  if (firstName) userData.fn = await sha256(firstName);
  if (event.fbp) userData.fbp = event.fbp;
  if (event.fbc) userData.fbc = event.fbc;
  const custom: Record<string, unknown> = {};
  if (typeof event.value === "number") {
    custom.value = event.value;
    custom.currency = event.currency || "ILS";
  }
  if (event.contentIds?.length) {
    custom.content_ids = event.contentIds;
    custom.content_type = event.contentType || "product";
  }
  if (event.contentName) custom.content_name = event.contentName;
  const data = {
    event_name: event.eventName,
    event_time: Math.floor(Date.now() / 1000),
    event_id: event.eventId,
    action_source: "website",
    event_source_url: event.eventSourceUrl,
    user_data: userData,
    custom_data: custom,
  };
  const testCode = metaTestEventCode();
  return testCode ? { data: [data], test_event_code: testCode } : { data: [data] };
}

function logMetaFailure(event: MetaEvent, reason: string) {
  const token = capiToken();
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    event: "meta.capi.failed",
    eventName: event.eventName,
    eventId: event.eventId,
    reason: token && reason.includes(token) ? "error" : reason.slice(0, 80),
  });
  console.log(token && line.includes(token) ? line.split(token).join("[redacted]") : line);
}

export async function sendMetaEvent(event: MetaEvent): Promise<{ sent: boolean; skipped?: boolean }> {
  const pixelId = academyPixelId();
  const token = capiToken();
  if (!pixelId || !token || !event.eventId) return { sent: false, skipped: true };
  try {
    const payload = await buildMetaPayload(event);
    const url = new URL(`https://graph.facebook.com/v21.0/${pixelId}/events`);
    url.searchParams.set("access_token", token);
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      logMetaFailure(event, `meta-http-${response.status}`);
      return { sent: false };
    }
    return { sent: true };
  } catch (error) {
    const name = error instanceof Error ? error.name || "error" : "error";
    logMetaFailure(event, name === "TimeoutError" || name === "AbortError" ? "timeout" : name);
    return { sent: false };
  }
}
