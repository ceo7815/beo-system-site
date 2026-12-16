import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildMetaPayload,
  commerceValue,
  normalizeEmail,
  normalizeFirstName,
  normalizePhone,
  purchaseEventId,
  sendMetaEvent,
  sha256,
} from "./meta";
import { ACADEMY_META_PIXEL_DEFAULT } from "./meta-id";

const TOKEN = "capi-token-do-not-leak";

function withEnv(extra: Record<string, string | undefined>, run: () => Promise<void>) {
  const keys = ["ACADEMY_META_CAPI_TOKEN", "META_CAPI_ACCESS_TOKEN", "ACADEMY_META_PIXEL_ID", "ACADEMY_META_TEST_EVENT_CODE", "META_TEST_EVENT_CODE"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  for (const [key, value] of Object.entries(extra)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return run().finally(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
}

test("pixel default is the public dataset and not the retired id", () => {
  const source = readFileSync(new URL("./meta-id.ts", import.meta.url), "utf8");
  assert.equal(ACADEMY_META_PIXEL_DEFAULT, "1538437854869685");
  assert.equal(source.includes(ACADEMY_META_PIXEL_DEFAULT), true);
});

test("purchase dedup id is the order id and currency follows locale", () => {
  assert.equal(purchaseEventId("ord_ar_1"), "ord_ar_1");
  assert.deepEqual(commerceValue({ locale: "ar", totalIls: 897, totalAed: 519 }), { value: 519, currency: "AED" });
  assert.deepEqual(commerceValue({ locale: "he", totalIls: 897, totalAed: null }), { value: 897, currency: "ILS" });
});

test("capi payload hashes user data and keeps the shared event id", async () => {
  await withEnv({ ACADEMY_META_CAPI_TOKEN: TOKEN, ACADEMY_META_PIXEL_ID: ACADEMY_META_PIXEL_DEFAULT, ACADEMY_META_TEST_EVENT_CODE: "TEST123" }, async () => {
    const payload = await buildMetaPayload({
      eventName: "Purchase",
      eventId: purchaseEventId("ord_ar_1"),
      eventSourceUrl: "https://beosystem.com/academy/ar/thank-you?order=ord_ar_1",
      value: 519,
      currency: "AED",
      contentIds: ["ai-agents"],
      contentType: "product",
      clientIp: "203.0.113.8, 10.0.0.1",
      userAgent: "Mozilla/5.0",
      email: "Buyer@Example.com",
      phone: "+33 6 32 51 90 53",
      firstName: "Noura Saleh",
      fbp: "fb.1.1.111",
      fbc: "fb.1.1.fbclid",
    });
    const event = payload.data[0] as {
      event_id: string;
      action_source: string;
      event_source_url: string;
      user_data: Record<string, string>;
      custom_data: { value: number; currency: string; content_ids: string[]; content_type: string };
    };
    assert.equal(event.event_id, "ord_ar_1");
    assert.equal(event.action_source, "website");
    assert.equal(event.event_source_url.includes("/academy/ar/thank-you"), true);
    assert.equal(event.user_data.em, await sha256(normalizeEmail("Buyer@Example.com")));
    assert.equal(event.user_data.ph, await sha256(normalizePhone("+33 6 32 51 90 53")));
    assert.equal(normalizePhone("+33 6 32 51 90 53"), "33632519053");
    assert.equal(event.user_data.fn, await sha256(normalizeFirstName("Noura Saleh")));
    assert.equal(normalizeFirstName("Noura Saleh"), "noura");
    assert.equal(event.user_data.client_ip_address, "203.0.113.8");
    assert.equal(event.user_data.client_user_agent, "Mozilla/5.0");
    assert.equal(event.user_data.fbp, "fb.1.1.111");
    assert.equal(event.user_data.fbc, "fb.1.1.fbclid");
    assert.equal(event.custom_data.value, 519);
    assert.equal(event.custom_data.currency, "AED");
    assert.deepEqual(event.custom_data.content_ids, ["ai-agents"]);
    assert.equal(event.custom_data.content_type, "product");
    assert.equal(payload.test_event_code, "TEST123");
    assert.equal(JSON.stringify(payload).includes(TOKEN), false);
  });
});

test("capi failure is logged without the token and does not throw", async () => {
  await withEnv({ ACADEMY_META_CAPI_TOKEN: TOKEN, ACADEMY_META_PIXEL_ID: ACADEMY_META_PIXEL_DEFAULT }, async () => {
    const logs: string[] = [];
    const originalLog = console.log;
    const originalFetch = globalThis.fetch;
    console.log = (line?: unknown) => {
      logs.push(String(line));
    };
    globalThis.fetch = async () => {
      throw new Error(`network ${TOKEN}`);
    };
    try {
      const pageId = "page-event-1";
      const result = await sendMetaEvent({
        eventName: "PageView",
        eventId: pageId,
        eventSourceUrl: "https://beosystem.com/academy",
      });
      assert.equal(result.sent, false);
      assert.equal(logs.length, 1);
      const line = logs[0];
      assert.equal(line.includes("meta.capi.failed"), true);
      assert.equal(line.includes(pageId), true);
      assert.equal(line.includes(TOKEN), false);
      const hebrew = await buildMetaPayload({
        eventName: "InitiateCheckout",
        eventId: "generated-checkout-id",
        value: 897,
        currency: "ILS",
        contentIds: ["ai-agents"],
        contentType: "product",
      });
      const row = hebrew.data[0] as { event_id: string; custom_data: { currency: string; value: number } };
      assert.equal(row.event_id, "generated-checkout-id");
      assert.equal(row.custom_data.currency, "ILS");
      assert.equal(row.custom_data.value, 897);
    } finally {
      console.log = originalLog;
      globalThis.fetch = originalFetch;
    }
  });
});

test("capi is skipped when the token is missing", async () => {
  await withEnv({}, async () => {
    let called = false;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      called = true;
      return new Response("{}", { status: 200 });
    };
    try {
      const result = await sendMetaEvent({ eventName: "PageView", eventId: "evt", eventSourceUrl: "https://beosystem.com/academy" });
      assert.equal(result.skipped, true);
      assert.equal(called, false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
