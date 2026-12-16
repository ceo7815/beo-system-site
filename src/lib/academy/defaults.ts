import type { AcademySettings, Bundle, Coupon } from "./types";

/** Default commercial data. The file store copies these on first boot. Admin edits live in the store. */
export const defaultBundles: Omit<Bundle, "id">[] = [
  {
    slug: "visual-pack",
    title: "חבילת תוכן ויזואלי",
    description: "קורס התמונות וקורס הסרטונים יחד, במחיר אחד.",
    courseSlugs: ["ai-images", "ai-video"],
    priceIls: 794,
    active: true,
  },
  {
    slug: "business-pack",
    title: "חבילת עסק וסוכנים",
    description: "אוטומציה לעסק ובניית סוכנים, במחיר אחד.",
    courseSlugs: ["ai-for-business", "ai-agents"],
    priceIls: 1394,
    active: true,
  },
  {
    slug: "full-academy",
    title: "מסלול האקדמיה המלא",
    description: "ששת הקורסים במסלול אחד. מתחילים מצ'אט ומסיימים בבניית מוצר.",
    courseSlugs: [
      "chatgpt-from-zero",
      "ai-for-business",
      "ai-agents",
      "ai-images",
      "ai-video",
      "vibe-coding",
    ],
    priceIls: 2990,
    active: true,
  },
];

export const defaultCoupons: Omit<Coupon, "id" | "uses">[] = [
  {
    code: "LAUNCH10",
    kind: "percent",
    amount: 10,
    expiresAt: "2027-03-31T20:59:59.000Z",
    maxUses: 100,
    courseSlugs: null,
    active: true,
  },
];

export const ACADEMY_SELLER = "Beo Systems L.L.C";
export const ACADEMY_CONTACT_EMAIL = "ceo@beosystem.co.il";

export const defaultSettings: AcademySettings = {
  guaranteeText:
    "החזר מלא בתוך 14 יום מיום הרכישה, בלי דמי ביטול ובלי תלות בהתקדמות. מבטלים באזור האישי או בדוא״ל ceo@beosystem.co.il. ההחזר יועבר בתוך 14 יום מהבקשה.",
  instructorName: "Beo Systems",
  instructorRole: "Beo Systems",
  instructorPhoto: "",
  instructorBio: "",
  instructorIsPlaceholder: false,
};

export const DEV_ADMIN_EMAIL = "admin@beosystem.test";
export const DEV_ADMIN_PASSWORD = "academy-admin-dev";
export const DEV_ADMIN_NAME = "הנהלת האקדמיה";
