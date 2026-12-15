import type { AcademyCourse, Block, LessonContent, ModuleContent } from "./types";

export function findLesson(course: AcademyCourse, lessonSlug: string): { module: ModuleContent; lesson: LessonContent } | null {
  for (const courseModule of course.modules) {
    const lesson = courseModule.lessons.find((item) => item.slug === lessonSlug);
    if (lesson) return { module: courseModule, lesson };
  }
  return null;
}

export function canReadLesson(lesson: LessonContent, entitled: boolean): boolean {
  return lesson.preview || entitled;
}

export type PublicLesson = {
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  preview: boolean;
  locked: boolean;
  videoUrl: string;
  captionsUrl: string;
  videoStatus: "ready" | "pending";
  blocks: Block[];
  exercise: LessonContent["exercise"] | null;
  downloads: { title: string; file: string }[];
};

export function presentLesson(lesson: LessonContent, courseSlug: string, allowed: boolean): PublicLesson {
  const open = canReadLesson(lesson, allowed);
  const videoReady = open && lesson.videoUrl.trim().length > 0;
  return {
    slug: lesson.slug,
    title: lesson.title,
    summary: lesson.summary,
    minutes: lesson.minutes,
    preview: lesson.preview,
    locked: !open,
    videoUrl: videoReady ? lesson.videoUrl : "",
    captionsUrl: videoReady ? lesson.captionsUrl : "",
    videoStatus: videoReady ? "ready" : "pending",
    blocks: open ? lesson.blocks : [],
    exercise: open ? lesson.exercise : null,
    downloads: open
      ? [
          { title: "חבילת הנחיות", file: `${courseSlug}/${lesson.slug}-prompts.md` },
          { title: "צ'קליסט", file: `${courseSlug}/${lesson.slug}-checklist.md` },
          { title: lesson.templateTitle, file: `${courseSlug}/${lesson.slug}-template.md` },
        ]
      : [],
  };
}

export function lessonOrder(course: AcademyCourse): { moduleSlug: string; lessonSlug: string }[] {
  return course.modules.flatMap((module) => module.lessons.map((lesson) => ({ moduleSlug: module.slug, lessonSlug: lesson.slug })));
}

export function progressSummary(course: AcademyCourse, rows: { lessonSlug: string; completed: boolean; updatedAt: string }[]) {
  const order = lessonOrder(course);
  const bySlug = new Map(rows.map((row) => [row.lessonSlug, row]));
  const completed = order.filter((item) => bySlug.get(item.lessonSlug)?.completed).length;
  const sorted = [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const resume = sorted[0]?.lessonSlug || order.find((item) => !bySlug.get(item.lessonSlug)?.completed)?.lessonSlug || order[0]?.lessonSlug || "";
  return {
    completed,
    total: order.length,
    percent: order.length === 0 ? 0 : Math.round((completed / order.length) * 100),
    resumeSlug: resume,
  };
}
