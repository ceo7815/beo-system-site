import assert from "node:assert/strict";
import test from "node:test";
import { handleAcademyApi } from "./http";
import { resetStoreForTests } from "./store";

test("a purchase sends one email and its academy links respond", async () => {
  const env = process.env as Record<string, string | undefined>;
  const previous = {
    ACADEMY_STORE: env.ACADEMY_STORE,
    ACADEMY_PAYMENT_PROVIDER: env.ACADEMY_PAYMENT_PROVIDER,
    ACADEMY_SESSION_SECRET: env.ACADEMY_SESSION_SECRET,
    ACADEMY_PUBLIC_URL: env.ACADEMY_PUBLIC_URL,
    NODE_ENV: env.NODE_ENV,
    CF_EMAIL_ACCOUNT_ID: env.CF_EMAIL_ACCOUNT_ID,
    CF_EMAIL_API_TOKEN: env.CF_EMAIL_API_TOKEN,
    ACADEMY_EMAIL_PROVIDER: env.ACADEMY_EMAIL_PROVIDER,
  };
  env.ACADEMY_STORE = "memory";
  env.ACADEMY_PAYMENT_PROVIDER = "test";
  env.ACADEMY_SESSION_SECRET = "test-secret";
  env.ACADEMY_PUBLIC_URL = "https://beosystem.com/academy";
  env.NODE_ENV = "test";
  env.ACADEMY_EMAIL_PROVIDER = "cloudflare";
  env.CF_EMAIL_ACCOUNT_ID = "acct";
  env.CF_EMAIL_API_TOKEN = "token";
  resetStoreForTests();
  const original = globalThis.fetch;
  const originalLog = console.log;
  const lines: string[] = [];
  console.log = (...args: unknown[]) => {
    lines.push(args.map((item) => String(item)).join(" "));
  };
  const sent: { subject: string; html: string; text: string }[] = [];
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body || "{}")) as { subject?: string; html?: string; text?: string };
    sent.push({ subject: body.subject || "", html: body.html || "", text: body.text || "" });
    return new Response(JSON.stringify({ success: true, result: { message_id: "cf-1" } }), { status: 200 });
  }) as typeof fetch;
  try {
    const checkout = await handleAcademyApi(
      new Request("http://10.0.0.8/academy/api/checkout", {
        method: "POST",
        headers: { origin: "https://beosystem.com", host: "10.0.0.8" },
        body: JSON.stringify({
          courseSlug: "chatgpt-from-zero",
          name: "נועה לוי",
          email: "purchase-mail@example.com",
          phone: "0501234567",
          termsAccepted: true,
        }),
      }),
    );
    assert.equal(checkout.status, 200);
    const started = (await checkout.json()) as { orderId: string; redirectUrl: string };
    const sig = new URL(started.redirectUrl, "http://127.0.0.1").searchParams.get("sig") || "";
    const webhook = () =>
      handleAcademyApi(
        new Request("http://127.0.0.1:3456/academy/api/webhooks/test", {
          method: "POST",
          body: JSON.stringify({ orderId: started.orderId, sig }),
        }),
      );
    assert.equal((await webhook()).status, 200);
    const again = await webhook();
    assert.equal(((await again.json()) as { alreadyPaid: boolean }).alreadyPaid, true);
    await handleAcademyApi(
      new Request("http://127.0.0.1:3456/academy/api/payments/ziina/confirm", {
        method: "POST",
        body: JSON.stringify({ orderId: started.orderId }),
      }),
    );
    assert.equal(sent.length, 1);
    const logs = lines.filter((line) => line.includes("\"event\""));
    assert.equal(logs.filter((line) => line.includes("\"email.sent\"")).length, 1);
    assert.equal(logs.filter((line) => line.includes("\"email.failed\"")).length, 0);
    assert.equal(logs.some((line) => line.includes("purchase-mail@example.com")), false);
    assert.match(sent[0].subject, /אישור רכישה/);
    assert.match(sent[0].html, /Beo Systems L\.L\.C/);
    assert.match(sent[0].html, /purchase-mail@example.com/);
    assert.match(sent[0].html, /מתחילים ללמוד/);
    assert.match(sent[0].html, /72 שעות/);
    assert.match(sent[0].text, /https:\/\/beosystem\.com\/academy\//);
    const links = [...sent[0].html.matchAll(/href="(https:\/\/beosystem\.com\/academy[^"]*)"/g)].map((match) => match[1]);
    assert.ok(links.length >= 4);
    for (const link of links) {
      const url = new URL(link);
      assert.equal(url.origin, "https://beosystem.com");
      assert.match(url.pathname, /^\/academy(\/|$)/);
      const local = await original(`http://127.0.0.1:3456${url.pathname}${url.search}`);
      assert.equal(local.status, 200, link);
    }
    const login = links.find((link) => link.includes("/academy/magic?token="));
    assert.ok(login);
    const token = new URL(login).searchParams.get("token") || "";
    const first = await handleAcademyApi(
      new Request("http://127.0.0.1:3456/academy/api/auth/redeem", {
        method: "POST",
        body: JSON.stringify({ token }),
      }),
    );
    assert.equal(first.status, 200);
    const cookie = first.headers.get("set-cookie") || "";
    assert.match(cookie, /Path=\/academy/);
    assert.match(cookie, /Secure/);
    const second = await handleAcademyApi(
      new Request("http://127.0.0.1:3456/academy/api/auth/redeem", {
        method: "POST",
        body: JSON.stringify({ token }),
      }),
    );
    assert.equal(second.status, 400);
  } finally {
    globalThis.fetch = original;
    console.log = originalLog;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
    resetStoreForTests();
  }
});
