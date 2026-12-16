import type { AcademyCourse } from "../../../types";
import { lessonMedia } from "../../../video";

/** Same mp4 as the Hebrew course. No Hebrew VTT is in the repo, so captions stay empty. */
export function arCourseWithVideo(course: AcademyCourse): AcademyCourse {
  return {
    ...course,
    modules: course.modules.map((module) => ({
      ...module,
      lessons: module.lessons.map((lesson) => ({
        ...lesson,
        videoUrl: lesson.videoUrl || lessonMedia("ai-agents", lesson.slug)?.videoUrl || "",
        captionsUrl: "",
      })),
    })),
  };
}
