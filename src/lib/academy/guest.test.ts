import assert from "node:assert/strict";
import test from "node:test";
import { handleAcademyApi } from "./http";
import { getStore, resetStoreForTests } from "./store";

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
