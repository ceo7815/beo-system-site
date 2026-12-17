import type { Bundle, Coupon, OrderItem, Quote } from "./types";

export const AED_CHARGE_LINE = "החיוב בפועל הוא בדירהם (AED) לפי שער היום, דרך Ziina, בכרטיס או ב Apple Pay.";

export function aedChargeNote(amountIls: number): string {
  void amountIls;
  return AED_CHARGE_LINE;
}

export function formatIls(amount: number): string {
  return new Intl.NumberFormat("he-IL", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export type PricedCourse = {
  slug: string;
  title: string;
  priceIls: number;
  maxInstallments?: number;
};

export function couponApplies(coupon: Coupon, courseSlugs: string[], now = Date.now()): string | null {
  if (!coupon.active) return "הקופון לא פעיל";
  if (coupon.expiresAt && Date.parse(coupon.expiresAt) < now) return "תוקף הקופון נגמר";
  if (coupon.maxUses !== null && coupon.uses >= coupon.maxUses) return "הקופון הגיע למכסת השימוש";
  if (coupon.kind === "percent" && (coupon.amount <= 0 || coupon.amount > 100)) return "אחוז ההנחה לא תקין";
  if (coupon.kind === "fixed" && coupon.amount <= 0) return "סכום ההנחה לא תקין";
  if (coupon.courseSlugs && coupon.courseSlugs.length > 0) {
    const allowed = courseSlugs.every((slug) => coupon.courseSlugs?.includes(slug));
    if (!allowed) return "הקופון לא חל על הקורסים בעגלה";
  }
  return null;
}

export function discountFor(coupon: Coupon, subtotalIls: number): number {
  if (subtotalIls <= 0) return 0;
  const raw = coupon.kind === "percent" ? Math.round((subtotalIls * coupon.amount) / 100) : coupon.amount;
  return Math.min(subtotalIls, Math.max(0, raw));
}

export function quotePurchase(input: {
  courses: PricedCourse[];
  bundle: Bundle | null;
  coupon: Coupon | null;
  now?: number;
}): Quote {
  const now = input.now ?? Date.now();
  let items: OrderItem[];
  let courseSlugs: string[];
  let subtotalIls: number;

  if (input.bundle) {
    const known = new Map(input.courses.map((course) => [course.slug, course]));
    const missing = input.bundle.courseSlugs.filter((slug) => !known.has(slug));
    if (missing.length > 0 || input.bundle.courseSlugs.length === 0) {
      return {
        items: [],
        courseSlugs: [],
        subtotalIls: 0,
        discountIls: 0,
        totalIls: 0,
        couponCode: null,
        maxInstallments: 1,
        couponError: "החבילה לא זמינה",
      };
    }
    items = [
      {
        kind: "bundle",
        slug: input.bundle.slug,
        title: input.bundle.title,
        unitIls: input.bundle.priceIls,
      },
    ];
    courseSlugs = [...input.bundle.courseSlugs];
    subtotalIls = input.bundle.priceIls;
  } else {
    items = input.courses.map((course) => ({
      kind: "course" as const,
      slug: course.slug,
      title: course.title,
      unitIls: course.priceIls,
    }));
    courseSlugs = input.courses.map((course) => course.slug);
    subtotalIls = items.reduce((sum, item) => sum + item.unitIls, 0);
  }

  if (items.length === 0) {
    return {
      items,
      courseSlugs,
      subtotalIls: 0,
      discountIls: 0,
      totalIls: 0,
      couponCode: null,
      maxInstallments: 1,
        couponError: "לא נבחר קורס",
    };
  }

  if (!input.coupon) {
    return {
      items,
      courseSlugs,
      subtotalIls,
      discountIls: 0,
      totalIls: subtotalIls,
      couponCode: null,
      maxInstallments: 1,
        couponError: null,
    };
  }

  const couponError = couponApplies(input.coupon, courseSlugs, now);
  if (couponError) {
    return {
      items,
      courseSlugs,
      subtotalIls,
      discountIls: 0,
      totalIls: subtotalIls,
      couponCode: null,
      maxInstallments: 1,
      couponError,
    };
  }

  const discountIls = discountFor(input.coupon, subtotalIls);
  return {
    items,
    courseSlugs,
    subtotalIls,
    discountIls,
    totalIls: subtotalIls - discountIls,
    couponCode: input.coupon.code,
    maxInstallments: 1,
        couponError: null,
  };
}
