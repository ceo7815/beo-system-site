import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { getStore, resetStoreForTests } from "./store";
import { handleAcademyApi } from "./http";
import { startCheckout } from "./payments";
import { AR_AGENTS } from "./ar/copy";
import { AR_AI_AGENTS_PRICE_AED } from "./ar/pricing";
import { cancelEmailAr, magicLinkEmailAr, purchaseEmailAr, setPasswordEmailAr } from "./ar/emails";

const root = path.resolve("src");
const policy = "يمكنك إلغاء الطلب واسترداد المبلغ خلال 7 أيام ما لم يتم فتح الوصول إلى الدورة. بعد فتح الوصول لا يتم الاسترداد، إلا في حال وجود عطل يمنع الوصول.";
const forbidden = ["14", "החזר", "ביטול", "/legal/refund", "/academy/legal/refund"];
const hebrew = /[\u0590-\u05FF]/;

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

test("arabic price is a fixed 519 AED with VAT included", () => {
  assert.equal(AR_AI_AGENTS_PRICE_AED, 519);
  assert.equal(AR_AGENTS.priceVat, "السعر شامل ضريبة القيمة المضافة");
  assert.equal(AR_AGENTS.cancelPolicy, policy);
});

test("arabic source has the 7 day policy and no Hebrew refund", () => {
  const targets = [
    ...filesUnder(path.join(root, "app/academy/ar")),
    ...filesUnder(path.join(root, "components/academy/ar")),
    ...filesUnder(path.join(root, "lib/academy/ar")),
    ...filesUnder(path.join(root, "lib/academy/content/ar")),
  ];
  for (const file of targets) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    assert.equal(text.includes("449"), false, file);
    assert.equal(hebrew.test(text), false, file);
    assert.equal(text.includes("/legal/refund"), false, file);
    assert.equal(text.includes("14 يوم"), false, file);
    if (!file.includes(`${path.sep}content${path.sep}ar${path.sep}`)) {
      assert.equal(text.includes("14"), false, file);
    }
  }
  const purchase = purchaseEmailAr({
    name: "نورة",
    email: "nora@example.com",
    titles: ["بناء وكلاء الذكاء الاصطناعي"],
    totalAed: 519,
    orderId: "order-1",
    accessUntil: "2027-12-16T00:00:00.000Z",
    learnUrl: "https://beosystem.com/academy/ar/learn/ai-agents",
    accountUrl: "https://beosystem.com/academy/ar/account",
    loginUrl: "https://beosystem.com/academy/ar/magic?token=1",
    passwordUrl: "https://beosystem.com/academy/ar/set-password?token=1",
    termsUrl: "https://beosystem.com/academy/ar/legal/terms",
  });
  const magic = magicLinkEmailAr({ name: "نورة", url: "https://beosystem.com/academy/ar/magic?token=1" });
  const password = setPasswordEmailAr({ name: "نورة", url: "https://beosystem.com/academy/ar/set-password?token=1" });
  const cancel = cancelEmailAr({ name: "نورة", orderId: "order-1", accepted: false, refundBy: null });
  for (const message of [purchase, magic, password, cancel]) {
    const html = message.html || "";
    assert.equal(hebrew.test(html), false);
    assert.equal(html.includes("14"), false);
    assert.equal(html.includes("/legal/refund"), false);
  }
  for (const message of [purchase, magic, password]) {
    assert.equal((message.html || "").includes("/academy/ar/"), true);
  }
  assert.match(purchase.html || "", /7 أيام/);
  assert.match(purchase.html || "", /الإيصال/);
  assert.match(purchase.html || "", /519/);
  const sales = readFileSync(path.join(root, "app/academy/ar/courses/ai-agents/page.tsx"), "utf8");
  const checkout = readFileSync(path.join(root, "components/academy/ar/checkout.tsx"), "utf8");
  const terms = readFileSync(path.join(root, "app/academy/ar/legal/terms/page.tsx"), "utf8");
  assert.match(sales, /policyShort/);
  assert.equal(sales.includes("cancelPolicy"), false);
  assert.match(sales, /priceVat/);
  assert.match(checkout, /priceVat/);
  assert.match(checkout, /payConsent/);
  assert.match(checkout, /cancelPolicy/);
  assert.match(checkout, /termsNeeded/);
  assert.match(terms, /cancelPolicy/);
  assert.match(checkout, /academy\/ar\/legal\/terms/);
  for (const file of [sales, checkout, terms, readFileSync(path.join(root, "lib/academy/ar/emails.ts"), "utf8")]) {
    assert.equal(file.includes("33632519053"), false, file.slice(0, 40));
    assert.equal(file.includes("+33"), false);
  }
});

