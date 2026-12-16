import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { entitlementActive } from "./access";
import { legalDocs } from "./legal-copy";
import { purchaseEmail } from "./email";
import { handleAcademyApi } from "./http";
import { ZIINA_WEBHOOK_IPS, ilsToAedFils, paymentProvider, startCheckout, verifyZiinaHmac } from "./payments";
import { getStore, resetStoreForTests } from "./store";
import { hashPassword } from "./crypto";
import { createPendingOrder } from "./commerce";

const originalFetch = globalThis.fetch;

function headerValue(headers: HeadersInit | undefined, name: string): string {
  if (!headers) return "";
  if (headers instanceof Headers) return headers.get(name) || "";
  if (Array.isArray(headers)) {
    const found = headers.find(([key]) => key.toLowerCase() === name.toLowerCase());
    return found ? found[1] : "";
  }
  const key = Object.keys(headers).find((item) => item.toLowerCase() === name.toLowerCase());
  return key ? String(headers[key]) : "";
}

function restoreEnv(previous: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("ziina fils, signed webhook, expiry and cancel", async () => {
  const previous = {
    ACADEMY_PAYMENT_PROVIDER: process.env.ACADEMY_PAYMENT_PROVIDER,
    ACADEMY_ILS_TO_AED: process.env.ACADEMY_ILS_TO_AED,
    ZIINA_API_KEY: process.env.ZIINA_API_KEY,
    ZIINA_TEST_MODE: process.env.ZIINA_TEST_MODE,
    ZIINA_WEBHOOK_SECRET: process.env.ZIINA_WEBHOOK_SECRET,
    ACADEMY_STORE: process.env.ACADEMY_STORE,
  };
  resetStoreForTests();
  process.env.ACADEMY_STORE = "memory";
  delete process.env.ACADEMY_PAYMENT_PROVIDER;
  assert.equal(paymentProvider(), "ziina");
  assert.equal(ilsToAedFils(297, 1), 29700);
  assert.equal(ilsToAedFils(10, 0.333), 333);
  assert.throws(() => ilsToAedFils(10, 0), /ziina-rate-missing/);

  process.env.ACADEMY_ILS_TO_AED = "1";
  process.env.ZIINA_API_KEY = "test-key";
  process.env.ZIINA_TEST_MODE = "1";
  process.env.ZIINA_WEBHOOK_SECRET = "whsec";

  const store = await getStore();
  const user = await store.createUser({
    name: "בדיקה",
    email: "student@beosystem.test",
    passwordHash: await hashPassword("password1"),
    role: "student",
  });
  const created = await createPendingOrder(store, {
    userId: user.id,
    courseSlug: "chatgpt-from-zero",
    provider: "ziina",
    termsAcceptedAt: new Date().toISOString(),
  });

  const calls: { url: string; body: string; authorization: string }[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      body: String(init?.body || ""),
      authorization: headerValue(init?.headers, "authorization"),
    });
    if (url.endsWith("/api/payment_intent") && init?.method === "POST") {
      return new Response(JSON.stringify({ id: "pi_test", redirect_url: "https://pay.ziina.com/pi_test", status: "requires_payment_instrument" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("missing", { status: 500 });
  }) as typeof fetch;

  try {
    const start = await startCheckout(created.order, "http://localhost:3456/academy/api/checkout");
    assert.equal(start.redirectUrl, "https://pay.ziina.com/pi_test");
    assert.equal(start.chargeFils, created.order.totalIls * 100);
    assert.equal(start.chargeCurrency, "AED");
    const posted = JSON.parse(calls[0].body) as {
      amount: number;
      currency_code: string;
      test: boolean;
      operation_id: string;
      success_url: string;
      cancel_url: string;
      failure_url: string;
    };
    assert.equal(posted.amount, created.order.totalIls * 100);
    assert.equal(posted.currency_code, "AED");
    assert.equal(posted.test, true);
    assert.equal(posted.operation_id, created.order.id);
    assert.match(posted.success_url, /PAYMENT_INTENT_ID/);
    assert.match(posted.cancel_url, /canceled=1/);
    assert.match(posted.failure_url, /status=failed/);
    assert.equal(calls[0].authorization, "Bearer test-key");
    await store.setPaymentDraft(created.order.id, { providerRef: start.providerRef, chargeFils: start.chargeFils, chargeCurrency: "AED" });

    const payload = JSON.stringify({
      event: "payment_intent.status.updated",
      data: { id: "pi_test", status: "completed", operation_id: created.order.id },
    });
    const good = createHmac("sha256", "whsec").update(payload).digest("hex");
    assert.equal(verifyZiinaHmac(payload, good, "whsec"), true);
    assert.equal(verifyZiinaHmac(payload, "00", "whsec"), false);

    const ziinaIp = ZIINA_WEBHOOK_IPS[0];
    const bad = await handleAcademyApi(
      new Request("http://localhost:3456/academy/api/webhooks/ziina", {
        method: "POST",
        headers: { "x-hmac-signature": "deadbeef", "x-forwarded-for": ziinaIp },
        body: payload,
      }),
    );
    assert.equal(bad.status, 401);
    const wrongIp = await handleAcademyApi(
      new Request("http://localhost:3456/academy/api/webhooks/ziina", {
        method: "POST",
        headers: { "x-hmac-signature": good, "x-forwarded-for": "203.0.113.8" },
        body: payload,
      }),
    );
    assert.equal(wrongIp.status, 401);

    const refundBody = JSON.stringify({
      event: "refund.status.updated",
      data: { id: "re_test", status: "completed", operation_id: created.order.id },
    });
    const refundSig = createHmac("sha256", "whsec").update(refundBody).digest("hex");
    const refund = await handleAcademyApi(
      new Request("http://localhost:3456/academy/api/webhooks/ziina", {
        method: "POST",
        headers: { "X-Hmac-Signature": refundSig, "x-forwarded-for": ziinaIp },
        body: refundBody,
      }),
    );
    assert.equal(refund.status, 200);
    assert.equal(((await refund.json()) as { ignored?: boolean }).ignored, true);
    assert.equal(await store.hasEntitlement(user.id, "chatgpt-from-zero"), false);

    const paid = await handleAcademyApi(
      new Request("http://localhost:3456/academy/api/webhooks/ziina", {
        method: "POST",
        headers: { "X-Hmac-Signature": good, "x-forwarded-for": ziinaIp },
        body: payload,
      }),
    );
    assert.equal(paid.status, 200);
    const first = (await paid.json()) as { alreadyPaid: boolean };
    assert.equal(first.alreadyPaid, false);
    assert.equal(await store.hasEntitlement(user.id, "chatgpt-from-zero"), true);
    const row = await store.findEntitlement(user.id, "chatgpt-from-zero");
    assert.ok(row);
    assert.equal(entitlementActive(row), true);
    const again = await handleAcademyApi(
      new Request("http://localhost:3456/academy/api/webhooks/ziina", {
        method: "POST",
        headers: { "X-Hmac-Signature": good, "x-forwarded-for": ziinaIp },
        body: payload,
      }),
    );
    const second = (await again.json()) as { alreadyPaid: boolean };
    assert.equal(second.alreadyPaid, true);

    const old = await createPendingOrder(store, {
      userId: user.id,
      courseSlug: "ai-for-business",
      provider: "test",
    });
    await store.markOrderPaid(old.order.id, "old", new Date("2020-01-01T00:00:00.000Z"));
    assert.equal(await store.hasEntitlement(user.id, "ai-for-business"), false);
    const recent = await createPendingOrder(store, {
      userId: user.id,
      courseSlug: "ai-agents",
      provider: "test",
    });
    const paidAt = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    await store.markOrderPaid(recent.order.id, "recent", paidAt);
    assert.equal(await store.hasEntitlement(user.id, "ai-agents"), true);
    const recorded = await store.requestCancellation(user.id, recent.order.id);
    assert.equal(recorded.status, "recorded");
    assert.equal(await store.hasEntitlement(user.id, "ai-agents"), true);

    const fresh = await createPendingOrder(store, {
      userId: user.id,
      courseSlug: "ai-images",
      provider: "test",
    });
    await store.markOrderPaid(fresh.order.id, "fresh");
    const accepted = await store.requestCancellation(user.id, fresh.order.id);
    assert.equal(accepted.status, "accepted");
    assert.ok(accepted.refundBy);
    assert.equal(await store.hasEntitlement(user.id, "ai-images"), false);
    const repeat = await store.requestCancellation(user.id, fresh.order.id);
    assert.equal(repeat.id, accepted.id);

    const mail = purchaseEmail({
      name: "בדיקה",
      email: "student@example.com",
      titles: ["קורס"],
      totalIls: 297,
      orderId: fresh.order.id,
      accessUntil: new Date().toISOString(),
      chargeInAed: true,
      learnUrl: "https://beosystem.com/academy/learn/chatgpt-from-zero",
      learnLabel: "מתחילים ללמוד",
      loginUrl: "https://beosystem.com/academy/magic?token=a",
      passwordUrl: "https://beosystem.com/academy/set-password?token=b",
      refundUrl: "https://beosystem.com/academy/legal/refund",
    });
    assert.match(mail.html, /Beo Systems L\.L\.C/);
    assert.match(mail.html, new RegExp(fresh.order.id));
    assert.match(mail.html, /12 חודשים/);
    assert.match(mail.html, /דירהם/);
    assert.match(mail.html, /בנפרד/);
    assert.match(mail.html, /14 יום/);

    const legal = JSON.stringify(legalDocs);
    assert.equal(legal.includes("516846284"), false);
    assert.equal(legal.includes("טיוטה"), false);
    assert.equal(legal.includes("\u2013"), false);
    assert.equal(legal.includes("\u2014"), false);
    assert.match(legal, /Ziina/);
    assert.match(legal, /12 חודשים/);
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv(previous);
    resetStoreForTests();
  }
});
