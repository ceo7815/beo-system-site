import type { Metadata } from "next";
import { CourseLearnScreen } from "@/components/academy/lesson-screen";
import { courses } from "@/lib/academy/content";

export const dynamicParams = false;
export const metadata: Metadata = { title: "הקורס שלי", robots: { index: false, follow: false } };

export function generateStaticParams() {
  return courses.map((course) => ({ course: course.slug }));
}

export default async function LearnCoursePage({ params }: { params: Promise<{ course: string }> }) {
  const { course } = await params;
  return <CourseLearnScreen courseSlug={course} />;
}
