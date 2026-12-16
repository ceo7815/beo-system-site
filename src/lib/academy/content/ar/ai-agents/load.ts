import courseJson from "./course.json";
import { lessonMedia } from "../../../video";

export type ArLessonFile = {
  slug: string;
  title: string;
  summary: string;
  blocks: { type: string; text?: string }[];
  /** Arabic WebVTT URL. Leave empty until the file exists. */
  captionsUrl: string;
};

export type ArModuleFile = {
  slug: string;
  title: string;
  summary: string;
  lessons: ArLessonFile[];
};

export type ArCourseFile = {
  slug: string;
  note: string;
  modules: ArModuleFile[];
};

const course = courseJson as ArCourseFile;

export function arAgentsCourse(): ArCourseFile {
  return course;
}

export function arLesson(slug: string): (ArLessonFile & { videoUrl: string }) | null {
  for (const module of course.modules) {
    const lesson = module.lessons.find((item) => item.slug === slug);
    if (!lesson) continue;
    return {
      ...lesson,
      title: lesson.title.trim() || "قريباً",
      summary: lesson.summary.trim(),
      videoUrl: lessonMedia("ai-agents", lesson.slug)?.videoUrl || "",
    };
  }
  return null;
}
