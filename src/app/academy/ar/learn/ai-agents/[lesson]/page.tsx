import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArLesson } from "@/components/academy/ar/learn";
import { arAiAgentsCourse } from "@/lib/academy/content/ar/ai-agents/course";
import { arCourseWithVideo } from "@/lib/academy/content/ar/ai-agents/with-video";

export const dynamicParams = false;

export function generateStaticParams() {
  return arAiAgentsCourse.modules.flatMap((module) => module.lessons.map((lesson) => ({ lesson: lesson.slug })));
}

export function generateMetadata({ params }: { params: Promise<{ lesson: string }> }): Promise<Metadata> {
  return params.then(({ lesson }) => {
    const found = arAiAgentsCourse.modules.flatMap((module) => module.lessons).find((item) => item.slug === lesson);
    return { title: found?.title || "درس", robots: { index: false, follow: false } };
  });
}

export default async function ArabicLessonPage({ params }: { params: Promise<{ lesson: string }> }) {
  const { lesson } = await params;
  const course = arCourseWithVideo(arAiAgentsCourse);
  const found = course.modules.some((module) => module.lessons.some((item) => item.slug === lesson));
  if (!found) notFound();
  return <ArLesson course={course} lessonSlug={lesson} />;
}
