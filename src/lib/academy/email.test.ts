import assert from "node:assert/strict";
import test from "node:test";
import { emailProvider, purchaseEmail, sendMail } from "./email";

const KEYS = ["ACADEMY_EMAIL_PROVIDER", "ACADEMY_EMAIL_FROM", "CF_EMAIL_ACCOUNT_ID", "CF_EMAIL_API_TOKEN", "RESEND_API_KEY", "ACADEMY_RESEND_API_KEY"] as const;

function snapshot() {
  return Object.fromEntries(KEYS.map((key) => [key, process.env[key]])) as Record<(typeof KEYS)[number], string | undefined>;
}

function restore(previous: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("cloudflare is the default mail provider and resend is the fallback", async () => {
  const previous = snapshot();
  const original = globalThis.fetch;
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body || "{}")) });
    return new Response(JSON.stringify({ success: true, result: { message_id: "cf-1" }, id: "re-1" }), { status: 200 });
  }) as typeof fetch;
  try {
    delete process.env.ACADEMY_EMAIL_PROVIDER;
    assert.equal(emailProvider(), "cloudflare");
    process.env.CF_EMAIL_ACCOUNT_ID = "acct";
    process.env.CF_EMAIL_API_TOKEN = "token";
    delete process.env.RESEND_API_KEY;
    delete process.env.ACADEMY_RESEND_API_KEY;
    delete process.env.ACADEMY_EMAIL_FROM;
    const sent = await sendMail({ to: "student@example.com", subject: "שלום", html: `<div dir="rtl"><p>שלום</p></div>` });
    assert.equal(sent.sent && sent.provider, "cloudflare");
    assert.match(calls[0].url, /\/accounts\/acct\/email\/sending\/send$/);
    assert.deepEqual(calls[0].body.from, { address: "academy@beosystem.com", name: "Beo Academy" });
    assert.equal(calls[0].body.reply_to, "ceo@beosystem.com");
    assert.match(String(calls[0].body.html), /lang="he"/);
    assert.match(String(calls[0].body.html), /dir="rtl"/);
    assert.match(String(calls[0].body.text), /שלום/);

    delete process.env.CF_EMAIL_ACCOUNT_ID;
    delete process.env.CF_EMAIL_API_TOKEN;
    process.env.RESEND_API_KEY = "re_test";
    calls.length = 0;
    const fallback = await sendMail({ to: "student@example.com", subject: "שלום", html: `<p>שלום</p>` });
    assert.equal(fallback.sent && fallback.provider, "resend");
    assert.match(calls[0].url, /api\.resend\.com/);
    assert.equal(calls[0].body.from, "Beo Academy <academy@beosystem.com>");
    assert.ok(calls[0].body.text);

    process.env.ACADEMY_EMAIL_PROVIDER = "resend";
    process.env.CF_EMAIL_ACCOUNT_ID = "acct";
    process.env.CF_EMAIL_API_TOKEN = "token";
    calls.length = 0;
    const forced = await sendMail({ to: "student@example.com", subject: "שלום", html: `<p>שלום</p>` });
    assert.equal(forced.sent && forced.provider, "resend");
    assert.match(calls[0].url, /api\.resend\.com/);

    const order = purchaseEmail({
      name: "נועה",
      email: "student@example.com",
      titles: ["קורס"],
      totalIls: 297,
      orderId: "order-1",
      accessUntil: "2027-12-16T00:00:00.000Z",
      chargeInAed: true,
      learnUrl: "https://beosystem.com/academy/learn/chatgpt-from-zero",
      learnLabel: "מתחילים ללמוד",
      loginUrl: "https://beosystem.com/academy/magic?token=a",
      passwordUrl: "https://beosystem.com/academy/set-password?token=b",
      refundUrl: "https://beosystem.com/academy/legal/refund",
    });
    assert.match(order.html, /dir="rtl"/);
    assert.match(order.html, /קישור כניסה/);
    assert.match(order.html, /בחירת סיסמה/);
  } finally {
    globalThis.fetch = original;
    restore(previous);
  }
});
