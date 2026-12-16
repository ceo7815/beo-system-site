import assert from "node:assert/strict";
import test from "node:test";
import { handleAcademyApi } from "./http";
import { getStore, resetStoreForTests } from "./store";

test("payment test product stays hidden until the flag is on", async () => {
  const previous = process.env.ACADEMY_ENABLE_TEST_PRODUCT;
  const rate = process.env.ACADEMY_ILS_TO_AED;
  process.env.ACADEMY_STORE = "memory";
  process.env.ACADEMY_SESSION_SECRET = "test-secret";
  delete process.env.ACADEMY_ENABLE_TEST_PRODUCT;
  process.env.ACADEMY_ILS_TO_AED = "1";
  resetStoreForTests();
  try {
    const hidden = await handleAcademyApi(
      new Request("http://localhost/academy/api/checkout/quote", {
        method: "POST",
        body: JSON.stringify({ courseSlug: "payment-test" }),
      }),
    );
    const hiddenBody = (await hidden.json()) as { quote: { items: unknown[]; couponError: string | null } };
    assert.equal(hiddenBody.quote.items.length, 0);
    const catalog = await handleAcademyApi(new Request("http://localhost/academy/api/catalog"));
    const catalogBody = (await catalog.json()) as { courses: { slug: string }[] };
    assert.equal(catalogBody.courses.some((course) => course.slug === "payment-test"), false);
    process.env.ACADEMY_ENABLE_TEST_PRODUCT = "1";
    const shown = await handleAcademyApi(
      new Request("http://localhost/academy/api/checkout/quote", {
        method: "POST",
        body: JSON.stringify({ courseSlug: "payment-test" }),
      }),
    );
    const shownBody = (await shown.json()) as { quote: { totalIls: number; items: { title: string }[] }; charge: { fils: number; aed: string; raised: boolean } };
    assert.equal(shownBody.quote.totalIls, 1);
    assert.equal(shownBody.quote.items[0]?.title, "בדיקת תשלום");
    assert.equal(shownBody.charge.raised, true);
    assert.equal(shownBody.charge.fils, 200);
    assert.equal(shownBody.charge.aed, "2.00");
  } finally {
    if (previous === undefined) delete process.env.ACADEMY_ENABLE_TEST_PRODUCT;
    else process.env.ACADEMY_ENABLE_TEST_PRODUCT = previous;
    if (rate === undefined) delete process.env.ACADEMY_ILS_TO_AED;
    else process.env.ACADEMY_ILS_TO_AED = rate;
    resetStoreForTests();
  }
});

test("guest checkout keeps campaign fields and skips the account step", async () => {
  const previous = {
    store: process.env.ACADEMY_STORE,
    provider: process.env.ACADEMY_PAYMENT_PROVIDER,
    secret: process.env.ACADEMY_SESSION_SECRET,
  };
  process.env.ACADEMY_STORE = "memory";
  process.env.ACADEMY_PAYMENT_PROVIDER = "test";
  process.env.ACADEMY_SESSION_SECRET = "test-secret";
  resetStoreForTests();
  try {
    const response = await handleAcademyApi(
      new Request("http://localhost/academy/api/checkout", {
        method: "POST",
        body: JSON.stringify({
          courseSlug: "chatgpt-from-zero",
          name: "נועה לוי",
          email: "noa-guest@example.com",
          phone: "0501234567",
          termsAccepted: true,
          utmSource: "meta",
          utmCampaign: "chatgpt",
          fbclid: "abc123",
          fbp: "fb.1.1",
          fbc: "fb.1.1.abc123",
        }),
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("set-cookie"), null);
    const body = (await response.json()) as { orderId: string; redirectUrl: string };
    assert.match(body.redirectUrl, /\/academy\/checkout\/test/);
    const order = await (await getStore()).findOrder(body.orderId);
    assert.ok(order);
    assert.equal(order?.utmSource, "meta");
    assert.equal(order?.fbclid, "abc123");
    assert.equal(order?.fbp, "fb.1.1");
    assert.equal(order?.phone, "0501234567");
    const user = await (await getStore()).findUserByEmail("noa-guest@example.com");
    assert.equal(user?.name, "נועה לוי");
  } finally {
    if (previous.store === undefined) delete process.env.ACADEMY_STORE;
    else process.env.ACADEMY_STORE = previous.store;
    if (previous.provider === undefined) delete process.env.ACADEMY_PAYMENT_PROVIDER;
    else process.env.ACADEMY_PAYMENT_PROVIDER = previous.provider;
    if (previous.secret === undefined) delete process.env.ACADEMY_SESSION_SECRET;
    else process.env.ACADEMY_SESSION_SECRET = previous.secret;
    resetStoreForTests();
  }
});
