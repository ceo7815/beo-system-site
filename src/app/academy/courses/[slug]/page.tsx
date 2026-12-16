import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { Blocks } from "@/components/academy/parts";
import { ChargeNote, LivePrice, TrackView } from "@/components/academy/client";
import { CourseCover } from "@/components/academy/cover";
import { coverAlt } from "@/lib/academy/cover";
import { InstructorCard } from "@/components/academy/instructor-card";
import { PreviewLeadForm, StickyBuy } from "@/components/academy/sales-widgets";
import { courses, getCourse, toPublicCourse } from "@/lib/academy/content";
import { defaultSettings } from "@/lib/academy/defaults";
import { lessonMedia } from "@/lib/academy/video";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { absUrl, site } from "@/lib/site";

const notFor: string[] = [
  "מי שמחפש תעודה של חברה אחרת. התעודה כאן היא של האקדמיה, אחרי השלמת השיעורים והפרויקט.",
  "מי שרוצה שנפעיל עבורו את העסק. הקורס מלמד אתכם לעשות את העבודה.",
  "מי שמחפש הבטחה לתוצאה עסקית. אין כאן מספרים ולא התחייבות ללקוחות חדשים.",
];

export const dynamicParams = false;

export function generateStaticParams() {
  return courses.map((course) => ({ slug: course.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const course = getCourse(slug);
  if (!course) return {};
  return pageMetadata({
    title: course.title,
    description: course.description,
    path: `/academy/courses/${course.slug}`,
  });
}

export default async function CourseSalesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const course = getCourse(slug);
  if (!course) notFound();
  const pub = toPublicCourse(course);
  const previews = course.modules.flatMap((module) => module.lessons).filter((lesson) => lesson.preview);
  const first = previews[0];
  const buy = `/academy/checkout?course=${course.slug}`;
  const previewMedia = first ? lessonMedia(course.slug, first.slug) : null;

  return (
    <main className="academy-sales">
      <TrackView contentId={course.slug} contentName={course.title} value={pub.priceIls} />
      <JsonLd data={breadcrumbJsonLd([{ name: "אקדמיה", path: "/academy" }, { name: course.title, path: `/academy/courses/${course.slug}` }])} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Course",
          name: course.title,
          description: course.description,
          inLanguage: "he",
          provider: { "@type": "Organization", name: site.nameEn, url: site.url },
          offers: {
            "@type": "Offer",
            price: String(pub.priceIls),
            priceCurrency: "ILS",
            availability: "https://schema.org/InStock",
            url: absUrl(`/academy/courses/${course.slug}`),
          },
        }}
      />
      <section>
        <CourseCover src={pub.coverUrl} alt={coverAlt(course.title)} />
        <p className="academy-kicker">{pub.level}</p>
        <h1 className="mt-3 text-4xl font-semibold leading-tight md:text-5xl">{course.title}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-8">{course.subtitle}</p>
        <LivePrice slug={course.slug} priceIls={pub.priceIls} compareAtIls={pub.compareAtIls} size="lg" />
        <ChargeNote slug={course.slug} priceIls={pub.priceIls} />
        <p className="mt-2 text-sm text-muted">תשלום אחד בדף של Ziina. Apple Pay מופיע שם.</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link className="academy-btn" href={buy}>לרכישה</Link>
          <a className="academy-btn secondary" href="#preview">שיעור פתוח</a>
        </div>
      </section>

      <section className="mt-12 grid gap-4 md:grid-cols-2">
        <article className="academy-card">
          <h2 className="text-xl font-semibold">למי זה מתאים</h2>
          <ul className="mt-3 space-y-2 leading-7">{course.audience.map((item) => <li key={item}>{item}</li>)}</ul>
        </article>
        <article className="academy-card">
          <h2 className="text-xl font-semibold">למי זה לא מתאים</h2>
          <ul className="mt-3 space-y-2 leading-7">{notFor.map((item) => <li key={item}>{item}</li>)}</ul>
        </article>
      </section>

      <section className="mt-12">
        <h2 className="text-3xl font-semibold">מה תדעו לעשות בסוף</h2>
        <ul className="mt-4 space-y-2 leading-8">{course.outcomes.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>

      <section className="mt-12">
        <h2 className="text-3xl font-semibold">תוכנית הלימוד</h2>
        <div className="mt-4 space-y-3">
          {pub.modules.map((module, index) => (
            <details key={module.slug} className="academy-card">
              <summary className="cursor-pointer text-lg font-semibold">
                {String(index + 1).padStart(2, "0")} {module.title}
              </summary>
              <p className="mt-3 text-muted">{module.summary}</p>
              <ul className="mt-3 space-y-2">
                {module.lessons.map((lesson) => (
                  <li key={lesson.slug} className="flex justify-between gap-3 border-t border-line py-2">
                    <span>{lesson.title}</span>
                    <span className="text-sm text-muted">{lesson.preview ? "פתוח" : "לתלמידים"}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section id="preview" className="mt-12 scroll-mt-8">
        <h2 className="text-3xl font-semibold">השיעור הראשון פתוח</h2>
        <p className="mt-3 max-w-2xl leading-7 text-muted">אפשר לקרוא אותו כאן בלי חשבון. השארת אימייל היא רשות, כדי שנזכור שביקשתם את השיעור.</p>
        <PreviewLeadForm courseSlug={course.slug} />
        {first ? (
          <article className="academy-card mt-6">
            <h3 className="text-2xl font-semibold">{first.title}</h3>
            <div className="academy-video mt-4">
              {previewMedia ? (
                <video className="h-full w-full" controls preload="metadata" crossOrigin="anonymous" src={previewMedia.videoUrl}>
                  <track kind="subtitles" srcLang="he" label="עברית" src={previewMedia.captionsUrl} default />
                </video>
              ) : (
                <p className="max-w-md leading-7">הסרטון לשיעור הזה עדיין לא זמין. השיעור הכתוב הוא החומר.</p>
              )}
            </div>
            <div className="mt-6">
              <Blocks blocks={first.blocks} />
            </div>
          </article>
        ) : null}
      </section>

      <InstructorCard />

      <section className="academy-card mt-12">
        <h2 className="text-2xl font-semibold">14 יום</h2>
        <p className="mt-3 leading-8">{defaultSettings.guaranteeText}</p>
        <p className="mt-3">
          <Link className="text-brand-hot" href="/academy/legal/refund">מדיניות הביטול וההחזר</Link>
        </p>
      </section>

      <section className="mt-12">
        <h2 className="text-3xl font-semibold">שאלות</h2>
        <div className="mt-4 space-y-3">
          {[
            ["האם יש סרטונים?", "רק אחרי שהם מופקים. עד אז כל שיעור כתוב, והנגן אומר שהסרטון עדיין לא זמין."],
            ["איך משלמים?", "המחיר בשקלים. החיוב בדירהם, בתשלום אחד, בדף של Ziina. Apple Pay מופיע בדף הזה."],
            ["לכמה זמן הגישה?", "ל 12 חודשים מיום הרכישה."],
            ["מה קורה אחרי 14 יום?", "אחרי 14 יום מיום הרכישה אין החזר, למעט תקלה או זכות לפי דין. הפרטים בעמוד ההחזר."],
          ].map(([q, a]) => (
            <details key={q} className="academy-card">
              <summary className="cursor-pointer font-semibold">{q}</summary>
              <p className="mt-3 leading-7 text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="academy-card mt-12">
        <h2 className="text-2xl font-semibold">{course.finalProject.title}</h2>
        <p className="mt-3 leading-8">{course.finalProject.brief}</p>
      </section>
      <StickyBuy href={buy} priceIls={pub.priceIls} plan="תשלום אחד" />
    </main>
  );
}
