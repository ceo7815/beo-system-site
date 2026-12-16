import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { canReadLesson, presentLesson, progressSummary } from "./access";
import { coverUrlFor } from "./cover";
import { courses } from "./content";
import { buildQuote, createPendingOrder } from "./commerce";
import { gradeQuiz } from "./grade";
import { couponApplies, discountFor, quotePurchase } from "./money";
import { parseStripeWebhook } from "./payments";
import { FileStore, MemoryStore, ensureSeed, resetStoreForTests, getStore } from "./store";
import { handleAcademyApi } from "./http";
import { hashPassword } from "./crypto";
import type { AcademyCourse, Coupon, LessonContent } from "./types";

function cookieFrom(response: Response): string {
  const raw = response.headers.get("set-cookie") || "";
  return raw.split(";")[0] || "";
}

test("course cover urls use the video host", () => {
  const previous = process.env.ACADEMY_VIDEO_BASE_URL;
  delete process.env.ACADEMY_VIDEO_BASE_URL;
  assert.equal(
    coverUrlFor("chatgpt-from-zero"),
    "https://pub-10424f85937e411287a26bff5d2366e5.r2.dev/covers/chatgpt-from-zero.webp",
  );
  assert.equal(
    coverUrlFor("vibe-coding"),
    "https://pub-10424f85937e411287a26bff5d2366e5.r2.dev/covers/vibe-coding.webp",
  );
  process.env.ACADEMY_VIDEO_BASE_URL = "https://cdn.example.com/";
  assert.equal(coverUrlFor("ai-agents"), "https://cdn.example.com/covers/ai-agents.webp");
  if (previous === undefined) delete process.env.ACADEMY_VIDEO_BASE_URL;
  else process.env.ACADEMY_VIDEO_BASE_URL = previous;
});

test("coupons, bundles, and totals", () => {
  const coupon: Coupon = {
    id: "c",
    code: "LAUNCH10",
    kind: "percent",
    amount: 10,
    expiresAt: "2027-01-01T00:00:00.000Z",
    maxUses: 2,
    uses: 0,
    courseSlugs: null,
    active: true,
  };
  assert.equal(couponApplies(coupon, ["chatgpt-from-zero"], Date.parse("2026-01-01")), null);
  assert.equal(discountFor(coupon, 297), 30);
  const expired = couponApplies(coupon, ["chatgpt-from-zero"], Date.parse("2028-01-01"));
  assert.match(expired || "", /תוקף/);
  const limited = { ...coupon, uses: 2 };
  assert.match(couponApplies(limited, ["chatgpt-from-zero"]) || "", /מכסת/);
  const restricted = { ...coupon, courseSlugs: ["ai-images"] };
  assert.match(couponApplies(restricted, ["ai-video"]) || "", /לא חל/);
  const fixed: Coupon = { ...coupon, kind: "fixed", amount: 50, courseSlugs: null };
  const quote = quotePurchase({
    courses: [{ slug: "ai-images", title: "תמונות", priceIls: 397 }],
    bundle: null,
    coupon: fixed,
  });
  assert.equal(quote.totalIls, 347);
  const bundleQuote = quotePurchase({
    courses: [
      { slug: "ai-images", title: "תמונות", priceIls: 397 },
      { slug: "ai-video", title: "וידאו", priceIls: 497 },
    ],
    bundle: {
      id: "b",
      slug: "visual-pack",
      title: "חבילה",
      description: "",
      courseSlugs: ["ai-images", "ai-video"],
      priceIls: 794,
      active: true,
    },
    coupon: null,
  });
  assert.equal(bundleQuote.totalIls, 794);
  assert.deepEqual(bundleQuote.courseSlugs, ["ai-images", "ai-video"]);
});

