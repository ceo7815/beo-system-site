"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Blocks } from "@/components/academy/parts";
import type { AcademyCourse, LessonContent, ModuleContent, QuizQuestion } from "@/lib/academy/types";

const COPY = {
  open: "مفتوح",
  locked: "يفتح هذا الدرس بعد شراء الدورة.",
  buy: "للشراء",
  minutes: "دقيقة",
  done: "تم تحديد الدرس كمكتمل",
  mark: "تحديد الدرس كمكتمل",
  notes: "ملاحظاتكم",
  notesHint: "ملاحظات للدرس. تُحفظ في حسابكم فقط.",
  saveNotes: "حفظ الملاحظات",
  notesSaved: "حُفظت الملاحظات",
  downloads: "ملفات للتنزيل",
  prompts: "حزمة التعليمات",
  checklist: "قائمة التحقق",
  quiz: "الاختبار",
  best: "أعلى درجة حتى الآن",
  check: "تصحيح الاختبار",
  checking: "جارٍ التصحيح",
  score: "الدرجة",
  prev: "الدرس السابق",
  next: "الدرس التالي",
  outline: "محتوى الدورة",
  exercise: "التمرين",
  submitExercise: "حفظ التمرين",
  exerciseSaved: "حُفظ التمرين",
  what: "ماذا تسلّمون",
  copy: "نسخ التعليمات",
  copied: "تم النسخ",
  project: "مشروع الختام",
  sent: "ماذا قدّمتم",
  link: "رابط الناتج",
  sendProject: "إرسال المشروع",
  projectSaved: "حُفظ المشروع",
  certificate: "إلى شهادة الإتمام",
  certificateWait: "تُفتح الشهادة بعد تحديد كل الدروس كمكتملة وإرسال المشروع.",
  continue: "إلى الدرس",
  account: "دوراتي",
  error: "تعذر الحفظ.",
};

type Flat = { module: ModuleContent; lesson: LessonContent; index: number };

function flatten(course: AcademyCourse): Flat[] {
  const rows: Flat[] = [];
  for (const module of course.modules) {
    for (const lesson of module.lessons) rows.push({ module, lesson, index: rows.length });
  }
  return rows;
}

export function ArCourseHome({ course }: { course: AcademyCourse }) {
  const lessons = flatten(course);
  return (
    <main>
      <p className="academy-kicker">{COPY.account}</p>
      <h1 className="mt-3 text-4xl font-semibold">{course.title}</h1>
      <p className="mt-3 max-w-2xl leading-8">{course.subtitle}</p>
      <ul className="mt-6 space-y-2">
        {lessons.map((row) => (
          <li key={row.lesson.slug} className="academy-card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted">{row.module.title}</p>
              <p className="font-semibold">{row.lesson.title}</p>
              <p className="text-sm text-muted">{row.lesson.minutes} {COPY.minutes}</p>
            </div>
            <Link className="academy-btn secondary" href={`/academy/ar/learn/ai-agents/${row.lesson.slug}`}>{COPY.continue}</Link>
          </li>
        ))}
      </ul>
      <ProjectBox course={course} />
    </main>
  );
}

function ProjectBox({ course }: { course: AcademyCourse }) {
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [certificateId, setCertificateId] = useState("");
  return (
    <section className="academy-card mt-8">
      <h2 className="text-2xl font-semibold">{course.finalProject.title}</h2>
      <p className="mt-3 leading-7">{course.finalProject.brief}</p>
      <ol className="mt-4 space-y-2">
        {course.finalProject.steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <label className="mt-4 block">
        <span className="text-sm text-muted">{COPY.sent}</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} className="mt-1 min-h-28 w-full rounded-2xl border border-line bg-transparent px-4 py-3" />
      </label>
      <label className="mt-3 block">
        <span className="text-sm text-muted">{COPY.link}</span>
        <input value={link} onChange={(event) => setLink(event.target.value)} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-4 py-3" dir="ltr" />
      </label>
      <button
        className="academy-btn mt-4"
        type="button"
        onClick={async () => {
          const response = await fetch(`/academy/api/learn/${course.slug}/project`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ text, link, locale: "ar" }),
          });
          if (!response.ok) {
            setMessage(COPY.error);
            return;
          }
          const data = (await response.json()) as { certificate?: { verificationId?: string } | null };
          setMessage(COPY.projectSaved);
          if (data.certificate?.verificationId) setCertificateId(data.certificate.verificationId);
        }}
      >
        {COPY.sendProject}
      </button>
      {message ? <p className="mt-2">{message}</p> : null}
      {certificateId ? (
        <p className="mt-3"><Link href={`/academy/ar/certificate/${certificateId}`}>{COPY.certificate}</Link></p>
      ) : (
        <p className="mt-3 text-sm text-muted">{COPY.certificateWait}</p>
      )}
    </section>
  );
}

