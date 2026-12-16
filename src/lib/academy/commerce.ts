import { randomUUID } from "node:crypto";
import { courses, getCourse } from "./content";
import { clampInstallments, defaultMaxInstallments, planInstallments } from "./installments";
import { quotePurchase, type PricedCourse } from "./money";
import type { MemoryStore } from "./store";
import { arCoursePriceAed } from "./ar/pricing";
import { applyUpsellDiscount } from "./sales-copy";
import { isPaymentTest, PAYMENT_TEST_ILS, PAYMENT_TEST_SLUG, PAYMENT_TEST_TITLE, testProductEnabled } from "./test-product";
import type { Order, PaymentProviderId, Quote } from "./types";

export async function pricedCatalog(store: MemoryStore): Promise<PricedCourse[]> {
  const rows = await Promise.all(
    courses.map(async (course) => {
      const override = await store.getPrice(course.slug);
      return {
        slug: course.slug,
        title: course.title,
        priceIls: override?.priceIls ?? course.priceIls,
        compareAtIls: override ? override.compareAtIls : course.compareAtIls,
        maxInstallments: override?.maxInstallments ?? defaultMaxInstallments(override?.priceIls ?? course.priceIls),
      };
    }),
  );
  return rows;
}

export async function maxInstallmentsFor(store: MemoryStore, courseSlugs: string[], fallbackPrice: number): Promise<number> {
  if (courseSlugs.length === 0) return defaultMaxInstallments(fallbackPrice);
  const values = await Promise.all(
    courseSlugs.map(async (slug) => {
      const override = await store.getPrice(slug);
      const course = getCourse(slug);
      const price = override?.priceIls ?? course?.priceIls ?? fallbackPrice;
      return override?.maxInstallments ?? defaultMaxInstallments(price);
    }),
  );
  return Math.max(1, Math.min(...values));
}

function arQuote(slug: string): Quote {
  const amount = arCoursePriceAed(slug);
  if (amount == null) throw new Error("price-unset");
  return {
    items: [{ kind: "course", slug, title: "وكيل واتساب", unitIls: amount }],
    courseSlugs: [slug],
    subtotalIls: amount,
    discountIls: 0,
    totalIls: amount,
    couponCode: null,
    couponError: null,
    maxInstallments: 1,
  };
}

export async function buildQuote(
  store: MemoryStore,
  input: { courseSlug?: string | null; bundleSlug?: string | null; couponCode?: string | null },
  now = Date.now(),
): Promise<Quote> {
  if (isPaymentTest(input.courseSlug) && !input.bundleSlug) {
    if (!testProductEnabled()) {
      return {
        items: [],
        courseSlugs: [],
        subtotalIls: 0,
        discountIls: 0,
        totalIls: 0,
        couponCode: null,
        couponError: "המוצר לא זמין",
        maxInstallments: 1,
      };
    }
    return {
      items: [{ kind: "course", slug: PAYMENT_TEST_SLUG, title: PAYMENT_TEST_TITLE, unitIls: PAYMENT_TEST_ILS }],
      courseSlugs: [PAYMENT_TEST_SLUG],
      subtotalIls: PAYMENT_TEST_ILS,
      discountIls: 0,
      totalIls: PAYMENT_TEST_ILS,
      couponCode: null,
      couponError: null,
      maxInstallments: 1,
    };
  }
  const catalog = await pricedCatalog(store);
  const bySlug = new Map(catalog.map((course) => [course.slug, course]));
  if (input.bundleSlug) {
    const bundle = await store.findBundle(input.bundleSlug);
    if (!bundle || !bundle.active) {
      return {
        items: [],
        courseSlugs: [],
        subtotalIls: 0,
        discountIls: 0,
        totalIls: 0,
        couponCode: null,
        couponError: "החבילה לא זמינה",
        maxInstallments: 1,
      };
    }
    const coupon = input.couponCode ? await store.findCoupon(input.couponCode) : null;
    const quote = quotePurchase({ courses: catalog, bundle, coupon, now });
    quote.maxInstallments = await maxInstallmentsFor(store, quote.courseSlugs, quote.totalIls);
    return quote;
  }
  const course = input.courseSlug ? bySlug.get(input.courseSlug) : undefined;
  if (!course) {
    return {
      items: [],
      courseSlugs: [],
      subtotalIls: 0,
      discountIls: 0,
      totalIls: 0,
      couponCode: null,
      couponError: "לא נבחר קורס",
      maxInstallments: 1,
    };
  }
  const coupon = input.couponCode ? await store.findCoupon(input.couponCode) : null;
  const quote = quotePurchase({ courses: [course], bundle: null, coupon, now });
  quote.maxInstallments = await maxInstallmentsFor(store, quote.courseSlugs, quote.totalIls);
  return quote;
}

