import type { Metadata } from "next";
import Link from "next/link";
import { Blocks } from "@/components/academy/parts";
import { CourseTrailer, Testimonials } from "@/components/academy/trailer";
import { InstructorCard } from "@/components/academy/instructor-card";
import { PreviewLeadForm, StickyBuy } from "@/components/academy/sales-widgets";
import { arAiAgentsCourse } from "@/lib/academy/content/ar/ai-agents/course";
import { lessonMedia } from "@/lib/academy/video";
import { coverUrlFor } from "@/lib/academy/cover";
import { AR_AGENTS } from "@/lib/academy/ar/copy";
import { arPriceLabel, AR_AI_AGENTS_PRICE_AED } from "@/lib/academy/ar/pricing";
import { site } from "@/lib/site";
import { ArPolicyMark, ArWhatsAppLink } from "@/components/academy/ar/policy";
import { TrackView } from "@/components/academy/client";

export const metadata: Metadata = {
  title: "وكيل واتساب",
  description: AR_AGENTS.headline,
  robots: { index: false, follow: false },
};

export default function ArabicAgentsPage() {
  const course = arAiAgentsCourse;
  const cover = coverUrlFor("ai-agents");
  const lessons = course.modules.flatMap((module) => module.lessons);
  const first = lessons[0];
  const trailer = lessonMedia("ai-agents", "chat-vs-agent");
  const minutes = lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);
  const buy = "/academy/ar/checkout?course=ai-agents";

  return (
    <main className="academy-sales">
      <TrackView contentId="ai-agents" contentName={AR_AGENTS.headline} value={AR_AI_AGENTS_PRICE_AED} currency="AED" />
      <section>
        {trailer ? <CourseTrailer videoUrl={trailer.videoUrl} poster={cover} title={AR_AGENTS.headline} playLabel="تشغيل المعاينة" labelPrefix="معاينة" /> : null}
        <p className="mt-4 max-w-2xl leading-7">{AR_AGENTS.beo}</p>
        <p className="academy-kicker mt-6">{AR_AGENTS.kicker}</p>
        <h1 className="mt-3 text-4xl font-semibold leading-tight md:text-5xl">{AR_AGENTS.headline}</h1>
        <p className="mt-3 text-lg font-semibold text-brand">{AR_AGENTS.noCode}</p>
        <p className="mt-4 max-w-2xl text-lg leading-8">{AR_AGENTS.subline}</p>
        <p className="mt-3 max-w-2xl text-lg font-semibold leading-8">{AR_AGENTS.control}</p>
        <p className="mt-2 text-sm text-muted">{lessons.length} درساً، {minutes} دقيقة</p>
        <p className="mt-4 flex flex-wrap items-end gap-3">
          <span className="text-4xl font-semibold">{arPriceLabel(AR_AI_AGENTS_PRICE_AED)}</span>
          <span className="text-lg font-semibold leading-7">{AR_AGENTS.priceVat}</span>
        </p>
        <p className="mt-2 text-lg font-semibold">{AR_AGENTS.accessLine}</p>
        <ArPolicyMark size="hero" />
        <p className="mt-3 text-sm leading-6">{AR_AGENTS.sellerLine}. {site.email}. <ArWhatsAppLink /></p>
        <p className="mt-2 text-sm text-muted">{AR_AGENTS.payNote}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link className="academy-btn" href={buy}>{AR_AGENTS.buy}</Link>
          <a className="academy-btn secondary" href="#preview">{AR_AGENTS.preview}</a>
        </div>
        <ArPolicyMark />
      </section>

      <section className="mt-12 grid gap-4 md:grid-cols-2">
        <article className="academy-card">
          <h2 className="text-xl font-semibold">{AR_AGENTS.forWhomTitle}</h2>
          <ul className="mt-3 space-y-2 leading-7">
            {AR_AGENTS.forWhom.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </article>
      </section>

      <section className="mt-12">
        <h2 className="text-3xl font-semibold">{AR_AGENTS.outcomesTitle}</h2>
        <ul className="mt-4 space-y-2 leading-8">
          {AR_AGENTS.outcomes.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-3xl font-semibold">{AR_AGENTS.outlineTitle}</h2>
        <div className="mt-4 space-y-3">
          {course.modules.map((module, index) => {
            const benefit = AR_AGENTS.modules.find((item) => item.slug === module.slug);
            return (
              <details key={module.slug} className="academy-card">
                <summary className="cursor-pointer text-lg font-semibold">
                  {String(index + 1).padStart(2, "0")} {benefit?.title || module.title}
                </summary>
                <p className="mt-3 text-muted">{benefit?.summary || module.summary}</p>
                <ul className="mt-3 space-y-2">
                  {module.lessons.map((lesson) => (
                    <li key={lesson.slug} className="flex justify-between gap-3 border-t border-line py-2">
                      <Link href={`/academy/ar/learn/ai-agents/${lesson.slug}`}>{lesson.title}</Link>
                      <span className="text-sm text-muted">{lesson.preview ? "مفتوح" : "للمشتركين"}</span>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </section>

      <section id="preview" className="mt-12 scroll-mt-8">
        <h2 className="text-3xl font-semibold">{AR_AGENTS.openLessonTitle}</h2>
        <p className="mt-3 max-w-2xl leading-7 text-muted">{AR_AGENTS.openLessonBody}</p>
        <PreviewLeadForm courseSlug="ai-agents" locale="ar" />
        {first ? (
          <article className="academy-card mt-6">
            <h3 className="text-2xl font-semibold">{first.title}</h3>
            <div className="academy-video mt-4">
              {trailer ? (
                <video className="h-full w-full" controls preload="none" poster={cover} crossOrigin="anonymous" src={trailer.videoUrl} />
              ) : null}
            </div>
            <div className="mt-6">
              <Blocks blocks={first.blocks} copyLabel="نسخ التعليمات" copiedLabel="تم النسخ" />
            </div>
          </article>
        ) : null}
      </section>
      <InstructorCard locale="ar" />
      <Testimonials items={[]} />

      <section className="academy-card mt-12">
        <ArPolicyMark size="hero" />
        <p className="mt-3 leading-8">{AR_AGENTS.cancelPolicy}</p>
      </section>

      <section className="mt-12">
        <h2 className="text-3xl font-semibold">{AR_AGENTS.questionsTitle}</h2>
        <div className="mt-4 space-y-3">
          {AR_AGENTS.faq.map(([q, a]) => (
            <details key={q} className="academy-card">
              <summary className="cursor-pointer font-semibold">{q}</summary>
              <p className="mt-3 leading-7 text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="academy-card mt-12">
        <h2 className="text-2xl font-semibold">{AR_AGENTS.projectTitle}</h2>
        <p className="mt-3 leading-8">{course.finalProject.brief}</p>
      </section>
      <StickyBuy href={buy} priceIls={AR_AI_AGENTS_PRICE_AED} plan={AR_AGENTS.accessLine} locale="ar" priceLabel={arPriceLabel(AR_AI_AGENTS_PRICE_AED)} policy={AR_AGENTS.cancelPolicy} />
    </main>
  );
}