test("quiz grading and locked lesson payload", () => {
  const questions = courses[0].modules[0].quiz.questions;
  const correct = questions.map((question) => question.correctIndex);
  const graded = gradeQuiz(questions, correct);
  assert.equal(graded.score, questions.length);
  const wrong = gradeQuiz(questions, correct.map((index) => (index === 0 ? 1 : 0)));
  assert.ok(wrong.score < questions.length);
  const lesson = courses[0].modules[2].lessons[0];
  assert.equal(lesson.preview, false);
  const locked = presentLesson(lesson, courses[0].slug, false);
  assert.equal(locked.locked, true);
  assert.equal(locked.blocks.length, 0);
  assert.equal(locked.downloads.length, 0);
  assert.equal(locked.videoStatus, "pending");
  assert.equal(locked.videoUrl, "");
  assert.equal("narrationScript" in locked, false);
  const preview = courses[0].modules[0].lessons[0];
  const open = presentLesson(preview, courses[0].slug, false);
  assert.equal(open.locked, false);
  assert.ok(open.blocks.length > 0);
  assert.equal(open.videoStatus, "ready");
  assert.match(open.videoUrl, new RegExp(`/course-1/${preview.slug}\\.mp4$`));
  assert.match(open.captionsUrl, new RegExp(`/course-1/${preview.slug}\\.vtt$`));
  assert.equal(open.videoUrl.includes("pub-10424f85937e411287a26bff5d2366e5"), true);
  assert.equal(canReadLesson(lesson, false), false);
  assert.equal(canReadLesson(lesson, true), true);
});

test("progress resume", () => {
  const course = courses[0];
  const summary = progressSummary(course, [
    { lessonSlug: course.modules[0].lessons[0].slug, completed: true, updatedAt: "2026-01-01T00:00:00.000Z" },
    { lessonSlug: course.modules[0].lessons[1].slug, completed: false, updatedAt: "2026-01-02T00:00:00.000Z" },
  ]);
  assert.equal(summary.completed, 1);
  assert.equal(summary.total, 24);
  assert.equal(summary.resumeSlug, course.modules[0].lessons[1].slug);
});

test("course shape", () => {
  assert.equal(courses.length, 6);
  const prices = [297, 697, 897, 397, 497, 997];
  courses.forEach((course, index) => {
    assert.equal(course.priceIls, prices[index]);
    assert.ok(course.modules.length >= 6 && course.modules.length <= 10);
    const lessons = course.modules.flatMap((module) => module.lessons);
    assert.ok(lessons.length >= 24);
    assert.equal(lessons.filter((lesson) => lesson.preview).length, 2);
    assert.equal(course.finalProject.rubric.reduce((sum, row) => sum + row.weight, 0), 100);
    for (const courseModule of course.modules) {
      assert.ok(courseModule.lessons.length >= 4 && courseModule.lessons.length <= 6);
      assert.equal(courseModule.quiz.questions.length, 4);
      for (const lesson of courseModule.lessons) {
        assert.equal(lesson.videoUrl, "");
        assert.ok(lesson.blocks.filter((block) => block.type === "p").length >= 4);
        assert.ok(lesson.blocks.filter((block) => block.type === "prompt").length >= 2);
        assert.ok(lesson.checklist.length >= 8);
        assert.ok(lesson.narrationScript.length > 40);
      }
    }
    const raw = JSON.stringify(course);
    assert.equal(raw.includes("\u2014"), false);
    assert.equal(raw.includes("\u2013"), false);
  });
  assert.equal(courses[0].compareAtIls, 397);
});

