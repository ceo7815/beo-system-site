import { courses, getCourse } from "./content";
import type { Quote } from "./types";

export const GUARANTEE_LINE = "לא אהבת? לא למדת? 14 יום כסף חזרה, בלי שאלות";

export const NOT_FOR_LINE = "מי שמחפש שמישהו אחר יפעיל עבורו את העסק, או תעודה של גוף אחר.";

export const BEO_LINE = "ביו סיסטם בונה מערכות בינה מלאכותית לעסקים, ומכאן גם הקורסים.";

const NEXT_SLUG: Record<string, string> = {
  "chatgpt-from-zero": "ai-for-business",
  "ai-for-business": "ai-agents",
  "ai-agents": "ai-for-business",
  "ai-images": "ai-video",
  "ai-video": "vibe-coding",
  "vibe-coding": "ai-for-business",
};

const BENEFITS: Record<string, string[]> = {
  "chatgpt-from-zero": ["לכתוב מייל ללקוח בדקה", "לסכם פגישה בשניות", "ספריית פרומפטים מוכנה לעסק"],
  "ai-for-business": ["מענה ראשון לפנייה בלי להתחיל מאפס", "מעקב אחד ברור במקום פתקים", "טיוטה מוכנה, ושליחה רק אחרי שאישרתם"],
  "ai-agents": [
    "מכין תשובה לכל פנייה תוך שניות",
    "חוסך זמן על כל פנייה",
    "למיין פנייה בוואטסאפ לשאלה, הזמנה, תלונה או בקשה מחוץ לתחום",
    "לפתוח משימה אחת כשצריך לבדוק יומן, מסירה או טיפול",
    "לארוז את המיון, הטיוטה והמשימה בלי לחפש את ההודעה מחדש",
  ],
  "ai-images": ["תמונת מוצר לפוסט בלי לחכות למעצב", "סדרה שנראית אחידה", "קובץ מוכן לפוסט ולסטורי"],
  "ai-video": ["סרטון קצר לעסק בלי צוות הפקה", "כתוביות בעברית על המסך", "קובץ לסטורי וקובץ לאתר"],
  "vibe-coding": ["דף שירות בעברית שעולה לאוויר", "טופס פניות שעובד", "בדיקה לפני פרסום, בלי הפתעות"],
};

const PROMISE: Record<string, (count: number) => string> = {
  "chatgpt-from-zero": (count) => `לומדים להשתמש ב־ChatGPT ולחסוך שעות עבודה בשבוע. מאפס, בעברית, ${count} שיעורים קצרים`,
  "ai-for-business": (count) => `לומדים להכניס AI לעסק ולחסוך שעות על פניות ומעקב. בעברית, ${count} שיעורים קצרים`,
  "ai-agents": (count) => `סוכן AI שקורא פניות בוואטסאפ, ממיין ופותח משימה, ואתם מאשרים. ${count} שיעורים קצרים בעברית`,
  "ai-images": (count) => `לומדים לייצר תמונות לעסק בלי מעצב בכל פוסט. בעברית, ${count} שיעורים קצרים`,
  "ai-video": (count) => `לומדים להפיק סרטון עסקי קצר בלי צוות הפקה. בעברית, ${count} שיעורים קצרים`,
  "vibe-coding": (count) => `לומדים לבנות דף או כלי קטן עם AI, ולבדוק לפני פרסום. בעברית, ${count} שיעורים קצרים`,
};

export function lessonStats(slug: string): { count: number; minutes: number } {
  const course = getCourse(slug);
  if (!course) return { count: 0, minutes: 0 };
  const lessons = course.modules.flatMap((module) => module.lessons);
  return {
    count: lessons.length,
    minutes: lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
  };
}

export function salesPromise(slug: string): string {
  const { count } = lessonStats(slug);
  return PROMISE[slug]?.(count) || `קורס בעברית, ${count} שיעורים קצרים`;
}

export function salesBenefits(slug: string): string[] {
  return BENEFITS[slug] || [];
}

export const AGENTS_CONTROL = "שליטה מלאה, שום דבר לא יוצא בלי אישור שלך";

export const AGENTS_MODULES: { slug: string; title: string; summary: string }[] = [
  { slug: "agent", title: "פנייה אחת, תמונה ברורה", summary: "רואים איך פנייה בוואטסאפ הופכת למיון, לטיוטה ולמשימה." },
  { slug: "tools", title: "רק מה שהסוכן רשאי לעשות", summary: "שתי פעולות: לקרוא את הפנייה ולפתוח משימה." },
  { slug: "flow", title: "אותו סדר בכל פנייה", summary: "הסוכן עובד על הפנייה הזו, לא על כל מה שנאמר אתמול." },
  { slug: "tests", title: "בדיקה לפני שנוגעים בלקוח", summary: "חמישה מקרים קבועים, כולל הודעה חסרה או בקשה חריגה." },
  { slug: "human", title: "חבילה מוכנה אליך", summary: "מקבלים את המיון, את הטיוטה ואת המשימה, ומחליטים איך להמשיך." },
  { slug: "ship", title: "התחלה קטנה", summary: "קודם בודקים בלי פעולה, אחר כך על ערוץ אחד, ורק אחרי מדגם מרחיבים." },
];

export function marketLine(priceIls: number): string {
  return `קורסים כאלה נמכרים באלפי שקלים, אצלנו ₪${priceIls}`;
}

export type UpsellOffer = {
  slug: string;
  title: string;
  priceIls: number;
  discountIls: number | null;
};

/** Empty or unset means no buyer discount is shown or applied. */
export function upsellDiscountIls(): number | null {
  const raw = (process.env.ACADEMY_UPSELL_DISCOUNT_ILS || "").trim();
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) return null;
  return value;
}

export function upsellFor(courseSlug: string): UpsellOffer | null {
  const nextSlug = NEXT_SLUG[courseSlug];
  const course = nextSlug ? getCourse(nextSlug) : null;
  if (!course) return null;
  return {
    slug: course.slug,
    title: course.title,
    priceIls: course.priceIls,
    discountIls: upsellDiscountIls(),
  };
}

export function applyUpsellDiscount(quote: Quote, enabled: boolean): Quote {
  const discount = enabled ? upsellDiscountIls() : null;
  if (!discount || quote.items.length !== 1 || quote.totalIls <= 1) return quote;
  const cut = Math.min(discount, quote.totalIls - 1);
  return { ...quote, discountIls: quote.discountIls + cut, totalIls: quote.totalIls - cut };
}

export function catalogLessonCounts(): Record<string, number> {
  return Object.fromEntries(courses.map((course) => [course.slug, course.modules.reduce((sum, module) => sum + module.lessons.length, 0)]));
}
