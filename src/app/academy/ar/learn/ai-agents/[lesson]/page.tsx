import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { arAgentsCourse, arLesson } from "@/lib/academy/content/ar/ai-agents/load";
import { AR_AGENTS } from "@/lib/academy/ar/copy";
import { coverUrlFor } from "@/lib/academy/cover";

export const dynamicParams = false;

export function generateStaticParams() {
  return arAgentsCourse().modules.flatMap((module) => module.lessons.map((lesson) => ({ lesson: lesson.slug })));
}

export const metadata: Metadata = { title: AR_AGENTS.comingSoon, robots: { index: false, follow: false } };

export default async function ArabicLessonPage({ params }: { params: Promise<{ lesson: string }> }) {
  const { lesson: slug } = await params;
  const lesson = arLesson(slug);
  if (!lesson) notFound();
  return (
    <main className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-semibold">{lesson.title}</h1>
      <p className="mt-3 leading-7">{lesson.summary || AR_AGENTS.comingSoonBody}</p>
      {lesson.videoUrl ? (
        <div className="academy-video mt-6">
          <video className="h-full w-full" controls preload="none" poster={coverUrlFor("ai-agents")} crossOrigin="anonymous" src={lesson.videoUrl}>
            {lesson.captionsUrl ? <track kind="subtitles" srcLang="ar" label="العربية" src={lesson.captionsUrl} default /> : null}
          </video>
        </div>
      ) : null}
    </main>
  );
}
