import { courses } from "./content";

export const DEFAULT_VIDEO_BASE = "https://pub-10424f85937e411287a26bff5d2366e5.r2.dev";

export function academyVideoBase(): string {
  const raw = (process.env.ACADEMY_VIDEO_BASE_URL || DEFAULT_VIDEO_BASE).trim();
  return raw.replace(/\/+$/, "");
}

export function courseVideoNumber(slug: string): number | null {
  const index = courses.findIndex((course) => course.slug === slug);
  return index < 0 ? null : index + 1;
}

/** Public R2 paths. Callers must still withhold the URL until the lesson is readable. */
export function lessonMedia(courseSlug: string, lessonSlug: string): { videoUrl: string; captionsUrl: string } | null {
  const number = courseVideoNumber(courseSlug);
  if (!number || !/^[\w-]+$/.test(lessonSlug)) return null;
  const base = academyVideoBase();
  return {
    videoUrl: `${base}/course-${number}/${lessonSlug}.mp4`,
    captionsUrl: `${base}/course-${number}/${lessonSlug}.vtt`,
  };
}
