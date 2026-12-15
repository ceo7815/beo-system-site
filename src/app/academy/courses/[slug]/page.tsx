import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { Blocks } from "@/components/academy/parts";
import { LivePrice, TrackView } from "@/components/academy/client";
import { courses, getCourse, toPublicCourse } from "@/lib/academy/content";
import { findLesson } from "@/lib/academy/access";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { absUrl, site } from "@/lib/site";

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
  const previews = course.modules
    .flatMap((module) => module.lessons)
    .filter((lesson) => lesson.preview)
    .map((lesson) => findLesson(course, lesson.slug)?.lesson)
    .filter((lesson) => lesson !== undefined);
  const minutes = course.modules.reduce(
    (sum, module) => sum + module.lessons.reduce((inner, lesson) => inner + lesson.minutes, 0),
    0,
  );

  return (
    <main>
      <TrackView contentId={course.slug} contentName={course.title} value={pub.priceIls} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "אקדמיה", path: "/academy" },
          { name: course.title, path: `/academy/courses/${course.slug}` },
        ])}
      />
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
      <p className="academy-kicker">{pub.level}</p>
      <h1 className="mt-4 text-4xl font-semibold leading-tight md:text-5xl">{course.title}</h1>
      <p className="mt-4 max-w-2xl text-lg leading-8 text-muted">{course.subtitle}</p>
      <LivePrice slug={course.slug} priceIls={pub.priceIls} compareAtIls={pub.compareAtIls} size="lg" />
      <p className="mt-3 text-sm text-muted">
        {pub.moduleCount} מודולים · {pub.lessonCount} שיעורים · {minutes} דקות קריאה
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link className="academy-btn" href={`/academy/checkout?course=${course.slug}`}>
          לרכישה
        </Link>
        <Link className="academy-btn secondary" href="#preview">
          שני שיעורים פתוחים
        </Link>
      </div>
      <p className="mt-6 max-w-3xl leading-8">{course.description}</p>

      <section className="mt-12 grid gap-4 md:grid-cols-2">
        <article className="academy-card">
          <h2 className="text-xl font-semibold">מה תדעו לעשות</h2>
          <ul className="mt-4 space-y-2 leading-7">
            {course.outcomes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        <article className="academy-card">
          <h2 className="text-xl font-semibold">למי זה מתאים</h2>
          <ul className="mt-4 space-y-2 leading-7">
            {course.audience.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </section>

      <section className="mt-12">
        <h2 className="text-3xl font-semibold">תוכנית הלימוד</h2>
        <div className="mt-6 space-y-4">
          {pub.modules.map((module, index) => (
            <article key={module.slug} className="academy-card">
              <h3 className="text-xl font-semibold">
                <span className="text-brand-hot">{String(index + 1).padStart(2, "0")} </span>
                {module.title}
              </h3>
              <p className="mt-2 text-muted leading-7">{module.summary}</p>
              <ul className="mt-4 space-y-2">
                {module.lessons.map((lesson) => (
                  <li key={lesson.slug} className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line py-2">
                    <span>{lesson.title}</span>
                    <span className="text-sm text-muted">
                      {lesson.preview ? "פתוח לצפייה" : "לתלמידים"} · {lesson.minutes} דק׳
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section id="preview" className="mt-12 scroll-mt-28">
        <h2 className="text-3xl font-semibold">שיעורים פתוחים</h2>
        <p className="mt-3 max-w-2xl leading-7 text-muted">אלה שני השיעורים הראשונים, במלואם. שאר השיעורים נפתחים אחרי רכישה.</p>
        <div className="mt-6 space-y-8">
          {previews.map((lesson) => (
            <article key={lesson.slug} className="academy-card">
              <h3 className="text-2xl font-semibold">{lesson.title}</h3>
              <p className="mt-2 text-muted">{lesson.summary}</p>
              <div className="academy-video mt-4">
                <p className="max-w-md leading-7">הסרטון לשיעור הזה עדיין לא זמין. השיעור הכתוב כאן הוא החומר עצמו.</p>
              </div>
              <div className="mt-6">
                <Blocks blocks={lesson.blocks} />
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-12 academy-card">
        <h2 className="text-2xl font-semibold">{course.finalProject.title}</h2>
        <p className="mt-3 leading-8">{course.finalProject.brief}</p>
        <ol className="mt-4 space-y-2">
          {course.finalProject.steps.map((step, index) => (
            <li key={step}>
              {index + 1}. {step}
            </li>
          ))}
        </ol>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm leading-6">
            <thead className="text-muted">
              <tr>
                <th className="py-2 text-start font-medium">קריטריון</th>
                <th className="py-2 text-start font-medium">משקל</th>
                <th className="py-2 text-start font-medium">מצוין</th>
                <th className="py-2 text-start font-medium">עובר</th>
              </tr>
            </thead>
            <tbody>
              {course.finalProject.rubric.map((row) => (
                <tr key={row.criterion} className="border-t border-line">
                  <td className="py-2">{row.criterion}</td>
                  <td className="py-2">{row.weight}</td>
                  <td className="py-2">{row.excellent}</td>
                  <td className="py-2">{row.pass}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-10">
        <Link className="academy-btn" href={`/academy/checkout?course=${course.slug}`}>
          המשך לרכישה
        </Link>
      </div>
    </main>
  );
}
