import type { Metadata } from "next";
import { LessonScreen } from "@/components/academy/lesson-screen";
import { courses } from "@/lib/academy/content";

export const dynamicParams = false;
export const metadata: Metadata = { title: "שיעור", robots: { index: false, follow: false } };

export function generateStaticParams() {
  return courses.flatMap((course) =>
    course.modules.flatMap((module) => module.lessons.map((lesson) => ({ course: course.slug, lesson: lesson.slug }))),
  );
}

export default async function LearnLessonPage({ params }: { params: Promise<{ course: string; lesson: string }> }) {
  const { course, lesson } = await params;
  return <LessonScreen key={`${course}-${lesson}`} courseSlug={course} lessonSlug={lesson} />;
}
