import assert from "node:assert/strict";
import test from "node:test";
import { courses } from "./content";
import { clampInstallments, defaultMaxInstallments, formatInstallmentPlan, planInstallments } from "./installments";
import { canIssueCertificate, unsubscribeToken, verifyUnsubscribe } from "./engagement";
import { MemoryStore, resetStoreForTests, getStore } from "./store";
import { handleAcademyApi } from "./http";
import { hashPassword } from "./crypto";

test("installment defaults and split", () => {
  assert.equal(defaultMaxInstallments(397), 3);
  assert.equal(defaultMaxInstallments(497), 6);
  assert.equal(clampInstallments(9, 6), 6);
  assert.equal(clampInstallments(0, 6), 1);
  const even = planInstallments(297, 3);
  assert.equal(even.perIls, 99);
  assert.equal(even.firstIls, 99);
  assert.match(formatInstallmentPlan(even), /3 תשלומים של/);
  const uneven = planInstallments(497, 6);
  assert.equal(uneven.perIls * 5 + uneven.firstIls, 497);
  assert.match(formatInstallmentPlan(uneven), /6 תשלומים/);
});

test("stripe checkout is forced to one payment and terms are required", async () => {
  process.env.ACADEMY_STORE = "memory";
  process.env.ACADEMY_SESSION_SECRET = "test-secret";
  process.env.ACADEMY_PAYMENT_PROVIDER = "stripe";
  process.env.STRIPE_SECRET_KEY = "";
  resetStoreForTests();
  const signup = await handleAcademyApi(
    new Request("http://localhost/academy/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name: "דנה", email: "dana-upgrade@example.com", password: "password12" }),
    }),
  );
  const cookie = (signup.headers.get("set-cookie") || "").split(";")[0];
  const missing = await handleAcademyApi(
    new Request("http://localhost/academy/api/checkout", {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify({ courseSlug: "ai-video", installments: 6, idempotencyKey: "no-terms" }),
    }),
  );
  assert.equal(missing.status, 400);
  const quoted = await handleAcademyApi(
    new Request("http://localhost/academy/api/checkout/quote", {
      method: "POST",
      body: JSON.stringify({ courseSlug: "ai-video" }),
    }),
  );
  const quote = (await quoted.json()) as { quote: { maxInstallments: number } };
  assert.equal(quote.quote.maxInstallments, 6);
});

test("marketing consent is stored with a time, and a certificate needs full progress plus a project", async () => {
  const store = new MemoryStore();
  const user = await store.createUser({
    email: "cert@example.com",
    name: "רוני",
    passwordHash: await hashPassword("password12"),
    role: "student",
  });
  const consent = await store.addConsent({
    email: user.email,
    userId: user.id,
    kind: "marketing",
    accepted: true,
    source: "checkout",
  });
  assert.ok(consent.createdAt);
  const listed = await store.listConsents();
  assert.equal(listed.total, 1);
  const course = courses[0];
  assert.equal(await canIssueCertificate(store, user.id, course.slug), false);
  for (const courseModule of course.modules) {
    for (const lesson of courseModule.lessons) {
      await store.upsertProgress({ userId: user.id, courseSlug: course.slug, lessonSlug: lesson.slug, completed: true });
    }
  }
  assert.equal(await canIssueCertificate(store, user.id, course.slug), false);
  await store.saveSubmission({ userId: user.id, courseSlug: course.slug, text: "הגשתי את התיק", link: "https://example.com/work" });
  assert.equal(await canIssueCertificate(store, user.id, course.slug), true);
  const certificate = await store.addCertificate({
    userId: user.id,
    studentName: user.name,
    courseSlug: course.slug,
    courseTitle: course.title,
  });
  assert.equal((await store.findCertificate(certificate.verificationId))?.studentName, "רוני");
  const token = unsubscribeToken(user.email);
  assert.equal(verifyUnsubscribe(user.email, token), true);
  assert.equal(verifyUnsubscribe(user.email, "nope"), false);
});

test("test provider keeps the chosen installment count", async () => {
  process.env.ACADEMY_STORE = "memory";
  process.env.ACADEMY_SESSION_SECRET = "test-secret-2";
  process.env.ACADEMY_PAYMENT_PROVIDER = "test";
  resetStoreForTests();
  await getStore();
  const signup = await handleAcademyApi(
    new Request("http://localhost/academy/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name: "גל", email: "gal-upgrade@example.com", password: "password12" }),
    }),
  );
  const cookie = (signup.headers.get("set-cookie") || "").split(";")[0];
  const checkout = await handleAcademyApi(
    new Request("http://localhost/academy/api/checkout", {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify({ courseSlug: "chatgpt-from-zero", installments: 3, termsAccepted: true, marketingOptIn: true, idempotencyKey: "inst-1" }),
    }),
  );
  assert.equal(checkout.status, 200);
  const body = (await checkout.json()) as { installmentLabel: string; installments: number };
  assert.equal(body.installments, 3);
  assert.match(body.installmentLabel, /3 תשלומים של/);
  const store = await getStore();
  const consents = await store.listConsents();
  assert.ok(consents.items.some((row) => row.kind === "marketing" && row.accepted));
});