export async function createPendingOrder(
  store: MemoryStore,
  input: {
    userId: string;
    courseSlug?: string | null;
    bundleSlug?: string | null;
    couponCode?: string | null;
    provider: PaymentProviderId;
    idempotencyKey?: string;
    installments?: number;
    termsAcceptedAt?: string | null;
    termsVersion?: string | null;
    marketingOptIn?: boolean;
    metaConsent?: boolean;
    phone?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmContent?: string;
    utmTerm?: string;
    fbclid?: string;
    fbp?: string;
    fbc?: string;
    upsell?: boolean;
    locale?: "he" | "ar";
    totalAed?: number | null;
  },
): Promise<{ order: Order; quote: Quote; reused: boolean }> {
  const key = input.idempotencyKey || randomUUID();
  const existing = await store.findOrderByIdempotency(input.userId, key);
  if (existing) {
    return {
      order: existing,
      reused: true,
      quote: {
        items: existing.items,
        courseSlugs: existing.courseSlugs,
        subtotalIls: existing.subtotalIls,
        discountIls: existing.discountIls,
        totalIls: existing.totalIls,
        couponCode: existing.couponCode,
        couponError: null,
        maxInstallments: existing.installments || 1,
      },
    };
  }
  const quoted = input.locale === "ar"
    ? arQuote(input.courseSlug || "")
    : applyUpsellDiscount(await buildQuote(store, input), Boolean(input.upsell));
  const quote = quoted;
  if (quote.couponError || quote.items.length === 0 || quote.totalIls < 0) {
    throw new Error(quote.couponError || "quote-invalid");
  }
  const allowed = input.provider === "stripe" || input.provider === "ziina" ? 1 : quote.maxInstallments;
  const count = clampInstallments(input.installments ?? 1, allowed);
  const plan = planInstallments(quote.totalIls, count);
  const order = await store.createOrder({
    userId: input.userId,
    provider: input.provider,
    subtotalIls: quote.subtotalIls,
    discountIls: quote.discountIls,
    totalIls: quote.totalIls,
    couponCode: quote.couponCode,
    items: quote.items,
    courseSlugs: quote.courseSlugs,
    eventId: randomUUID(),
    idempotencyKey: key,
    installments: plan.count,
    installmentIls: plan.perIls,
    firstInstallmentIls: plan.firstIls,
    termsAcceptedAt: input.termsAcceptedAt ?? null,
    termsVersion: input.termsVersion ?? null,
    marketingOptIn: Boolean(input.marketingOptIn),
    metaConsent: Boolean(input.metaConsent),
    phone: input.phone || "",
    utmSource: input.utmSource || "",
    utmMedium: input.utmMedium || "",
    utmCampaign: input.utmCampaign || "",
    utmContent: input.utmContent || "",
    utmTerm: input.utmTerm || "",
    fbclid: input.fbclid || "",
    fbp: input.fbp || "",
    fbc: input.fbc || "",
    locale: input.locale ?? "he",
    currency: input.locale === "ar" ? "AED" : "ILS",
    totalAed: input.locale === "ar" ? quote.totalIls : null,
  });
  return { order, quote, reused: false };
}
