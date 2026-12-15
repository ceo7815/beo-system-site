import { randomUUID } from "node:crypto";
import { courses } from "./content";
import { quotePurchase, type PricedCourse } from "./money";
import type { MemoryStore } from "./store";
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
      };
    }),
  );
  return rows;
}

export async function buildQuote(
  store: MemoryStore,
  input: { courseSlug?: string | null; bundleSlug?: string | null; couponCode?: string | null },
  now = Date.now(),
): Promise<Quote> {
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
      };
    }
    const coupon = input.couponCode ? await store.findCoupon(input.couponCode) : null;
    return quotePurchase({
      courses: catalog,
      bundle,
      coupon,
      now,
    });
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
    };
  }
  const coupon = input.couponCode ? await store.findCoupon(input.couponCode) : null;
  return quotePurchase({ courses: [course], bundle: null, coupon, now });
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
      },
    };
  }
  const quote = await buildQuote(store, input);
  if (quote.couponError || quote.items.length === 0 || quote.totalIls < 0) {
    throw new Error(quote.couponError || "quote-invalid");
  }
  const order = await store.createOrder({
    userId: input.userId,
    provider: input.provider,
    currency: "ILS",
    subtotalIls: quote.subtotalIls,
    discountIls: quote.discountIls,
    totalIls: quote.totalIls,
    couponCode: quote.couponCode,
    items: quote.items,
    courseSlugs: quote.courseSlugs,
    eventId: randomUUID(),
    idempotencyKey: key,
  });
  return { order, quote, reused: false };
}