export function ArLesson({ course, lessonSlug }: { course: AcademyCourse; lessonSlug: string }) {
  const rows = flatten(course);
  const current = rows.find((row) => row.lesson.slug === lessonSlug);
  const [entitled, setEntitled] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [note, setNote] = useState("");
  const [personal, setPersonal] = useState("");
  const [saved, setSaved] = useState("");
  const [answers, setAnswers] = useState<number[]>([]);
  const [grade, setGrade] = useState<{ score: number; total: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/academy/api/learn/${course.slug}/${lessonSlug}`)
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data: { lesson?: { locked?: boolean }; completed?: boolean; exercise?: { text?: string } | null; note?: { text?: string } | null } | null) => {
        if (cancelled || !data) return;
        setEntitled(data.lesson?.locked === false);
        setCompleted(Boolean(data.completed));
        setNote(data.exercise?.text || "");
        setPersonal(data.note?.text || "");
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [course.slug, lessonSlug]);

  if (!current) return <main><h1 className="text-3xl font-semibold">{COPY.error}</h1></main>;
  const { lesson, module } = current;
  const open = lesson.preview || entitled;
  const prev = rows[current.index - 1];
  const next = rows[current.index + 1];
  const videoUrl = lesson.videoUrl;

  return (
    <main>
      <p className="text-sm text-muted">
        <Link href={`/academy/ar/learn/${course.slug}`}>{course.title}</Link>
        {" · "}
        {module.title}
      </p>
      <h1 className="mt-2 text-3xl font-semibold md:text-4xl">{lesson.title}</h1>
      <p className="mt-3 leading-8">{lesson.summary}</p>
      <p className="mt-2 text-sm text-muted">{lesson.minutes} {COPY.minutes}</p>
      {open ? (
        <>
          {videoUrl ? (
            <div className="academy-video mt-6">
              <video className="h-full w-full" controls preload="metadata" src={videoUrl} crossOrigin="anonymous" />
            </div>
          ) : null}
          <button
            className="academy-btn secondary mt-4"
            type="button"
            onClick={async () => {
              const nextCompleted = !completed;
              setCompleted(nextCompleted);
              const response = await fetch(`/academy/api/learn/${course.slug}/${lesson.slug}/progress`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ completed: nextCompleted }),
              });
              if (!response.ok) setCompleted(!nextCompleted);
            }}
          >
            {completed ? COPY.done : COPY.mark}
          </button>
          <section className="academy-card mt-4">
            <h2 className="text-xl font-semibold">{COPY.notes}</h2>
            <textarea value={personal} onChange={(event) => setPersonal(event.target.value)} placeholder={COPY.notesHint} className="mt-3 min-h-28 w-full rounded-2xl border border-line bg-transparent px-4 py-3" />
            <button
              className="academy-btn secondary mt-3"
              type="button"
              onClick={async () => {
                const response = await fetch(`/academy/api/learn/${course.slug}/${lesson.slug}/note`, {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ text: personal }),
                });
                setSaved(response.ok ? COPY.notesSaved : COPY.error);
              }}
            >
              {COPY.saveNotes}
            </button>
            {saved ? <p className="mt-2 text-sm">{saved}</p> : null}
          </section>
          <div className="mt-8">
            <Blocks blocks={lesson.blocks} copyLabel={COPY.copy} copiedLabel={COPY.copied} />
          </div>
          <section className="academy-card mt-8">
            <h2 className="text-2xl font-semibold">{lesson.exercise.title}</h2>
            <p className="mt-3 leading-7">{lesson.exercise.brief}</p>
            <p className="mt-2 text-muted">{COPY.what}: {lesson.exercise.deliverable}</p>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} className="mt-4 min-h-32 w-full rounded-2xl border border-line bg-transparent px-4 py-3" />
            <button
              className="academy-btn mt-3"
              type="button"
              onClick={async () => {
                const response = await fetch(`/academy/api/learn/${course.slug}/${lesson.slug}/exercise`, {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ text: note }),
                });
                setSaved(response.ok ? COPY.exerciseSaved : COPY.error);
              }}
            >
              {COPY.submitExercise}
            </button>
          </section>
          <section className="mt-8">
            <h2 className="text-2xl font-semibold">{COPY.downloads}</h2>
            <ul className="mt-3 space-y-2">
              <li><a href={`/academy/api/downloads/ai-agents-ar/${lesson.slug}-prompts.md`}>{COPY.prompts}</a></li>
              <li><a href={`/academy/api/downloads/ai-agents-ar/${lesson.slug}-checklist.md`}>{COPY.checklist}</a></li>
              <li><a href={`/academy/api/downloads/ai-agents-ar/${lesson.slug}-template.md`}>{lesson.templateTitle}</a></li>
            </ul>
          </section>
          <QuizBox courseSlug={course.slug} module={module} answers={answers} setAnswers={setAnswers} grade={grade} setGrade={setGrade} />
        </>
      ) : (
        <div className="academy-card mt-6">
          <p className="leading-7">{COPY.locked}</p>
          <Link className="academy-btn mt-4" href="/academy/ar/checkout?course=ai-agents">{COPY.buy}</Link>
        </div>
      )}
      <nav className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-between">
        {prev ? <Link className="academy-btn secondary" href={`/academy/ar/learn/ai-agents/${prev.lesson.slug}`}>{COPY.prev}</Link> : <span />}
        {next ? <Link className="academy-btn" href={`/academy/ar/learn/ai-agents/${next.lesson.slug}`}>{COPY.next}</Link> : null}
      </nav>
    </main>
  );
}

function QuizBox({
  courseSlug,
  module,
  answers,
  setAnswers,
  grade,
  setGrade,
}: {
  courseSlug: string;
  module: ModuleContent;
  answers: number[];
  setAnswers: (value: number[]) => void;
  grade: { score: number; total: number } | null;
  setGrade: (value: { score: number; total: number } | null) => void;
}) {
  const questions = module.quiz.questions;
  const [pending, setPending] = useState(false);
  const [local, setLocal] = useState<{ correct: boolean; explanation: string }[] | null>(null);

  async function submit() {
    setPending(true);
    const details = questions.map((question, index) => ({
      correct: answers[index] === question.correctIndex,
      explanation: question.explanation,
    }));
    setLocal(details);
    setGrade({ score: details.filter((row) => row.correct).length, total: questions.length });
    await fetch(`/academy/api/learn/${courseSlug}/quiz/${module.slug}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answers }),
    }).catch(() => undefined);
    setPending(false);
  }

  return (
    <section className="academy-card mt-8">
      <h2 className="text-2xl font-semibold">{module.quiz.title || COPY.quiz}</h2>
      <div className="mt-4 space-y-5">
        {questions.map((question, index) => (
          <Question key={question.id} question={question} index={index} answers={answers} setAnswers={setAnswers} detail={local?.[index]} />
        ))}
      </div>
      <button className="academy-btn mt-4" type="button" disabled={pending} onClick={submit}>
        {pending ? COPY.checking : COPY.check}
      </button>
      {grade ? <p className="mt-3 text-lg">{COPY.score}: {grade.score}/{grade.total}</p> : null}
    </section>
  );
}

function Question({
  question,
  index,
  answers,
  setAnswers,
  detail,
}: {
  question: QuizQuestion;
  index: number;
  answers: number[];
  setAnswers: (value: number[]) => void;
  detail?: { explanation: string };
}) {
  return (
    <fieldset>
      <legend className="font-semibold">{question.prompt}</legend>
      <div className="mt-2 space-y-2">
        {question.choices.map((choice, choiceIndex) => (
          <label key={choice} className="flex gap-2">
            <input
              type="radio"
              name={question.id}
              checked={answers[index] === choiceIndex}
              onChange={() => {
                const next = [...answers];
                next[index] = choiceIndex;
                setAnswers(next);
              }}
            />
            <span>{choice}</span>
          </label>
        ))}
      </div>
      {detail ? <p className="mt-2 text-sm text-muted">{detail.explanation}</p> : null}
    </fieldset>
  );
}
