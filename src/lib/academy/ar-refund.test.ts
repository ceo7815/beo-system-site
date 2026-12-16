import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { purchaseEmailAr } from "./email";
import { arPublicText } from "./ar/copy";
import { AR_AI_AGENTS_PRICE_AED } from "./ar/pricing";
import { GuaranteeMark, GUARANTEE_PROMISE } from "../../components/academy/guarantee";

const BANNED = ["استرداد", "استرجاع", "استعادة", "refund", "החזר", "ביטול", "14 يوم", "14 يوماً"];

function assertClean(label: string, text: string) {
  for (const word of BANNED) {
    assert.equal(text.includes(word), false, `${label} contains ${word}`);
  }
}

test("arabic pages and the purchase email make no refund promise", () => {
  assert.equal(AR_AI_AGENTS_PRICE_AED, null);
  assertClean("copy", arPublicText());
  const mail = purchaseEmailAr({
    name: "نورة",
    email: "noura@example.com",
    titles: ["وكيل واتساب"],
    totalAed: 0,
    orderId: "order-ar",
    accessUntil: "2027-12-16T00:00:00.000Z",
    learnUrl: "https://beosystem.com/academy/ar/learn/ai-agents/chat-vs-agent",
    loginUrl: "https://beosystem.com/academy/ar/magic?token=a",
    passwordUrl: "https://beosystem.com/academy/ar/set-password?token=b",
    termsUrl: "https://beosystem.com/academy/ar/legal/terms",
  });
  assertClean("email", `${mail.subject}\n${mail.html}`);
  assert.match(mail.html, /\/academy\/ar\/magic/);
  assert.match(mail.html, /\/academy\/ar\/set-password/);
  assert.match(mail.html, /\/academy\/ar\/learn\//);
  assert.match(mail.html, /lang="ar"/);
  const files = [
    "src/app/academy/ar/courses/ai-agents/page.tsx",
    "src/app/academy/ar/checkout/page.tsx",
    "src/components/academy/ar/checkout.tsx",
    "src/app/academy/ar/thank-you/page.tsx",
    "src/components/academy/ar/thanks.tsx",
    "src/app/academy/ar/legal/terms/page.tsx",
    "src/app/academy/ar/login/page.tsx",
    "src/app/academy/ar/magic/page.tsx",
    "src/app/academy/ar/set-password/page.tsx",
  ];
  for (const file of files) {
    assertClean(file, readFileSync(file, "utf8"));
  }
  assert.match(GUARANTEE_PROMISE, /החזר/);
  assert.equal(typeof GuaranteeMark, "function");
});
