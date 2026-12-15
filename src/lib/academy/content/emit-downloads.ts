import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { courses } from "./index";
import type { LessonContent } from "../types";

function promptPack(lesson: LessonContent): string {
  const prompts = lesson.blocks.filter((block) => block.type === "prompt");
  const lines = [`# ${lesson.title}`, "", "חבילת הנחיות להעתקה.", ""];
  for (const prompt of prompts) {
    if (prompt.type !== "prompt") continue;
    lines.push(`## ${prompt.title}`, "", prompt.body, "");
  }
  lines.push("## איך בודקים", "", ...lesson.checklist.map((item) => `- ${item}`), "");
  return lines.join("\n");
}

function checklist(lesson: LessonContent): string {
  return [`# צ'קליסט: ${lesson.title}`, "", lesson.summary, "", ...lesson.checklist.map((item) => `- [ ] ${item}`), ""].join("\n");
}

function template(lesson: LessonContent): string {
  return [`# ${lesson.templateTitle}`, "", lesson.templateBody.trim(), "", `תרגיל: ${lesson.exercise.title}`, lesson.exercise.deliverable, ""].join("\n");
}

const root = join(process.cwd(), "content", "academy", "downloads");
const pub = join(process.cwd(), "public", "academy", "downloads");
let files = 0;

for (const course of courses) {
  for (const courseModule of course.modules) {
    for (const lesson of courseModule.lessons) {
      const dir = join(root, course.slug);
      mkdirSync(dir, { recursive: true });
      const pack = [
        [`${lesson.slug}-prompts.md`, promptPack(lesson)],
        [`${lesson.slug}-checklist.md`, checklist(lesson)],
        [`${lesson.slug}-template.md`, template(lesson)],
      ] as const;
      for (const [name, body] of pack) {
        writeFileSync(join(dir, name), body, "utf8");
        files += 1;
        if (lesson.preview) {
          const previewDir = join(pub, course.slug);
          mkdirSync(previewDir, { recursive: true });
          writeFileSync(join(previewDir, name), body, "utf8");
        }
      }
    }
  }
}

console.log(`wrote ${files} lesson files`);
