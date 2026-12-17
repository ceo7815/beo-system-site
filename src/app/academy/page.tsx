import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { LivePrice } from "@/components/academy/client";
import { BundleCover, CourseCover } from "@/components/academy/cover";
import { coverAlt } from "@/lib/academy/cover";
import { courses, toPublicCourse } from "@/lib/academy/content";
import { salesPromise } from "@/lib/academy/sales-copy";
import { defaultBundles } from "@/lib/academy/defaults";
import { pageMetadata, breadcrumbJsonLd } from "@/lib/seo";
import { AED_CHARGE_LINE, formatIls } from "@/lib/academy/money";

const title = "אקדמיה לבינה מלאכותית";
const description =
  "אקדמיית ביו סיסטם: שישה קורסים בעברית על שיחה, אוטומציה, סוכנים, תמונות, סרטונים ובניית מוצר. שיעורים כתובים, תרגיל ובוחן. המחיר מוצג בשקלים והחיוב בדירהם.";

export const metadata: Metadata = pageMetadata({ title, description, path: "/academy" });

const steps = [
  { n: "01", title: "שיעור עם סרטון", body: "כל שיעור כולל סרטון, כתוביות בעברית, טקסט, דוגמה ותרגיל." },
  { n: "02", title: "תרגול ובוחן", body: "בסוף כל מודול יש בוחן שנבדק מיד. התשובות הנכונות נשמרות בחשבון." },
  { n: "03", title: "רכישה באתר", body: "המחיר מוצג בשקלים. החיוב בפועל הוא בדירהם (AED) לפי שער היום, דרך Ziina. אחרי אישור התשלום הקורס נפתח בחשבון." },
  { n: "04", title: "המשך מהשיעור האחרון", body: "ההתקדמות נשמרת. חוזרים לשיעור שבו עצרתם." },
];

const faq = [
  { q: "אפשר לראות שיעור לפני שמשלמים?", a: "כן. בכל קורס פתוחים שני שיעורים ראשונים, כולל הסרטון, ההנחיות והתרגיל." },
  { q: "איך נפתחת הגישה?", a: "נרשמים, משלמים באתר, והקורס נוסף לחשבון אחרי שהתשלום מאושר. מי שלא רכש לא מקבל את גוף השיעור." },
  { q: "יש קופון או חבילה?", a: "יש חבילות של כמה קורסים, ואפשר להזין קופון בקופה. הקופון נבדק בשרת, כולל תוקף ומכסת שימוש." },
];

export default function AcademyHomePage() {
  const cards = courses.map((course) => toPublicCourse(course));
  return (
    <main>
      <JsonLd data={breadcrumbJsonLd([{ name: "אקדמיה", path: "/academy" }])} />
      <p className="academy-kicker">אקדמיה</p>
      <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight md:text-6xl">אקדמיה לבינה מלאכותית של ביו סיסטם</h1>
      <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">
        שישה קורסים בעברית, מהשיחה הראשונה ועד סוכן, תמונה, סרטון ומוצר. בלי המלצות מומצאות ובלי מספר תלמידים. רואים שני שיעורים, ואז מחליטים.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link className="academy-btn" href="#courses">
          לקורסים
        </Link>
        <Link className="academy-btn secondary" href="/academy/signup">
          פתיחת חשבון
        </Link>
      </div>

      <section id="courses" className="mt-16 scroll-mt-28">
        <h2 className="text-3xl font-semibold">הקורסים</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {cards.map((course, index) => (
            <article key={course.slug} className="academy-card flex flex-col">
              <CourseCover src={course.coverUrl} alt={coverAlt(course.title)} />
              <p className="text-sm text-brand-hot">
                {String(index + 1).padStart(2, "0")} · {course.level}
              </p>
              <h3 className="mt-3 text-2xl font-semibold leading-snug">
                <Link href={`/academy/courses/${course.slug}`}>{course.title}</Link>
              </h3>
              <p className="mt-3 flex-1 text-muted leading-7">{salesPromise(course.slug)}</p>
              <p className="mt-3 text-sm text-muted">
                {course.moduleCount} מודולים · {course.lessonCount} שיעורים
              </p>
              <LivePrice slug={course.slug} priceIls={course.priceIls} compareAtIls={course.compareAtIls} />
              <Link className="academy-btn mt-4 w-full sm:w-fit" href={`/academy/courses/${course.slug}`}>
                לעמוד הקורס
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section id="bundles" className="mt-16 scroll-mt-28">
        <h2 className="text-3xl font-semibold">חבילות</h2>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {defaultBundles.map((bundle) => (
            <article key={bundle.slug} className="academy-card">
              <BundleCover
                covers={bundle.courseSlugs.flatMap((slug) => {
                  const course = cards.find((item) => item.slug === slug);
                  return course ? [{ slug: course.slug, title: course.title, coverUrl: course.coverUrl }] : [];
                })}
              />
              <h3 className="text-xl font-semibold">{bundle.title}</h3>
              <p className="mt-3 text-muted leading-7">{bundle.description}</p>
              <p className="mt-4 text-2xl font-semibold">{formatIls(bundle.priceIls)}</p>
              <p className="mt-1 text-sm leading-6 text-muted">{AED_CHARGE_LINE}</p>
              <Link className="academy-btn mt-4 w-full" href={`/academy/checkout?bundle=${bundle.slug}`}>
                לרכישת החבילה
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-16">
        <h2 className="text-3xl font-semibold">איך לומדים</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-2">
          {steps.map((step) => (
            <li key={step.n} className="academy-card">
              <p className="text-brand-hot">{step.n}</p>
              <h3 className="mt-2 text-xl font-semibold">{step.title}</h3>
              <p className="mt-2 leading-7 text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16">
        <h2 className="text-3xl font-semibold">שאלות</h2>
        <div className="mt-6 space-y-3">
          {faq.map((item) => (
            <details key={item.q} className="academy-card">
              <summary className="cursor-pointer text-lg font-semibold">{item.q}</summary>
              <p className="mt-3 leading-7 text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
