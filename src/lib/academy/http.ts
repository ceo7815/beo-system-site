import { randomBytes } from "node:crypto";
import { verifyPassword, hashPassword, dummyPasswordHash } from "./crypto";
import { courses, getCourse, toPublicCourse } from "./content";
import { findLesson, presentLesson, progressSummary, canReadLesson, accessExpiry, entitlementActive, entitlementExpiry, REFUND_WINDOW_MS, AR_REFUND_WINDOW_MS } from "./access";
import { gradeQuiz, publicQuestions } from "./grade";
import { buildQuote, createPendingOrder } from "./commerce";
import { cancelEmail, magicLinkEmail, purchaseEmail, setPasswordEmail, sendMail } from "./email";
import { cancelEmailAr, magicLinkEmailAr, purchaseEmailAr, setPasswordEmailAr } from "./ar/emails";
import { FIRST_ACCESS_MS, magicToken, readMagic } from "./magic";
import { academyPublicBase, academyUrl } from "./public-url";
import { canIssueCertificate, runOnboarding, scheduleOnboarding, verifyUnsubscribe } from "./engagement";
import { issueInvoice } from "./invoice";
import { defaultMaxInstallments, formatInstallmentPlan, planInstallments } from "./installments";
import { clientIpAddress, commerceValue, purchaseEventId, sendMetaEvent } from "./meta";
import { applyUpsellDiscount, upsellFor } from "./sales-copy";
import { isPaymentTest } from "./test-product";
import {
  fetchZiinaIntent,
  ilsToAedFils,
  parseCardcomWebhook,
  parseStripeWebhook,
  parseZiinaWebhook,
  paymentProvider,
  startCheckout,
  verifyTestSignature,
  ZIINA_MIN_FILS,
} from "./payments";
import { getStore, productionAcademy, toPublicUser, type MemoryStore } from "./store";
import type { Coupon, QuizQuestion } from "./types";

const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 12;
const hits = new Map<string, number[]>();

function rateLimit(request: Request): boolean {
  if (process.env.NODE_ENV === "test") return false;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((stamp) => now - stamp < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > LIMIT;
}

function json(data: unknown, status = 200, extra?: HeadersInit): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "private, no-store",
      ...Object.fromEntries(new Headers(extra).entries()),
    },
  });
}

function cookieHeader(token: string): string {
  const secure = process.env.NODE_ENV === "production" || academyPublicBase().startsWith("https://") ? "; Secure" : "";
  return `academy_session=${token}; Path=/academy; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure}`;
}

function clearCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `academy_session=; Path=/academy; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

async function currentUser(request: Request) {
  const store = await getStore();
  const id = await store.userIdForSession(readCookie(request, "academy_session"));
  if (!id) return { store, user: null };
  const user = await store.findUserById(id);
  return { store, user };
}

const PRODUCTION_ORIGINS = new Set(["https://beosystem.com", "https://www.beosystem.com"]);

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  if (PRODUCTION_ORIGINS.has(origin)) return true;
  const host = request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function sessionCookie(store: MemoryStore, userId: string): Promise<string> {
  return cookieHeader(await store.issueSession(userId));
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (!text) return {};
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("json");
  return parsed as Record<string, unknown>;
}

async function signInLinks(
  store: MemoryStore,
  user: { id: string; email: string; name: string; loginNonce?: string; passwordNonce?: string },
  ttl = FIRST_ACCESS_MS,
  locale: "he" | "ar" = "he",
) {
  if (!user.loginNonce) await store.rotateNonce(user.id, "login");
  if (!user.passwordNonce) await store.rotateNonce(user.id, "password");
  const fresh = (await store.findUserById(user.id)) || user;
  const loginToken = magicToken({ email: fresh.email, purpose: "login", nonce: fresh.loginNonce || "" }, Date.now(), ttl);
  const passwordToken = magicToken({ email: fresh.email, purpose: "password", nonce: fresh.passwordNonce || "" }, Date.now(), ttl);
  return {
    loginUrl: academyUrl(`/magic?token=${encodeURIComponent(loginToken)}`, locale),
    passwordUrl: academyUrl(`/set-password?token=${encodeURIComponent(passwordToken)}`, locale),
  };
}

function paymentTestCharge(): { fils: number; aed: string; minimumAed: string; raised: boolean } | null {
  try {
    const raw = ilsToAedFils(1);
    const fils = Math.max(raw, ZIINA_MIN_FILS);
    return { fils, aed: (fils / 100).toFixed(2), minimumAed: (ZIINA_MIN_FILS / 100).toFixed(2), raised: fils > raw };
  } catch {
    return null;
  }
}

function phoneOk(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15;
}

async function mailLocale(store: MemoryStore, userId: string, requested: unknown): Promise<"he" | "ar"> {
  if (requested === "ar") return "ar";
  if (requested === "he") return "he";
  const orders = await store.listOrdersForUser(userId);
  const paid = orders.filter((order) => order.status === "paid");
  const arabic = paid.some((order) => order.locale === "ar");
  const hebrew = paid.some((order) => order.locale !== "ar");
  if (arabic && !hebrew) return "ar";
  return "he";
}

function campaignFor(body: Record<string, unknown>, locale: "he" | "ar", courseSlug: string): string {
  const given = String(body.utmCampaign || "").trim().slice(0, 120);
  if (given) return given;
  if (courseSlug === "ai-agents") return locale === "ar" ? "academy_agents_sa_ar" : "academy_agents_il_he";
  return "";
}

function emailOk(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function asCoupon(body: Record<string, unknown>, existing?: Coupon): Omit<Coupon, "id" | "uses"> | null {
  const code = String(body.code || existing?.code || "").trim().toUpperCase();
  const kind = body.kind === "fixed" || body.kind === "percent" ? body.kind : existing?.kind;
  const amount = Number(body.amount ?? existing?.amount);
  if (!code || (kind !== "percent" && kind !== "fixed") || !Number.isFinite(amount)) return null;
  if (kind === "percent" && (amount <= 0 || amount > 100)) return null;
  if (kind === "fixed" && amount <= 0) return null;
  const courseSlugs = Array.isArray(body.courseSlugs)
    ? body.courseSlugs.map((item) => String(item)).filter(Boolean)
    : body.courseSlugs === null
      ? null
      : (existing?.courseSlugs ?? null);
  return {
    code,
    kind,
    amount: Math.round(amount),
    expiresAt: body.expiresAt === null ? null : typeof body.expiresAt === "string" ? body.expiresAt : (existing?.expiresAt ?? null),
    maxUses: body.maxUses === null ? null : body.maxUses === undefined ? (existing?.maxUses ?? null) : Number(body.maxUses),
    courseSlugs,
    active: body.active === undefined ? (existing?.active ?? true) : Boolean(body.active),
  };
}

function academyLog(event: "webhook.received" | "order.paid" | "email.sent" | "email.failed", fields: Record<string, string | boolean>) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...fields }));
}

async function grantPaid(store: MemoryStore, orderId: string, providerRef: string, request: Request) {
  const result = await store.markOrderPaid(orderId, providerRef);
  academyLog("order.paid", { orderId: result.order.id, alreadyPaid: result.alreadyPaid });
  if (!result.alreadyPaid) {
    const user = await store.findUserById(result.order.userId);
    if (user) {
      const titles = result.order.items.map((item) => item.title);
      const learnSlug = result.order.courseSlugs.find((slug) => !isPaymentTest(slug)) || "";
      const locale = result.order.locale === "ar" ? "ar" : "he";
      const claimed = await store.claimSentMail(result.order.id, "purchase");
      if (claimed) {
        try {
          const links = await signInLinks(store, user, FIRST_ACCESS_MS, locale);
          const message = locale === "ar"
            ? purchaseEmailAr({
                name: user.name,
                email: user.email,
                titles,
                totalAed: result.order.totalAed ?? result.order.totalIls,
                orderId: result.order.id,
                accessUntil: result.order.paidAt ? accessExpiry(result.order.paidAt) : "",
                learnUrl: academyUrl(learnSlug ? `/learn/${learnSlug}` : "/account", "ar"),
                accountUrl: academyUrl("/account", "ar"),
                loginUrl: links.loginUrl,
                passwordUrl: links.passwordUrl,
                termsUrl: academyUrl("/legal/terms", "ar"),
              })
            : purchaseEmail({
            name: user.name,
            email: user.email,
            titles,
            totalIls: result.order.totalIls,
            orderId: result.order.id,
            accessUntil: result.order.paidAt ? accessExpiry(result.order.paidAt) : "",
            chargeInAed: result.order.provider === "ziina" || result.order.chargeCurrency === "AED",
            learnUrl: learnSlug ? academyUrl(`/learn/${learnSlug}`) : academyUrl("/account"),
            learnLabel: learnSlug ? "מתחילים ללמוד" : "לאזור האיشي",
            loginUrl: links.loginUrl,
            passwordUrl: links.passwordUrl,
            refundUrl: academyUrl("/legal/refund"),
          });
          message.to = user.email;
          const mailed = await sendMail(message);
          if (!mailed.sent) {
            await store.releaseSentMail(result.order.id, "purchase");
            academyLog("email.failed", { orderId: result.order.id, kind: "purchase", reason: "skipped" });
          } else {
            academyLog("email.sent", { orderId: result.order.id, kind: "purchase" });
            if (locale === "he" && !result.order.courseSlugs.every(isPaymentTest)) await scheduleOnboarding(store, user);
          }
        } catch {
          await store.releaseSentMail(result.order.id, "purchase");
          academyLog("email.failed", { orderId: result.order.id, kind: "purchase", reason: "error" });
        }
      }
      if ((process.env.ACADEMY_INVOICE_PROVIDER || "").trim()) {
        try {
          const invoice = await issueInvoice({
            orderId: result.order.id,
            totalIls: result.order.totalIls,
            email: user.email,
            name: user.name,
            description: result.order.items.map((item) => item.title).join(", "),
          });
          if (!invoice.skipped) await store.setInvoice(result.order.id, invoice.provider, invoice.url);
        } catch {
          /* a missing receipt does not revoke access */
        }
      }
    }
    if (result.order.metaConsent && !result.order.courseSlugs.every(isPaymentTest)) {
      const arabic = result.order.locale === "ar";
      const price = commerceValue(result.order);
      const thankYou = arabic ? `/academy/ar/thank-you?order=${result.order.id}` : `/academy/thank-you?order=${result.order.id}`;
      void sendMetaEvent({
        eventName: "Purchase",
        eventId: purchaseEventId(result.order.id),
        eventSourceUrl: new URL(request.url).origin + thankYou,
        value: price.value,
        currency: price.currency,
        contentIds: result.order.courseSlugs,
        contentType: "product",
        email: user?.email,
        phone: result.order.phone || user?.phone,
        firstName: user?.name,
        fbp: result.order.fbp,
        fbc: result.order.fbc,
        clientIp: clientIpAddress(request.headers.get("x-forwarded-for")),
        userAgent: request.headers.get("user-agent"),
      });
    }
  }
  return result;
}

function safeDownloadPath(courseSlug: string, file: string): string | null {
  if (!/^[\w-]+$/.test(courseSlug) || !/^[\w.-]+$/.test(file) || file.includes("..")) return null;
  return `${courseSlug}/${file}`;
}

export async function handleAcademyApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/academy\/api\/?/, "").split("/").filter(Boolean);
  const method = request.method.toUpperCase();
  const webhook = parts[0] === "webhooks";

  if (parts[0] === "health" && (method === "GET" || method === "HEAD")) {
    if (productionAcademy()) await getStore();
    if (method === "HEAD") return new Response(null, { status: 200, headers: { "cache-control": "no-store" } });
    return json({ ok: true });
  }

  if (!webhook && method !== "GET" && method !== "HEAD" && !sameOrigin(request)) {
    return json({ error: "הבקשה נחסמה" }, 403);
  }

  try {
    if (parts[0] === "auth" && parts[1] === "signup" && method === "POST") {
      if (rateLimit(request)) return json({ error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." }, 429);
      const body = await readJson(request);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (name.length < 2 || name.length > 80) return json({ error: "השם קצר מדי" }, 400);
      if (!emailOk(email)) return json({ error: "האימייל לא תקין" }, 400);
      if (password.length < 8 || password.length > 200) return json({ error: "הסיסמה צריכה לפחות 8 תווים" }, 400);
      const store = await getStore();
      try {
        const user = await store.createUser({
          name,
          email,
          passwordHash: await hashPassword(password),
          role: "student",
        });
        return json({ user: toPublicUser(user) }, 201, { "set-cookie": await sessionCookie(store, user.id) });
      } catch (error) {
        if (error instanceof Error && error.message === "email-taken") return json({ error: "האימייל כבר רשום" }, 409);
        throw error;
      }
    }

    if (parts[0] === "auth" && parts[1] === "login" && method === "POST") {
      if (rateLimit(request)) return json({ error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." }, 429);
      const body = await readJson(request);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const store = await getStore();
      const user = await store.findUserByEmail(email);
      const hash = user?.passwordHash || (await dummyPasswordHash());
      const match = await verifyPassword(password, hash);
      if (!user || !match) return json({ error: "אימייל או סיסמה לא נכונים" }, 401);
      return json({ user: toPublicUser(user) }, 200, { "set-cookie": await sessionCookie(store, user.id) });
    }

    if (parts[0] === "auth" && parts[1] === "magic" && method === "POST") {
      if (rateLimit(request)) return json({ error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." }, 429);
      const body = await readJson(request);
      const email = String(body.email || "").trim().toLowerCase();
      if (!emailOk(email)) return json({ error: "האימייל לא תקין" }, 400);
      const store = await getStore();
      const user = await store.findUserByEmail(email);
      if (user) {
        const locale = await mailLocale(store, user.id, body.locale);
        const links = await signInLinks(store, user, 7 * 24 * 60 * 60 * 1000, locale);
        const message = body.purpose === "password"
          ? locale === "ar"
            ? setPasswordEmailAr({ name: user.name, url: links.passwordUrl })
            : setPasswordEmail({ name: user.name, url: links.passwordUrl })
          : locale === "ar"
            ? magicLinkEmailAr({ name: user.name, url: links.loginUrl })
            : magicLinkEmail({ name: user.name, url: links.loginUrl });
        message.to = user.email;
        try {
          await sendMail(message);
        } catch {
          /* the response stays the same so the address is not confirmed */
        }
      }
      return json({ ok: true });
    }

    if (parts[0] === "auth" && parts[1] === "redeem" && method === "POST") {
      const body = await readJson(request);
      const claims = readMagic(String(body.token || ""));
      if (!claims) return json({ error: "הקישור לא תקף או שפג תוקפו" }, 400);
      const store = await getStore();
      const user = await store.findUserByEmail(claims.email);
      if (!user) return json({ error: "הקישור לא תקף או שפג תוקפו" }, 400);
      if (claims.purpose === "login") {
        if (!user.loginNonce || user.loginNonce !== claims.nonce) return json({ error: "הקישור כבר נוצל" }, 400);
        await store.rotateNonce(user.id, "login");
        const nextLocale = body.locale === "ar" ? "ar" : "he";
        return json({ ok: true, next: academyUrl("/account", nextLocale) }, 200, { "set-cookie": await sessionCookie(store, user.id) });
      }
      const password = String(body.password || "");
      if (password.length < 8 || password.length > 200) return json({ error: "הסיסמה צריכה לפחות 8 תווים" }, 400);
      if (!user.passwordNonce || user.passwordNonce !== claims.nonce) return json({ error: "הקישור כבר נוצל" }, 400);
      await store.setPassword(user.id, await hashPassword(password));
      const nextLocale = body.locale === "ar" ? "ar" : "he";
      return json({ ok: true, next: academyUrl("/account", nextLocale) }, 200, { "set-cookie": await sessionCookie(store, user.id) });
    }

    if (parts[0] === "auth" && parts[1] === "logout" && method === "POST") {
      const store = await getStore();
      await store.revokeSession(readCookie(request, "academy_session"));
      return json({ ok: true }, 200, { "set-cookie": clearCookie() });
    }

    if (parts[0] === "auth" && parts[1] === "me" && method === "GET") {
      const { user } = await currentUser(request);
      return json({ user: user ? toPublicUser(user) : null });
    }

    if (parts[0] === "catalog" && method === "GET") {
      const store = await getStore();
      const bundles = (await store.listBundles()).filter((bundle) => bundle.active);
      const coursePayload = await Promise.all(
        courses.map(async (course) => {
          const override = await store.getPrice(course.slug);
          const price = override?.priceIls ?? course.priceIls;
          return {
            ...toPublicCourse(course, override ? { priceIls: override.priceIls, compareAtIls: override.compareAtIls } : undefined),
            maxInstallments: override?.maxInstallments ?? defaultMaxInstallments(price),
          };
        }),
      );
      return json({ courses: coursePayload, bundles });
    }

    if (parts[0] === "checkout" && parts[1] === "quote" && method === "POST") {
      const body = await readJson(request);
      const store = await getStore();
      const courseSlug = stringOrNull(body.courseSlug);
      const quote = applyUpsellDiscount(
        await buildQuote(store, {
          courseSlug,
          bundleSlug: stringOrNull(body.bundleSlug),
          couponCode: stringOrNull(body.couponCode),
        }),
        body.upsell === true,
      );
      const provider = paymentProvider();
      if (provider === "ziina") quote.maxInstallments = 1;
      return json({ quote, charge: isPaymentTest(courseSlug) ? paymentTestCharge() : null });
    }

    if (parts[0] === "checkout" && method === "POST" && parts.length === 1) {
      const { store, user: sessionUser } = await currentUser(request);
      const body = await readJson(request);
      if (body.termsAccepted !== true) return json({ error: "צריך לאשר את תנאי הרכישה" }, 400);
      let user = sessionUser;
      if (!user) {
        const name = String(body.name || "").trim();
        const email = String(body.email || "").trim().toLowerCase();
        const phone = String(body.phone || "").trim();
        if (name.length < 2 || name.length > 80) return json({ error: "השם קצר מדי" }, 400);
        if (!emailOk(email)) return json({ error: "האימייל לא תקין" }, 400);
        if (!phoneOk(phone)) return json({ error: "הטלפון לא תקין" }, 400);
        user = await store.findUserByEmail(email);
        if (!user) {
          user = await store.createUser({
            name,
            email,
            phone,
            passwordHash: await hashPassword(randomBytes(24).toString("base64url")),
            role: "student",
          });
        } else {
          await store.updateUserContact(user.id, { phone });
        }
      }
      const provider = paymentProvider();
      const acceptedAt = new Date().toISOString();
      await store.addConsent({
        email: user.email,
        userId: user.id,
        kind: "terms",
        accepted: true,
        source: "checkout",
      });
      if (body.marketingOptIn === true) {
        await store.addConsent({
          email: user.email,
          userId: user.id,
          kind: "marketing",
          accepted: true,
          source: "checkout",
        });
      }
      try {
        const created = await createPendingOrder(store, {
          userId: user.id,
          courseSlug: stringOrNull(body.courseSlug),
          bundleSlug: stringOrNull(body.bundleSlug),
          couponCode: stringOrNull(body.couponCode),
          provider,
          idempotencyKey: stringOrNull(body.idempotencyKey) || undefined,
          installments: Number(body.installments || 1),
          termsAcceptedAt: acceptedAt,
          marketingOptIn: body.marketingOptIn === true,
          metaConsent: body.metaConsent === true,
          phone: String(body.phone || user.phone || ""),
          utmSource: String(body.utmSource || "").slice(0, 120),
          utmMedium: String(body.utmMedium || "").slice(0, 120),
          utmCampaign: campaignFor(body, body.locale === "ar" ? "ar" : "he", stringOrNull(body.courseSlug) || ""),
          utmContent: String(body.utmContent || "").slice(0, 120),
          utmTerm: String(body.utmTerm || "").slice(0, 120),
          termsVersion: typeof body.termsVersion === "string" ? body.termsVersion.slice(0, 80) : null,
          fbclid: String(body.fbclid || "").slice(0, 200),
          fbp: String(body.fbp || "").slice(0, 200),
          fbc: String(body.fbc || "").slice(0, 200),
          upsell: body.upsell === true,
          locale: body.locale === "ar" ? "ar" : "he",
        });
        const start = await startCheckout(created.order, request.url);
        await store.setPaymentDraft(created.order.id, {
          providerRef: start.providerRef,
          chargeFils: start.chargeFils ?? null,
          chargeCurrency: start.chargeCurrency ?? null,
          metaConsent: body.metaConsent === true,
        });
        if (body.metaConsent === true && !created.order.courseSlugs.every(isPaymentTest)) {
          const price = commerceValue(created.order);
          const checkoutPath = created.order.locale === "ar" ? "/academy/ar/checkout" : "/academy/checkout";
          void sendMetaEvent({
            eventName: "InitiateCheckout",
            eventId: created.order.eventId,
            eventSourceUrl: new URL(request.url).origin + checkoutPath,
            value: price.value,
            currency: price.currency,
            contentIds: created.order.courseSlugs,
            contentType: "product",
            email: user.email,
            phone: created.order.phone || user.phone,
            firstName: user.name,
            fbp: created.order.fbp,
            fbc: created.order.fbc,
            clientIp: clientIpAddress(request.headers.get("x-forwarded-for")),
            userAgent: request.headers.get("user-agent"),
          });
        }
        return json({
          orderId: created.order.id,
          eventId: created.order.eventId,
          totalIls: created.order.totalIls,
          currency: created.order.currency,
          installments: created.order.installments,
          installmentLabel: formatInstallmentPlan(
            planInstallments(created.order.totalIls, created.order.installments),
          ),
          redirectUrl: start.redirectUrl,
          provider: start.provider,
          reused: created.reused,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "checkout";
        if (
          message === "cardcom-not-configured" ||
          message === "stripe-not-configured" ||
          message === "ziina-not-configured" ||
          message === "ziina-rate-missing" ||
          message === "ziina-amount" ||
          message === "price-unset"
        ) {
          const error =
            message === "ziina-rate-missing"
              ? "שער ההמרה לדירהם לא הוגדר"
              : message === "ziina-amount"
                ? "סכום החיוב נמוך מהמינימום של Ziina"
                : "ספק הסליקה לא הוגדר בשרת";
          return json({ error }, message === "ziina-amount" ? 400 : 501);
        }
        return json({ error: message === "quote-invalid" ? "אי אפשר לחשב את ההזמנה" : "אי אפשר לפתוח תשלום" }, 400);
      }
    }

    if (parts[0] === "orders" && parts[1] && method === "GET") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const order = await store.findOrder(parts[1]);
      if (!order || (order.userId !== user.id && user.role !== "admin")) return json({ error: "ההזמנה לא נמצאה" }, 404);
      return json({
        order: {
          id: order.id,
          status: order.status,
          totalIls: order.totalIls,
          totalAed: order.totalAed,
          currency: order.currency,
          locale: order.locale,
          items: order.items,
          courseSlugs: order.courseSlugs,
          eventId: order.eventId,
          paidAt: order.paidAt,
          installments: order.installments || 1,
          installmentLabel: formatInstallmentPlan(planInstallments(order.totalIls, order.installments || 1)),
          invoiceUrl: order.invoiceUrl || null,
          accessUntil: order.paidAt ? accessExpiry(order.paidAt) : null,
        },
      });
    }

    if (parts[0] === "account" && parts[1] === "purchases" && method === "GET") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const orders = await store.listOrdersForUser(user.id);
      const cancellations = await store.listCancellations(user.id);
      const purchases = orders
        .filter((order) => order.status === "paid" && order.paidAt)
        .map((order) => {
          const cancellation = cancellations.find((row) => row.orderId === order.id) ?? null;
          const windowMs = order.locale === "ar" ? AR_REFUND_WINDOW_MS : REFUND_WINDOW_MS;
          const within = Date.now() <= Date.parse(order.paidAt || "") + windowMs;
          return {
            id: order.id,
            locale: order.locale,
            currency: order.currency,
            totalAed: order.totalAed,
            totalIls: order.totalIls,
            paidAt: order.paidAt,
            accessUntil: order.paidAt ? accessExpiry(order.paidAt) : null,
            titles: order.items.map((item) => item.title),
            canCancel: within && cancellation?.status !== "accepted",
            cancellation: cancellation
              ? { status: cancellation.status, refundBy: cancellation.refundBy, requestedAt: cancellation.requestedAt }
              : null,
          };
        });
      return json({ purchases });
    }

    if (parts[0] === "account" && parts[1] === "cancel" && method === "POST") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const body = await readJson(request);
      try {
        const order = await store.findOrder(String(body.orderId || ""));
        const arabic = order?.locale === "ar";
        let allowRefund = true;
        if (arabic && order) {
          const rows = await store.listProgress(user.id);
          allowRefund = !rows.some((row) => order.courseSlugs.includes(row.courseSlug) && row.completed);
        }
        const cancellation = await store.requestCancellation(user.id, String(body.orderId || ""), new Date(), {
          windowMs: arabic ? AR_REFUND_WINDOW_MS : REFUND_WINDOW_MS,
          allowRefund,
        });
        const message = arabic
          ? cancelEmailAr({
              name: user.name,
              orderId: cancellation.orderId,
              accepted: cancellation.status === "accepted",
              refundBy: cancellation.refundBy,
            })
          : cancelEmail({
          name: user.name,
          orderId: cancellation.orderId,
          accepted: cancellation.status === "accepted",
          refundBy: cancellation.refundBy,
        });
        message.to = user.email;
        try {
          await sendMail(message);
        } catch {
          /* the request is stored even if mail fails */
        }
        const arabicOrder = order?.locale === "ar";
        return json({
          cancellation,
          message: arabicOrder
            ? cancellation.status === "accepted"
              ? "تم قبول الإلغاء. أُغلق الوصول، ويُعاد المبلغ خلال 7 أيام."
              : "يمكنك إلغاء الطلب واسترداد المبلغ خلال 7 أيام ما لم يتم فتح الوصول إلى الدورة. بعد فتح الوصول لا يتم الاسترداد، إلا في حال وجود عطل يمنع الوصول."
            : cancellation.status === "accepted"
              ? "הביטול התקבל. הגישה נסגרה, וההחזר יועבר בתוך 14 יום."
              : "הבקשה נרשמה. חלפו 14 יום מהרכישה, ולכן אין החזר לפי ההבטחה, למעט זכות לפי דין או תקלה.",
        });
      } catch (error) {
        if (error instanceof Error && error.message === "cancel-not-allowed") {
          return json({ error: "אי אפשר לבטל את ההזמנה הזו" }, 400);
        }
        throw error;
      }
    }

    if (parts[0] === "payments" && parts[1] === "ziina" && parts[2] === "confirm" && method === "POST") {
      const { store, user } = await currentUser(request);
      const body = await readJson(request);
      const order = await store.findOrder(String(body.orderId || ""));
      if (!order) return json({ error: "ההזמנה לא נמצאה" }, 404);
      if (user && user.id !== order.userId && user.role !== "admin") return json({ error: "ההזמנה לא נמצאה" }, 404);
      let alreadyPaid = order.status === "paid";
      if (!alreadyPaid && order.provider === "ziina") {
        const intentId = order.providerRef || String(body.intentId || "");
        if (intentId) {
          const intent = await fetchZiinaIntent(intentId);
          if (intent.operation_id && intent.operation_id !== order.id) return json({ error: "ההזמנה לא תואמת" }, 400);
          if (intent.status === "completed") {
            const result = await grantPaid(store, order.id, intent.id, request);
            alreadyPaid = result.alreadyPaid;
          } else if (intent.status === "failed" || intent.status === "canceled") {
            await store.markOrderStatus(order.id, intent.status === "canceled" ? "canceled" : "failed", intent.id);
          }
        }
      }
      const fresh = await store.findOrder(order.id);
      if (!fresh) return json({ error: "ההזמנה לא נמצאה" }, 404);
      const payload = {
        ok: true,
        alreadyPaid,
        status: fresh.status,
        order: {
          id: fresh.id,
          status: fresh.status,
          totalIls: fresh.totalIls,
          totalAed: fresh.totalAed,
          currency: fresh.currency,
          locale: fresh.locale,
          items: fresh.items,
          courseSlugs: fresh.courseSlugs,
          eventId: fresh.eventId,
        },
        upsell: fresh.courseSlugs.length === 1 ? upsellFor(fresh.courseSlugs[0]) : null,
      };
      if (fresh.status !== "paid") return json(payload);
      return json(payload, 200, { "set-cookie": await sessionCookie(store, fresh.userId) });
    }

    if (webhook && parts[1] === "test" && method === "POST") {
      const body = await readJson(request);
      const orderId = String(body.orderId || "");
      academyLog("webhook.received", { provider: "test", orderId });
      const sig = String(body.sig || "");
      if (!verifyTestSignature(orderId, sig)) return json({ error: "חתימה לא תקינה" }, 401);
      const store = await getStore();
      if (!(await store.claimWebhook("test", orderId))) return json({ ok: true, alreadyPaid: true, duplicate: true });
      try {
        const result = await grantPaid(store, orderId, `test_${orderId}`, request);
        return json({ ok: true, alreadyPaid: result.alreadyPaid, status: result.order.status });
      } catch (error) {
        await store.releaseWebhook("test", orderId);
        throw error;
      }
    }

    if (webhook && parts[1] === "cardcom" && method === "POST") {
      const parsed = await parseCardcomWebhook(request);
      academyLog("webhook.received", { provider: "cardcom", orderId: parsed.orderId });
      const store = await getStore();
      const eventKey = `${parsed.orderId}:${parsed.status}:${parsed.providerRef}`;
      if (!(await store.claimWebhook("cardcom", eventKey))) return json({ ok: true, alreadyPaid: parsed.status === "paid", duplicate: true });
      try {
        if (parsed.status !== "paid") {
          await store.markOrderStatus(parsed.orderId, "failed", parsed.providerRef);
          return json({ ok: true, status: "failed" });
        }
        const result = await grantPaid(store, parsed.orderId, parsed.providerRef, request);
        return json({ ok: true, alreadyPaid: result.alreadyPaid });
      } catch (error) {
        await store.releaseWebhook("cardcom", eventKey);
        throw error;
      }
    }

    if (webhook && parts[1] === "stripe" && method === "POST") {
      const parsed = await parseStripeWebhook(request);
      academyLog("webhook.received", { provider: "stripe", orderId: parsed.orderId });
      const store = await getStore();
      const eventKey = `${parsed.orderId}:${parsed.status}:${parsed.providerRef}`;
      if (!(await store.claimWebhook("stripe", eventKey))) return json({ ok: true, alreadyPaid: parsed.status === "paid", duplicate: true });
      try {
        if (parsed.status !== "paid") {
          await store.markOrderStatus(parsed.orderId, "failed", parsed.providerRef);
          return json({ ok: true, status: "failed" });
        }
        const result = await grantPaid(store, parsed.orderId, parsed.providerRef, request);
        return json({ ok: true, alreadyPaid: result.alreadyPaid });
      } catch (error) {
        await store.releaseWebhook("stripe", eventKey);
        throw error;
      }
    }

    if (webhook && parts[1] === "ziina" && method === "POST") {
      const parsed = await parseZiinaWebhook(request);
      academyLog("webhook.received", { provider: "ziina", orderId: parsed.operationId || "" });
      if (parsed.event !== "payment_intent.status.updated") return json({ ok: true, ignored: true });
      const store = await getStore();
      const byOperation = parsed.operationId ? await store.findOrder(parsed.operationId) : null;
      const order = byOperation || (parsed.intentId ? await store.findOrderByProviderRef(parsed.intentId) : null);
      if (!order) return json({ error: "ההזמנה לא נמצאה" }, 404);
      if (parsed.status !== "completed" && parsed.status !== "failed" && parsed.status !== "canceled") {
        return json({ ok: true, status: parsed.status });
      }
      const eventKey = `${parsed.intentId || parsed.operationId}:${parsed.status}`;
      if (!(await store.claimWebhook("ziina", eventKey))) {
        return json({ ok: true, alreadyPaid: parsed.status === "completed", duplicate: true });
      }
      try {
        if (parsed.status !== "completed") {
          await store.markOrderStatus(order.id, parsed.status === "canceled" ? "canceled" : "failed", parsed.intentId);
          return json({ ok: true, status: parsed.status });
        }
        const result = await grantPaid(store, order.id, parsed.intentId, request);
        return json({ ok: true, alreadyPaid: result.alreadyPaid });
      } catch (error) {
        await store.releaseWebhook("ziina", eventKey);
        throw error;
      }
    }

    if (parts[0] === "meta" && method === "POST") {
      const body = await readJson(request);
      if (body.consent !== true) return json({ skipped: true });
      const eventName = String(body.eventName || "");
      const eventId = String(body.eventId || "");
      if (!eventId || !["PageView", "ViewContent", "InitiateCheckout"].includes(eventName)) {
        return json({ skipped: true });
      }
      const currency = body.currency === "AED" ? "AED" : "ILS";
      void sendMetaEvent({
        eventName: eventName as "PageView" | "ViewContent" | "InitiateCheckout",
        eventId,
        eventSourceUrl: typeof body.eventSourceUrl === "string" ? body.eventSourceUrl : undefined,
        value: typeof body.value === "number" ? body.value : undefined,
        currency,
        contentIds: Array.isArray(body.contentIds) ? body.contentIds.map(String) : undefined,
        contentName: typeof body.contentName === "string" ? body.contentName : undefined,
        contentType: body.contentType === "product" || eventName === "ViewContent" ? "product" : undefined,
        clientIp: clientIpAddress(request.headers.get("x-forwarded-for")),
        userAgent: request.headers.get("user-agent"),
        fbp: typeof body.fbp === "string" ? body.fbp.slice(0, 200) : undefined,
        fbc: typeof body.fbc === "string" ? body.fbc.slice(0, 200) : undefined,
      });
      return json({ accepted: true });
    }

    if (parts[0] === "learn" && parts[1] && method === "GET" && parts.length === 2) {
      return learnCourse(request, parts[1]);
    }

    if (parts[0] === "learn" && parts[1] && parts[2] && method === "GET" && parts.length === 3) {
      return learnLesson(request, parts[1], parts[2]);
    }

    if (parts[0] === "learn" && parts[1] && parts[2] && parts[3] === "progress" && method === "POST") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const course = getCourse(parts[1]);
      const found = course ? findLesson(course, parts[2]) : null;
      if (!course || !found) return json({ error: "השיעור לא נמצא" }, 404);
      const entitled = await store.hasEntitlement(user.id, course.slug);
      if (!canReadLesson(found.lesson, entitled)) return json({ error: "אין גישה לשיעור" }, 403);
      const body = await readJson(request);
      const row = await store.upsertProgress({
        userId: user.id,
        courseSlug: course.slug,
        lessonSlug: found.lesson.slug,
        completed: Boolean(body.completed),
      });
      return json({ progress: row, summary: progressSummary(course, await store.listProgress(user.id, course.slug)) });
    }

    if (parts[0] === "learn" && parts[1] && parts[2] && parts[3] === "exercise" && method === "POST") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const course = getCourse(parts[1]);
      const found = course ? findLesson(course, parts[2]) : null;
      if (!course || !found) return json({ error: "השיעור לא נמצא" }, 404);
      const entitled = await store.hasEntitlement(user.id, course.slug);
      if (!canReadLesson(found.lesson, entitled)) return json({ error: "אין גישה לשיעור" }, 403);
      const body = await readJson(request);
      const text = String(body.text || "").slice(0, 8000);
      const note = await store.saveExercise({ userId: user.id, courseSlug: course.slug, lessonSlug: found.lesson.slug, text });
      return json({ exercise: { text: note.text, updatedAt: note.updatedAt } });
    }

    if (parts[0] === "learn" && parts[1] && parts[2] === "quiz" && parts[3] && method === "POST") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const course = getCourse(parts[1]);
      const courseModule = course?.modules.find((item) => item.slug === parts[3]);
      if (!course || !courseModule) return json({ error: "הבוחן לא נמצא" }, 404);
      if (!(await store.hasEntitlement(user.id, course.slug))) return json({ error: "הבוחן נפתח אחרי רכישה" }, 403);
      const body = await readJson(request);
      const answers = Array.isArray(body.answers) ? body.answers.map((item) => Number(item)) : [];
      const graded = gradeQuiz(courseModule.quiz.questions, answers);
      const attempt = await store.addQuizAttempt({
        userId: user.id,
        courseSlug: course.slug,
        moduleSlug: courseModule.slug,
        score: graded.score,
        total: graded.total,
        answers,
      });
      return json({ attemptId: attempt.id, ...graded });
    }

    if (parts[0] === "learn" && parts[1] && parts[2] && parts[3] === "note" && method === "POST") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const course = getCourse(parts[1]);
      const found = course ? findLesson(course, parts[2]) : null;
      if (!course || !found) return json({ error: "השיעור לא נמצא" }, 404);
      const entitled = await store.hasEntitlement(user.id, course.slug);
      if (!canReadLesson(found.lesson, entitled)) return json({ error: "אין גישה לשיעור" }, 403);
      const body = await readJson(request);
      const note = await store.saveNote({
        userId: user.id,
        courseSlug: course.slug,
        lessonSlug: found.lesson.slug,
        text: String(body.text || "").slice(0, 8000),
      });
      return json({ note: { text: note.text, updatedAt: note.updatedAt } });
    }

    if (parts[0] === "learn" && parts[1] && parts[2] === "project" && method === "POST") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const course = getCourse(parts[1]);
      if (!course) return json({ error: "הקורס לא נמצא" }, 404);
      if (!(await store.hasEntitlement(user.id, course.slug))) return json({ error: "הפרויקט נפתח אחרי רכישה" }, 403);
      const body = await readJson(request);
      const submission = await store.saveSubmission({
        userId: user.id,
        courseSlug: course.slug,
        text: String(body.text || "").slice(0, 8000),
        link: String(body.link || "").slice(0, 500),
      });
      const eligible = await canIssueCertificate(store, user.id, course.slug);
      const courseTitle = body.locale === "ar" && course.slug === "ai-agents" ? "بناء وكلاء الذكاء الاصطناعي" : course.title;
      const certificate = eligible
        ? await store.addCertificate({ userId: user.id, studentName: user.name, courseSlug: course.slug, courseTitle })
        : await store.findCertificateFor(user.id, course.slug);
      return json({ submission, certificate });
    }

    if (parts[0] === "learn" && parts[1] && parts[2] === "certificate" && method === "POST") {
      const { store, user } = await currentUser(request);
      if (!user) return json({ error: "צריך להתחבר" }, 401);
      const course = getCourse(parts[1]);
      if (!course) return json({ error: "הקורס לא נמצא" }, 404);
      if (!(await canIssueCertificate(store, user.id, course.slug))) {
        return json({ error: "התעודה נפתחת אחרי כל השיעורים והגשת הפרויקט" }, 403);
      }
      const body = await readJson(request);
      const courseTitle = body.locale === "ar" && course.slug === "ai-agents" ? "بناء وكلاء الذكاء الاصطناعي" : course.title;
      const certificate = await store.addCertificate({
        userId: user.id,
        studentName: user.name,
        courseSlug: course.slug,
        courseTitle,
      });
      return json({ certificate });
    }

    if (parts[0] === "downloads" && parts[1] && parts[2] && method === "GET") {
      return sendDownload(request, decodeURIComponent(parts[1]), decodeURIComponent(parts[2]));
    }

    if (parts[0] === "settings" && method === "GET") {
      const store = await getStore();
      const settings = await store.getSettings();
      return json({ settings: { ...settings, ...brandInstructor() } });
    }

    if (parts[0] === "preview-lead" && method === "POST") {
      if (rateLimit(request)) return json({ error: "יותר מדי ניסיונות" }, 429);
      const body = await readJson(request);
      const email = String(body.email || "").trim().toLowerCase();
      const courseSlug = String(body.courseSlug || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !getCourse(courseSlug)) {
        return json({ error: "אימייל או קורס לא תקינים" }, 400);
      }
      const store = await getStore();
      await store.addLead(email, courseSlug);
      return json({ ok: true });
    }

    if (parts[0] === "unsubscribe" && method === "POST") {
      const body = await readJson(request);
      const email = String(body.email || "").trim().toLowerCase();
      const token = String(body.token || "");
      if (!verifyUnsubscribe(email, token)) return json({ error: "הקישור לא תקין" }, 400);
      const store = await getStore();
      await store.unsubscribe(email);
      return json({ ok: true });
    }

    if (parts[0] === "jobs" && parts[1] === "onboarding" && method === "POST") {
      const secret = process.env.ACADEMY_JOB_SECRET || "";
      const header = request.headers.get("x-academy-job-secret") || "";
      if (!secret || header !== secret) return json({ error: "אין הרשאה להרצה" }, 401);
      const store = await getStore();
      return json(await runOnboarding(store));
    }

    if (parts[0] === "verify" && parts[1] && method === "GET") {
      const store = await getStore();
      const certificate = await store.findCertificate(parts[1]);
      if (!certificate) return json({ error: "התעודה לא נמצאה" }, 404);
      return json({
        certificate: {
          verificationId: certificate.verificationId,
          studentName: certificate.studentName,
          courseTitle: certificate.courseTitle,
          issuedAt: certificate.issuedAt,
        },
      });
    }

    if (parts[0] === "admin") {
      const { store, user } = await currentUser(request);
      if (!user || user.role !== "admin") return json({ error: "אין הרשאת ניהול" }, 403);
      return admin(request, store, parts.slice(1), method);
    }

    return json({ error: "לא נמצא" }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "error";
    if (message === "order-missing") return json({ error: "ההזמנה לא נמצאה" }, 404);
    if (message === "coupon-exhausted" || message === "coupon-expired" || message === "coupon-invalid") {
      return json({ error: "הקופון כבר לא ניתן למימוש" }, 409);
    }
    if (message.includes("signature") || message.includes("not-configured")) {
      return json({ error: "אימות הספק נכשל" }, 401);
    }
    return json({ error: "שגיאה בשרת האקדמיה" }, 500);
  }
}

function brandInstructor() {
  return {
    instructorName: "Beo Systems",
    instructorRole: "Beo Systems",
    instructorPhoto: "",
    instructorBio: "",
    instructorIsPlaceholder: false,
  };
}

function stringOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

async function learnCourse(request: Request, slug: string): Promise<Response> {
  const course = getCourse(slug);
  if (!course) return json({ error: "הקורס לא נמצא" }, 404);
  const { store, user } = await currentUser(request);
  const entitled = user ? await store.hasEntitlement(user.id, course.slug) : false;
  const rows = user ? await store.listProgress(user.id, course.slug) : [];
  const summary = progressSummary(course, rows);
  const done = new Set(rows.filter((row) => row.completed).map((row) => row.lessonSlug));
  const lessons = course.modules.flatMap((module) =>
    module.lessons.map((lesson) => ({
      moduleSlug: module.slug,
      moduleTitle: module.title,
      slug: lesson.slug,
      title: lesson.title,
      summary: lesson.summary,
      minutes: lesson.minutes,
      preview: lesson.preview,
      locked: !canReadLesson(lesson, entitled),
      completed: done.has(lesson.slug),
    })),
  );
  const quizzes = entitled
    ? await Promise.all(
        course.modules.map(async (module) => {
          const attempts = user ? await store.listQuizAttempts(user.id, course.slug, module.slug) : [];
          const best = attempts.reduce((max, attempt) => Math.max(max, attempt.score), 0);
          return {
            moduleSlug: module.slug,
            title: module.quiz.title,
            questions: publicQuestions(module.quiz.questions as QuizQuestion[]),
            attempts: attempts.length,
            bestScore: attempts.length ? best : null,
            total: module.quiz.questions.length,
          };
        }),
      )
    : [];
  const submission = user ? await store.findSubmission(user.id, course.slug) : null;
  const certificate = user ? await store.findCertificateFor(user.id, course.slug) : null;
  const entitlement = user ? await store.findEntitlement(user.id, course.slug) : null;
  const accessUntil = entitlement && entitlementActive(entitlement) ? entitlementExpiry(entitlement) : null;
  return json({
    course: toPublicCourse(course),
    entitled,
    accessUntil,
    summary,
    lessons,
    quizzes,
    finalProject: course.finalProject,
    submission,
    certificate,
    eligible: user ? await canIssueCertificate(store, user.id, course.slug) : false,
  });
}

async function learnLesson(request: Request, courseSlug: string, lessonSlug: string): Promise<Response> {
  const course = getCourse(courseSlug);
  const found = course ? findLesson(course, lessonSlug) : null;
  if (!course || !found) return json({ error: "השיעור לא נמצא" }, 404);
  const { store, user } = await currentUser(request);
  const entitled = user ? await store.hasEntitlement(user.id, course.slug) : false;
  const allowed = canReadLesson(found.lesson, entitled);
  const exercise = allowed && user ? await store.findExercise(user.id, course.slug, found.lesson.slug) : null;
  const note = allowed && user ? await store.findNote(user.id, course.slug, found.lesson.slug) : null;
  const rows = user ? await store.listProgress(user.id, course.slug) : [];
  const row = rows.find((item) => item.lessonSlug === found.lesson.slug);
  const order = course.modules.flatMap((module) => module.lessons.map((lesson) => lesson.slug));
  const index = order.indexOf(found.lesson.slug);
  const isLastInModule = found.module.lessons.at(-1)?.slug === found.lesson.slug;
  const attempts =
    entitled && user && isLastInModule ? await store.listQuizAttempts(user.id, course.slug, found.module.slug) : [];
  return json({
    course: { slug: course.slug, title: course.title },
    module: { slug: found.module.slug, title: found.module.title },
    lesson: presentLesson(found.lesson, course.slug, allowed),
    entitled,
    completed: Boolean(row?.completed),
    exercise: exercise ? { text: exercise.text, updatedAt: exercise.updatedAt } : null,
    note: note ? { text: note.text, updatedAt: note.updatedAt } : null,
    prevSlug: index > 0 ? order[index - 1] : null,
    nextSlug: index >= 0 && index < order.length - 1 ? order[index + 1] : null,
    isLastInModule,
    summary: progressSummary(course, rows),
    chapters: course.modules.map((module) => ({
      slug: module.slug,
      title: module.title,
      lessons: module.lessons.map((lesson) => ({
        slug: lesson.slug,
        title: lesson.title,
        locked: !canReadLesson(lesson, entitled),
        completed: rows.some((item) => item.lessonSlug === lesson.slug && item.completed),
        current: lesson.slug === found.lesson.slug,
      })),
    })),
    quiz:
      entitled && isLastInModule
        ? {
            moduleSlug: found.module.slug,
            title: found.module.quiz.title,
            questions: publicQuestions(found.module.quiz.questions),
            attempts: attempts.length,
            bestScore: attempts.length ? Math.max(...attempts.map((attempt) => attempt.score)) : null,
            total: found.module.quiz.questions.length,
          }
        : null,
  });
}

async function sendDownload(request: Request, courseSlug: string, file: string): Promise<Response> {
  const relative = safeDownloadPath(courseSlug, file);
  if (!relative) return json({ error: "קובץ לא תקין" }, 400);
  const course = getCourse(courseSlug);
  if (!course) return json({ error: "הקורס לא נמצא" }, 404);
  const lessonSlug = file.replace(/-(prompts|checklist|template)\.md$/, "");
  const found = findLesson(course, lessonSlug);
  if (!found) return json({ error: "הקובץ לא נמצא" }, 404);
  const { store, user } = await currentUser(request);
  const entitled = user ? await store.hasEntitlement(user.id, course.slug) : false;
  if (!canReadLesson(found.lesson, entitled)) return json({ error: "אין גישה לקובץ" }, 403);
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const full = join(process.cwd(), "content", "academy", "downloads", courseSlug, file);
  try {
    const body = await readFile(full);
    return new Response(body, {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="${file}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch {
    return json({ error: "הקובץ עוד לא הוכן" }, 404);
  }
}

async function admin(request: Request, store: MemoryStore, parts: string[], method: string): Promise<Response> {
  if (parts[0] === "orders" && method === "GET") {
    const url = new URL(request.url);
    const page = await store.listOrders(Number(url.searchParams.get("page") || 1), 20);
    const users = await Promise.all(page.items.map((order) => store.findUserById(order.userId)));
    return json({
      ...page,
      items: page.items.map((order, index) => ({
        id: order.id,
        status: order.status,
        totalIls: order.totalIls,
        currency: order.currency,
        items: order.items,
        couponCode: order.couponCode,
        provider: order.provider,
        createdAt: order.createdAt,
        paidAt: order.paidAt,
        student: users[index] ? { email: users[index]?.email, name: users[index]?.name } : null,
      })),
    });
  }
  if (parts[0] === "students" && method === "GET") {
    const url = new URL(request.url);
    const page = await store.listUsers(Number(url.searchParams.get("page") || 1), 20);
    const items = await Promise.all(
      page.items.map(async (student) => ({
        ...student,
        courses: (await store.listEntitlements(student.id)).map((row) => row.courseSlug),
      })),
    );
    return json({ ...page, items });
  }
  if (parts[0] === "state" && method === "GET") {
    const prices = await Promise.all(
      courses.map(async (course) => {
        const override = await store.getPrice(course.slug);
        return {
          slug: course.slug,
          title: course.title,
          priceIls: override?.priceIls ?? course.priceIls,
          compareAtIls: override ? override.compareAtIls : course.compareAtIls,
          catalogPriceIls: course.priceIls,
          maxInstallments: override?.maxInstallments ?? null,
        };
      }),
    );
    return json({
      prices,
      coupons: await store.listCoupons(),
      bundles: await store.listBundles(),
    });
  }
  if (parts[0] === "prices" && method === "PUT") {
    const body = await readJson(request);
    const courseSlug = String(body.courseSlug || "");
    const priceIls = Number(body.priceIls);
    if (!getCourse(courseSlug) || !Number.isInteger(priceIls) || priceIls < 0 || priceIls > 100000) {
      return json({ error: "מחיר לא תקין" }, 400);
    }
    const compareAtIls = body.compareAtIls === null || body.compareAtIls === "" ? null : Number(body.compareAtIls);
    const maxInstallments = body.maxInstallments === undefined || body.maxInstallments === "" ? null : Number(body.maxInstallments);
    await store.setPrice({
      courseSlug,
      priceIls,
      compareAtIls: Number.isFinite(compareAtIls) ? compareAtIls : null,
      maxInstallments: maxInstallments && maxInstallments >= 1 && maxInstallments <= 12 ? Math.floor(maxInstallments) : null,
    });
    return json({ ok: true });
  }
  if (parts[0] === "coupons" && method === "POST") {
    const body = await readJson(request);
    const coupon = asCoupon(body);
    if (!coupon || (coupon.maxUses !== null && (!Number.isFinite(coupon.maxUses) || coupon.maxUses < 1))) {
      return json({ error: "קופון לא תקין" }, 400);
    }
    const saved = await store.upsertCoupon(coupon);
    return json({ coupon: saved });
  }
  if (parts[0] === "coupons" && parts[1] && method === "DELETE") {
    await store.deleteCoupon(parts[1]);
    return json({ ok: true });
  }
  if (parts[0] === "bundles" && method === "POST") {
    const body = await readJson(request);
    const slug = String(body.slug || "").trim();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const priceIls = Number(body.priceIls);
    const courseSlugs = Array.isArray(body.courseSlugs) ? body.courseSlugs.map(String) : [];
    if (!slug || !title || !Number.isInteger(priceIls) || priceIls < 0 || courseSlugs.length === 0) {
      return json({ error: "חבילה לא תקינה" }, 400);
    }
    if (courseSlugs.some((item) => !getCourse(item))) return json({ error: "קורס לא מוכר בחבילה" }, 400);
    const saved = await store.upsertBundle({
      id: typeof body.id === "string" ? body.id : undefined,
      slug,
      title,
      description,
      priceIls,
      courseSlugs,
      active: body.active === undefined ? true : Boolean(body.active),
    });
    return json({ bundle: saved });
  }
  if (parts[0] === "bundles" && parts[1] && method === "DELETE") {
    await store.deleteBundle(parts[1]);
    return json({ ok: true });
  }
  if (parts[0] === "settings" && method === "PUT") {
    const body = await readJson(request);
    const current = await store.getSettings();
    const saved = await store.saveSettings({
      guaranteeText: String(body.guaranteeText ?? current.guaranteeText).slice(0, 2000),
      ...brandInstructor(),
    });
    return json({ settings: saved });
  }
  if (parts[0] === "consents" && method === "GET") {
    const url = new URL(request.url);
    return json(await store.listConsents(Number(url.searchParams.get("page") || 1), 20));
  }
  if (parts[0] === "submissions" && method === "GET") {
    const url = new URL(request.url);
    return json(await store.listSubmissions(Number(url.searchParams.get("page") || 1), 20));
  }
  if (parts[0] === "certificates" && method === "GET") {
    const url = new URL(request.url);
    return json(await store.listCertificates(Number(url.searchParams.get("page") || 1), 20));
  }
  return json({ error: "לא נמצא" }, 404);
}
