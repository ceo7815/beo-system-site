const TIMEOUT_MS = 8000;

export type MetaEventName = "PageView" | "ViewContent" | "InitiateCheckout" | "Purchase";

export type MetaEvent = {
  eventName: MetaEventName;
  eventId: string;
  eventSourceUrl?: string;
  value?: number;
  currency?: "ILS";
  contentIds?: string[];
  contentName?: string;
  clientIp?: string | null;
  userAgent?: string | null;
  email?: string | null;
};

export function metaConfigured(): boolean {
  return Boolean(process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID) && Boolean(process.env.META_CAPI_ACCESS_TOKEN);
}

export async function sendMetaEvent(event: MetaEvent): Promise<{ sent: boolean; skipped?: boolean }> {
  const pixelId = process.env.META_PIXEL_ID || process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID || "";
  const token = process.env.META_CAPI_ACCESS_TOKEN || "";
  if (!pixelId || !token) return { sent: false, skipped: true };
  const userData: Record<string, string> = {};
  if (event.clientIp) userData.client_ip_address = event.clientIp;
  if (event.userAgent) userData.client_user_agent = event.userAgent;
  if (event.email) userData.em = await sha256(event.email.trim().toLowerCase());
  const custom: Record<string, unknown> = {};
  if (typeof event.value === "number") {
    custom.value = event.value;
    custom.currency = event.currency || "ILS";
  }
  if (event.contentIds) custom.content_ids = event.contentIds;
  if (event.contentName) custom.content_name = event.contentName;
  const body = {
    data: [
      {
        event_name: event.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: event.eventId,
        action_source: "website",
        event_source_url: event.eventSourceUrl,
        user_data: userData,
        custom_data: custom,
      },
    ],
  };
  const testCode = process.env.META_TEST_EVENT_CODE;
  const url = new URL(`https://graph.facebook.com/v21.0/${pixelId}/events`);
  url.searchParams.set("access_token", token);
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(testCode ? { ...body, test_event_code: testCode } : body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("meta-http");
  return { sent: true };
}

async function sha256(value: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(value).digest("hex");
}