test("utm campaign defaults by locale and keeps an explicit value", async () => {
  const env = process.env as Record<string, string | undefined>;
  delete env.ACADEMY_DATABASE_URL;
  delete env.ACADEMY_DB_DRIVER;
  env.ACADEMY_STORE = "memory";
  env.ACADEMY_PAYMENT_PROVIDER = "test";
  env.ACADEMY_SESSION_SECRET = "test-secret";
  env.NODE_ENV = "test";
  resetStoreForTests();
  const store = await getStore();
  async function buy(locale: "he" | "ar", campaign: string, slug = "ai-agents") {
    const response = await handleAcademyApi(new Request("http://127.0.0.1/academy/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        locale,
        courseSlug: slug,
        name: "Buyer",
        email: `${locale}-${campaign || "none"}-${slug}@example.com`,
        phone: "0501234567",
        termsAccepted: true,
        termsVersion: locale === "ar" ? AR_AGENTS.termsVersion : "",
        utmCampaign: campaign,
      }),
    }));
    assert.equal(response.status, 200, await response.clone().text());
    const orders = await store.listOrders();
    return orders.items[0]!;
  }
  const hebrew = await buy("he", "");
  assert.equal(hebrew.utmCampaign, "academy_agents_il_he");
  assert.equal(hebrew.locale, "he");
  const arabic = await buy("ar", "");
  assert.equal(arabic.utmCampaign, "academy_agents_sa_ar");
  assert.equal(arabic.totalAed, 519);
  assert.equal(arabic.currency, "AED");
  assert.equal(arabic.termsVersion, AR_AGENTS.termsVersion);
  assert.ok(arabic.termsAcceptedAt);
  const kept = await buy("he", "spring");
  assert.equal(kept.utmCampaign, "spring");
  const other = await buy("he", "", "ai-for-business");
  assert.equal(other.utmCampaign, "");

  process.env.ZIINA_API_KEY = "test-key";
  process.env.ACADEMY_PUBLIC_URL = "https://beosystem.com/academy";
  const original = globalThis.fetch;
  const captured: { body: { amount?: number; currency_code?: string } | null } = { body: null };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes("payment_intent")) {
      captured.body = JSON.parse(String(init?.body)) as { amount?: number; currency_code?: string };
      return new Response(JSON.stringify({ id: "pi_ar", redirect_url: "https://pay.ziina.com/pi_ar" }), { status: 200 });
    }
    return original(input, init);
  }) as typeof fetch;
  try {
    const started = await startCheckout({ ...arabic, provider: "ziina" }, "http://127.0.0.1:3456/academy/api/checkout");
    assert.equal(captured.body?.amount, 51900);
    assert.equal(captured.body?.currency_code, "AED");
    assert.equal(started.chargeFils, 51900);
  } finally {
    globalThis.fetch = original;
  }
});

test("rendered arabic pages keep the policy and drop Hebrew chrome", async () => {
  const paths = [
    "/academy/ar/courses/ai-agents",
    "/academy/ar/checkout",
    "/academy/ar/legal/terms",
    "/academy/ar/legal/privacy",
    "/academy/ar/login",
    "/academy/ar/thank-you",
    "/academy/ar/magic",
    "/academy/ar/set-password",
    "/academy/ar/account",
    "/academy/ar/certificate/sample",
    "/academy/ar/learn/ai-agents",
    "/academy/ar/learn/ai-agents/chat-vs-agent",
  ];
  for (const route of paths) {
    const response = await fetch(`http://127.0.0.1:3456${route}`);
    assert.equal(response.status, 200, route);
    const html = await response.text();
    const visible = html
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<svg[\s\S]*?<\/svg>/gi, "");
    const needsPolicy = route === "/academy/ar/legal/terms" || route === "/academy/ar/checkout";
    assert.equal(html.includes(policy), needsPolicy, route);
    assert.equal(html.includes("33632519053"), false, route);
    assert.equal(html.includes("+33"), false, route);
    if (route === "/academy/ar/courses/ai-agents" || route === "/academy/ar/checkout") {
      assert.equal(html.includes("971585094620"), true, route);
      assert.equal(html.includes("+971 58 509 4620"), true, route);
    }
    if (route === "/academy/ar/courses/ai-agents") {
      assert.equal(html.includes("ضمان 7 أيام"), true, route);
    }
    assert.equal(html.includes("449"), false, route);
    assert.equal(hebrew.test(html), false, route);
    assert.equal(visible.includes("14 يوم"), false, route);
    if (!route.includes("/learn/")) assert.equal(visible.includes("14"), false, route);
    for (const word of ["החזר", "ביטול", "/legal/refund", "/academy/legal/refund"]) {
      assert.equal(html.includes(word), false, `${route} ${word}`);
    }
    if (route === "/academy/ar/courses/ai-agents" || route === "/academy/ar/checkout") {
      assert.equal(html.includes("519"), true, route);
      assert.equal(html.includes("السعر شامل ضريبة القيمة المضافة"), true, route);
    }
  }
});
