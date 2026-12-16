import { coverUrlFor } from "../cover";
import type { AcademyCourse, PublicUser } from "../types";
import { course as chatgpt } from "./courses/chatgpt-from-zero";
import { course as business } from "./courses/ai-for-business";
import { course as agents } from "./courses/ai-agents";
import { course as images } from "./courses/ai-images";
import { course as video } from "./courses/ai-video";
import { course as vibe } from "./courses/vibe-coding";

export const courses: AcademyCourse[] = [chatgpt, business, agents, images, video, vibe];

export function getCourse(slug: string): AcademyCourse | null {
  return courses.find((course) => course.slug === slug) ?? null;
}

export type PublicModule = {
  slug: string;
  title: string;
  summary: string;
  lessons: {
    slug: string;
    title: string;
    summary: string;
    minutes: number;
    preview: boolean;
  }[];
};

export type PublicCourse = {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  outcomes: string[];
  audience: string[];
  priceIls: number;
  compareAtIls: number | null;
  level: string;
  modules: PublicModule[];
  finalProject: AcademyCourse["finalProject"];
  lessonCount: number;
  moduleCount: number;
  coverUrl: string;
};

export function toPublicCourse(course: AcademyCourse, price?: { priceIls: number; compareAtIls: number | null }): PublicCourse {
  return {
    slug: course.slug,
    title: course.title,
    subtitle: course.subtitle,
    description: course.description,
    outcomes: course.outcomes,
    audience: course.audience,
    priceIls: price?.priceIls ?? course.priceIls,
    compareAtIls: price ? price.compareAtIls : course.compareAtIls,
    level: course.level,
    modules: course.modules.map((module) => ({
      slug: module.slug,
      title: module.title,
      summary: module.summary,
      lessons: module.lessons.map((lesson) => ({
        slug: lesson.slug,
        title: lesson.title,
        summary: lesson.summary,
        minutes: lesson.minutes,
        preview: lesson.preview,
      })),
    })),
    finalProject: course.finalProject,
    lessonCount: course.modules.reduce((sum, module) => sum + module.lessons.length, 0),
    moduleCount: course.modules.length,
    coverUrl: coverUrlFor(course.slug, course.coverUrl || ""),
  };
}

export function publicUserCourses(user: PublicUser | null) {
  return { user };
}