test("file store purchase is idempotent", async () => {
  const store = new FileStore(join(mkdtempSync(join(tmpdir(), "beo-academy-")), "db.json"));
  await ensureSeed(store, { adminPasswordHash: await hashPassword("academy-admin-dev") });
  const quote = await buildQuote(store, { courseSlug: "ai-for-business", couponCode: "LAUNCH10" });
  assert.equal(quote.couponError, null);
  assert.equal(quote.totalIls, 697 - Math.round(697 * 0.1));
  const user = await store.createUser({
    email: "student@example.com",
    name: "תלמיד",
    passwordHash: await hashPassword("password12"),
    role: "student",
  });
  const first = await createPendingOrder(store, {
    userId: user.id,
    courseSlug: "ai-for-business",
    couponCode: "LAUNCH10",
    provider: "test",
    idempotencyKey: "same",
  });
  const second = await createPendingOrder(store, {
    userId: user.id,
    courseSlug: "ai-for-business",
    couponCode: "LAUNCH10",
    provider: "test",
    idempotencyKey: "same",
  });
  assert.equal(second.reused, true);
  assert.equal(second.order.id, first.order.id);
  const paid = await store.markOrderPaid(first.order.id, "test_ref");
  assert.equal(paid.alreadyPaid, false);
  assert.equal(await store.hasEntitlement(user.id, "ai-for-business"), true);
  const again = await store.markOrderPaid(first.order.id, "test_ref");
  assert.equal(again.alreadyPaid, true);
  const coupon = await store.findCoupon("LAUNCH10");
  assert.equal(coupon?.uses, 1);
  const entitlements = await store.listEntitlements(user.id);
  assert.equal(entitlements.length, 1);
  const other = await createPendingOrder(store, {
    userId: user.id,
    courseSlug: "ai-agents",
    couponCode: "LAUNCH10",
    provider: "test",
    idempotencyKey: "other",
  });
  await store.markOrderPaid(other.order.id, "test_ref_2");
  assert.equal((await store.findCoupon("LAUNCH10"))?.uses, 2);
  const thirdUserOrder = await createPendingOrder(store, {
    userId: user.id,
    courseSlug: "ai-video",
    couponCode: "LAUNCH10",
    provider: "test",
    idempotencyKey: "third",
  });
  await store.upsertCoupon({ ...(await store.findCoupon("LAUNCH10"))!, maxUses: 2 });
  await assert.rejects(() => store.markOrderPaid(thirdUserOrder.order.id, "nope"), /coupon-exhausted/);
  assert.equal(await store.hasEntitlement(user.id, "ai-video"), false);
});

