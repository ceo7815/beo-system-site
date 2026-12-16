import type { Metadata } from "next";
import { ArCourseHome } from "@/components/academy/ar/learn";
import { arAiAgentsCourse } from "@/lib/academy/content/ar/ai-agents/course";
import { arCourseWithVideo } from "@/lib/academy/content/ar/ai-agents/with-video";

export const metadata: Metadata = { title: "منطقة التعلم", robots: { index: false, follow: false } };

export default function ArabicLearnHomePage() {
  return <ArCourseHome course={arCourseWithVideo(arAiAgentsCourse)} />;
}
