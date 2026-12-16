import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arAiAgentsCourse } from "./ar/ai-agents/course";
import type { LessonContent } from "../types";

function promptPack(lesson: LessonContent): string {
  const prompts = lesson.blocks.filter((block) => block.type === "prompt");
  const lines = [`# ${lesson.title}`, "", "حزمة تعليمات للنسخ.", ""];
  for (const prompt of prompts) {
    if (prompt.type !== "prompt") continue;
    lines.push(`## ${prompt.title}`, "", prompt.body, "");
  }
  lines.push("## كيف تفحصون", "", ...lesson.checklist.map((item) => `- ${item}`), "");
  return lines.join("\n");
}

function checklist(lesson: LessonContent): string {
  return [`# قائمة تحقق: ${lesson.title}`, "", lesson.summary, "", ...lesson.checklist.map((item) => `- [ ] ${item}`), ""].join("\n");
}

function template(lesson: LessonContent): string {
  return [`# ${lesson.templateTitle}`, "", lesson.templateBody.trim(), "", `تمرين: ${lesson.exercise.title}`, lesson.exercise.deliverable, ""].join("\n");
}

const course = arAiAgentsCourse;
const root = join(process.cwd(), "content", "academy", "downloads", "ai-agents-ar");
const pub = join(process.cwd(), "public", "academy", "downloads", "ai-agents-ar");
mkdirSync(root, { recursive: true });
let files = 0;
for (const courseModule of course.modules) {
  for (const lesson of courseModule.lessons) {
    const pack = [
      [`${lesson.slug}-prompts.md`, promptPack(lesson)],
      [`${lesson.slug}-checklist.md`, checklist(lesson)],
      [`${lesson.slug}-template.md`, template(lesson)],
    ] as const;
    for (const [name, body] of pack) {
      writeFileSync(join(root, name), body, "utf8");
      files += 1;
      if (lesson.preview) {
        mkdirSync(pub, { recursive: true });
        writeFileSync(join(pub, name), body, "utf8");
      }
    }
  }
}
console.log(`wrote ${files} arabic lesson files`);