test("http access control, checkout grant, quiz, and admin", async () => {
  process.env.ACADEMY_STORE = "memory";
  process.env.ACADEMY_SESSION_SECRET = "test-secret";
  process.env.ACADEMY_PAYMENT_PROVIDER = "test";
  resetStoreForTests();
  const store = await getStore();
  assert.ok(store instanceof MemoryStore);

  const signup = await handleAcademyApi(
    new Request("http://localhost/academy/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name: "נועה", email: "noa@example.com", password: "password12" }),
    }),
  );
  assert.equal(signup.status, 201);
  const cookie = cookieFrom(signup);

  const locked = await handleAcademyApi(new Request("http://localhost/academy/api/learn/vibe-coding/one-job"));
  const lockedBody = (await locked.json()) as { lesson: { locked: boolean; blocks: unknown[] } };
  assert.equal(lockedBody.lesson.locked, false);

  const paidLesson = courses.find((course) => course.slug === "vibe-coding") as AcademyCourse;
  const hidden = paidLesson.modules[2].lessons[0] as LessonContent;
  const denied = await handleAcademyApi(
    new Request(`http://localhost/academy/api/learn/vibe-coding/${hidden.slug}`, { headers: { cookie } }),
  );
  const deniedBody = (await denied.json()) as { lesson: { locked: boolean; blocks: unknown[]; videoUrl: string } };
  assert.equal(deniedBody.lesson.locked, true);
  assert.equal(deniedBody.lesson.blocks.length, 0);
  assert.equal(deniedBody.lesson.videoUrl, "");

  const quote = await handleAcademyApi(
    new Request("http://localhost/academy/api/checkout/quote", {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify({ bundleSlug: "full-academy", couponCode: "LAUNCH10" }),
    }),
  );
  const quoteBody = (await quote.json()) as { quote: { totalIls: number; courseSlugs: string[] } };
  assert.equal(quoteBody.quote.courseSlugs.length, 6);
  assert.equal(quoteBody.quote.totalIls, 2990 - Math.round(2990 * 0.1));

  const checkout = await handleAcademyApi(
    new Request("http://localhost/academy/api/checkout", {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify({
        bundleSlug: "full-academy",
        couponCode: "LAUNCH10",
        idempotencyKey: "bundle-1",
        termsAccepted: true,
        installments: 3,
      }),
    }),
  );
  assert.equal(checkout.status, 200);
  const started = (await checkout.json()) as { orderId: string; redirectUrl: string };
  const sig = new URL(started.redirectUrl).searchParams.get("sig") || "";
  const webhook = await handleAcademyApi(
    new Request("http://localhost/academy/api/webhooks/test", {
      method: "POST",
      body: JSON.stringify({ orderId: started.orderId, sig }),
    }),
  );
  assert.equal(webhook.status, 200);
  const repeat = await handleAcademyApi(
    new Request("http://localhost/academy/api/webhooks/test", {
      method: "POST",
      body: JSON.stringify({ orderId: started.orderId, sig }),
    }),
  );
  const repeatBody = (await repeat.json()) as { alreadyPaid: boolean };
  assert.equal(repeatBody.alreadyPaid, true);

  const opened = await handleAcademyApi(
    new Request(`http://localhost/academy/api/learn/vibe-coding/${hidden.slug}`, { headers: { cookie } }),
  );
  const openedBody = (await opened.json()) as { lesson: { locked: boolean; blocks: unknown[] } };
  assert.equal(openedBody.lesson.locked, false);
  assert.ok(openedBody.lesson.blocks.length > 0);

  const stranger = await handleAcademyApi(new Request(`http://localhost/academy/api/learn/vibe-coding/${hidden.slug}`));
  const strangerBody = (await stranger.json()) as { lesson: { locked: boolean; blocks: unknown[] } };
  assert.equal(strangerBody.lesson.locked, true);
  assert.equal(strangerBody.lesson.blocks.length, 0);

  const progress = await handleAcademyApi(
    new Request(`http://localhost/academy/api/learn/vibe-coding/${hidden.slug}/progress`, {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify({ completed: true }),
    }),
  );
  assert.equal(progress.status, 200);

  const quiz = paidLesson.modules[2].quiz;
  const quizResponse = await handleAcademyApi(
    new Request(`http://localhost/academy/api/learn/vibe-coding/quiz/${paidLesson.modules[2].slug}`, {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify({ answers: quiz.questions.map((question) => question.correctIndex) }),
    }),
  );
  const quizBody = (await quizResponse.json()) as { score: number; total: number };
  assert.equal(quizBody.score, quizBody.total);

  const outsider = await handleAcademyApi(new Request("http://localhost/academy/api/admin/orders"));
  assert.equal(outsider.status, 403);

  const adminLogin = await handleAcademyApi(
    new Request("http://localhost/academy/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@beosystem.test", password: "academy-admin-dev" }),
    }),
  );
  assert.equal(adminLogin.status, 200);
  const adminCookie = cookieFrom(adminLogin);
  const orders = await handleAcademyApi(new Request("http://localhost/academy/api/admin/orders?page=1", { headers: { cookie: adminCookie } }));
  assert.equal(orders.status, 200);
  const price = await handleAcademyApi(
    new Request("http://localhost/academy/api/admin/prices", {
      method: "PUT",
      headers: { cookie: adminCookie },
      body: JSON.stringify({ courseSlug: "ai-images", priceIls: 350, compareAtIls: null }),
    }),
  );
  assert.equal(price.status, 200);
  const live = await buildQuote(await getStore(), { courseSlug: "ai-images" });
  assert.equal(live.totalIls, 350);
});

test("stripe webhook signature", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  const raw = JSON.stringify({
    type: "checkout.session.completed",
    data: { object: { id: "cs_test", payment_status: "paid", metadata: { orderId: "order-1" } } },
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", "whsec_test").update(`${timestamp}.${raw}`).digest("hex");
  const parsed = await parseStripeWebhook(
    new Request("http://localhost/academy/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": `t=${timestamp},v1=${signature}` },
      body: raw,
    }),
  );
  assert.equal(parsed.orderId, "order-1");
  assert.equal(parsed.status, "paid");
  await assert.rejects(
    () =>
      parseStripeWebhook(
        new Request("http://localhost/academy/api/webhooks/stripe", {
          method: "POST",
          headers: { "stripe-signature": `t=${timestamp},v1=dead` },
          body: raw,
        }),
      ),
    /stripe-signature/,
  );
});
