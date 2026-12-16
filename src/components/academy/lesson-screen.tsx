"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/components/academy/client";
import { Blocks, Skeleton } from "@/components/academy/parts";
import type { Block } from "@/lib/academy/types";

function ChapterList({ courseSlug, chapters }: { courseSlug: string; chapters: Chapter[] }) {
  return (
    <div className="space-y-4">
      {chapters.map((chapter) => (
        <div key={chapter.slug}>
          <p className="text-sm text-brand-hot">{chapter.title}</p>
          <ul className="mt-2 space-y-1">
            {chapter.lessons.map((lesson) => (
              <li key={lesson.slug}>
                <Link className={lesson.current ? "font-semibold" : "text-muted"} href={`/academy/learn/${courseSlug}/${lesson.slug}`}>
                  {lesson.completed ? "✓ " : ""}
                  {lesson.title}
                  {lesson.locked ? " · נעול" : ""}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

type Chapter = {
  slug: string;
  title: string;
  lessons: { slug: string; title: string; locked: boolean; completed: boolean; current: boolean }[];
};

type LessonPayload = {
  course: { slug: string; title: string };
  module: { slug: string; title: string };
  lesson: {
    slug: string;
    title: string;
    summary: string;
    minutes: number;
    locked: boolean;
    videoUrl: string;
    captionsUrl: string;
    videoStatus: "ready" | "pending";
    blocks: Block[];
    exercise: { title: string; brief: string; deliverable: string } | null;
    downloads: { title: string; file: string }[];
  };
  completed: boolean;
  exercise: { text: string } | null;
  note: { text: string } | null;
  prevSlug: string | null;
  nextSlug: string | null;
  chapters: Chapter[];
  summary: { percent: number; completed: number; total: number };
  quiz: {
    moduleSlug: string;
    title: string;
    questions: { id: string; prompt: string; choices: string[] }[];
    bestScore: number | null;
    total: number;
  } | null;
};

export function LessonScreen({ courseSlug, lessonSlug }: { courseSlug: string; lessonSlug: string }) {
  const [data, setData] = useState<LessonPayload | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [personalNote, setPersonalNote] = useState("");
  const [noteSaved, setNoteSaved] = useState("");
  const [saved, setSaved] = useState("");
  const [answers, setAnswers] = useState<number[]>([]);
  const [grade, setGrade] = useState<{ score: number; total: number; details: { explanation: string; correct: boolean }[] } | null>(null);
  const [quizPending, setQuizPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<LessonPayload>(`/academy/api/learn/${courseSlug}/${lessonSlug}`)
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setNote(payload.exercise?.text || "");
        setPersonalNote(payload.note?.text || "");
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "השיעור לא נטען");
      });
    return () => {
      cancelled = true;
    };
  }, [courseSlug, lessonSlug]);

  async function mark(completed: boolean) {
    if (!data) return;
    const previous = data.completed;
    setData({ ...data, completed });
    try {
      const result = await api<{ summary: LessonPayload["summary"] }>(
        `/academy/api/learn/${courseSlug}/${lessonSlug}/progress`,
        { completed },
      );
      setData((current) => (current ? { ...current, completed, summary: result.summary } : current));
    } catch (caught) {
      setData((current) => (current ? { ...current, completed: previous } : current));
      setError(caught instanceof Error ? caught.message : "השמירה נכשלה");
    }
  }

  async function saveExercise() {
    setSaved("");
    try {
      await api(`/academy/api/learn/${courseSlug}/${lessonSlug}/exercise`, { text: note });
      setSaved("התרגיל נשמר");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "התרגיל לא נשמר");
    }
  }

  async function submitQuiz() {
    if (!data?.quiz) return;
    setQuizPending(true);
    try {
      const result = await api<{ score: number; total: number; details: { explanation: string; correct: boolean }[] }>(
        `/academy/api/learn/${courseSlug}/quiz/${data.quiz.moduleSlug}`,
        { answers },
      );
      setGrade(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "הבוחן לא נבדק");
    } finally {
      setQuizPending(false);
    }
  }

  if (error && !data) {
    return (
      <main>
        <h1 className="text-3xl font-semibold">השיעור לא זמין</h1>
        <p className="mt-3 text-muted">{error}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <Skeleton className="h-64" />
        <Skeleton className="h-96" />
      </main>
    );
  }

  const chapters = <ChapterList courseSlug={courseSlug} chapters={data.chapters} />;
  const progressLabel = `${data.summary.completed}/${data.summary.total} · ${data.summary.percent}%`;

  return (
    <main className="grid gap-6 lg:grid-cols-[17rem_1fr]">
      <aside className="academy-card hidden h-fit lg:sticky lg:top-6 lg:block">
        <p className="text-sm text-muted">{progressLabel}</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-brand-hot" style={{ width: `${data.summary.percent}%` }} />
        </div>
        <div className="mt-4">{chapters}</div>
      </aside>
      <article>
        <p className="text-sm text-muted">
          <Link href={`/academy/learn/${courseSlug}`}>{data.course.title}</Link> · {data.module.title}
        </p>
        <h1 className="mt-2 text-3xl font-semibold md:text-4xl">{data.lesson.title}</h1>
        <p className="mt-3 text-muted">{data.lesson.summary}</p>
        {data.lesson.locked ? (
          <div className="academy-card mt-6">
            <p className="leading-7">השיעור נפתח אחרי רכישת הקורס. שני השיעורים הראשונים פתוחים בעמוד המכירה.</p>
            <Link className="academy-btn mt-4" href={`/academy/checkout?course=${courseSlug}`}>
              לרכישת הקורס
            </Link>
          </div>
        ) : (
          <>
            <div className="academy-video mt-6">
              {data.lesson.videoStatus === "ready" ? (
                <video className="h-full w-full" controls preload="metadata" crossOrigin="anonymous" src={data.lesson.videoUrl}>
                  {data.lesson.captionsUrl ? (
                    <track kind="subtitles" srcLang="he" label="עברית" src={data.lesson.captionsUrl} default />
                  ) : null}
                </video>
              ) : (
                <p className="max-w-md leading-7">הסרטון לשיעור הזה עדיין לא זמין. אפשר ללמוד מהטקסט, מההנחיות ומהתרגיל. כשהסרטון יופק הוא יופיע כאן.</p>
              )}
            </div>
            <button className="academy-btn secondary mt-4" type="button" onClick={() => mark(!data.completed)}>
              {data.completed ? "סומן כהושלם" : "סמנו שהשיעור הושלם"}
            </button>
            <section className="academy-card mt-4">
              <h2 className="text-xl font-semibold">ההערות שלכם</h2>
              <textarea
                value={personalNote}
                onChange={(event) => setPersonalNote(event.target.value)}
                className="mt-3 min-h-28 w-full rounded-2xl border border-line bg-transparent px-4 py-3"
                placeholder="הערות לשיעור. נשמרות רק בחשבון שלכם."
              />
              <button
                className="academy-btn secondary mt-3"
                type="button"
                onClick={async () => {
                  await api(`/academy/api/learn/${courseSlug}/${lessonSlug}/note`, { text: personalNote });
                  setNoteSaved("ההערות נשמרו");
                }}
              >
                שמירת הערות
              </button>
              {noteSaved ? <p className="mt-2 text-sm text-brand-hot">{noteSaved}</p> : null}
            </section>
            <details className="academy-chapters academy-card mt-4 lg:hidden">
              <summary>תוכן הקורס · {progressLabel}</summary>
              <div className="mt-4">{chapters}</div>
            </details>
            <div className="mt-8">
              <Blocks blocks={data.lesson.blocks} />
            </div>
            {data.lesson.exercise ? (
              <section className="academy-card mt-8">
                <h2 className="text-2xl font-semibold">{data.lesson.exercise.title}</h2>
                <p className="mt-3 leading-7">{data.lesson.exercise.brief}</p>
                <p className="mt-2 text-muted">מה מגישים: {data.lesson.exercise.deliverable}</p>
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className="mt-4 min-h-32 w-full rounded-2xl border border-line bg-transparent px-4 py-3"
                  placeholder="ההערות שלכם לתרגיל"
                />
                <button className="academy-btn mt-3" type="button" onClick={saveExercise}>
                  שמירת התרגיל
                </button>
                {saved ? <p className="mt-2 text-sm text-brand-hot">{saved}</p> : null}
              </section>
            ) : null}
            {data.lesson.downloads.length > 0 ? (
              <section className="mt-8">
                <h2 className="text-2xl font-semibold">קבצים להורדה</h2>
                <ul className="mt-3 space-y-2">
                  {data.lesson.downloads.map((file) => (
                    <li key={file.file}>
                      <a className="text-brand-hot" href={`/academy/api/downloads/${file.file}`}>
                        {file.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {data.quiz ? (
              <section className="academy-card mt-8">
                <h2 className="text-2xl font-semibold">{data.quiz.title}</h2>
                {data.quiz.bestScore !== null ? (
                  <p className="mt-2 text-sm text-muted">
                    הציון הכי גבוה עד עכשיו: {data.quiz.bestScore}/{data.quiz.total}
                  </p>
                ) : null}
                <div className="mt-4 space-y-5">
                  {data.quiz.questions.map((question, index) => (
                    <fieldset key={question.id}>
                      <legend className="font-semibold">{question.prompt}</legend>
                      <div className="mt-2 space-y-2">
                        {question.choices.map((choice, choiceIndex) => (
                          <label key={choice} className="flex gap-2">
                            <input
                              type="radio"
                              name={question.id}
                              checked={answers[index] === choiceIndex}
                              onChange={() =>
                                setAnswers((current) => {
                                  const next = [...current];
                                  next[index] = choiceIndex;
                                  return next;
                                })
                              }
                            />
                            <span>{choice}</span>
                          </label>
                        ))}
                      </div>
                      {grade ? <p className="mt-2 text-sm text-muted">{grade.details[index]?.explanation}</p> : null}
                    </fieldset>
                  ))}
                </div>
                <button className="academy-btn mt-4" type="button" disabled={quizPending} onClick={submitQuiz}>
                  {quizPending ? "בודקים" : "בדיקת הבוחן"}
                </button>
                {grade ? (
                  <p className="mt-3 text-lg">
                    הציון: {grade.score}/{grade.total}
                  </p>
                ) : null}
              </section>
            ) : null}
          </>
        )}
        {error ? <p className="mt-4 text-brand-hot">{error}</p> : null}
        <nav className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-between">
          {data.prevSlug ? (
            <Link className="academy-btn secondary" href={`/academy/learn/${courseSlug}/${data.prevSlug}`}>
              לשיעור הקודם
            </Link>
          ) : (
            <span />
          )}
          {data.nextSlug ? (
            <Link className="academy-btn" href={`/academy/learn/${courseSlug}/${data.nextSlug}`}>
              לשיעור הבא
            </Link>
          ) : null}
        </nav>
      </article>
    </main>
  );
}

function ProjectBox({ courseSlug, title, brief }: { courseSlug: string; title: string; brief: string }) {
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [certificateId, setCertificateId] = useState("");
  useEffect(() => {
    let cancelled = false;
    api<{ submission: { text: string; link: string } | null; certificate: { verificationId: string } | null }>(
      `/academy/api/learn/${courseSlug}`,
    )
      .then((data) => {
        if (cancelled) return;
        setText(data.submission?.text || "");
        setLink(data.submission?.link || "");
        setCertificateId(data.certificate?.verificationId || "");
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [courseSlug]);
  return (
    <section className="academy-card mt-8">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="mt-3 leading-7">{brief}</p>
      <label className="mt-4 block">
        <span className="text-sm text-muted">מה הגשתם</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} className="mt-1 min-h-28 w-full rounded-2xl border border-line bg-transparent px-4 py-3" />
      </label>
      <label className="mt-3 block">
        <span className="text-sm text-muted">קישור לתוצר</span>
        <input value={link} onChange={(event) => setLink(event.target.value)} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-4 py-3" dir="ltr" />
      </label>
      <button
        className="academy-btn mt-4"
        type="button"
        onClick={async () => {
          const result = await api<{ certificate: { verificationId: string } | null }>(`/academy/api/learn/${courseSlug}/project`, { text, link });
          setMessage("הפרויקט נשמר");
          if (result.certificate) setCertificateId(result.certificate.verificationId);
        }}
      >
        שליחת הפרויקט
      </button>
      {message ? <p className="mt-2 text-brand-hot">{message}</p> : null}
      {certificateId ? (
        <p className="mt-3">
          <Link className="text-brand-hot" href={`/academy/certificate/${certificateId}`}>
            לתעודת הסיום
          </Link>
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted">התעודה נפתחת אחרי שכל השיעורים סומנו כהושלמו והפרויקט הוגש.</p>
      )}
    </section>
  );
}

export function CourseLearnScreen({ courseSlug }: { courseSlug: string }) {
  const [title, setTitle] = useState("");
  const [lessons, setLessons] = useState<{ slug: string; title: string; locked: boolean; completed: boolean; moduleTitle: string }[] | null>(null);
  const [project, setProject] = useState<{ title: string; brief: string } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{
      course: { title: string };
      lessons: { slug: string; title: string; locked: boolean; completed: boolean; moduleTitle: string }[];
      finalProject: { title: string; brief: string };
      entitled: boolean;
    }>(`/academy/api/learn/${courseSlug}`)
      .then((data) => {
        setTitle(data.course.title);
        setLessons(data.lessons);
        setProject(data.finalProject);
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "הקורס לא נטען"));
  }, [courseSlug]);

  if (!lessons && !error) {
    return (
      <main className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
      </main>
    );
  }
  return (
    <main>
      <h1 className="text-4xl font-semibold">{title || "קורס"}</h1>
      {error ? <p className="mt-4 text-brand-hot">{error}</p> : null}
      <ul className="mt-6 space-y-2">
        {lessons?.map((lesson) => (
          <li key={lesson.slug} className="academy-card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted">{lesson.moduleTitle}</p>
              <p className="font-semibold">
                {lesson.completed ? "✓ " : ""}
                {lesson.title}
                {lesson.locked ? " · נעול" : ""}
              </p>
            </div>
            <Link className="academy-btn secondary" href={`/academy/learn/${courseSlug}/${lesson.slug}`}>
              לשיעור
            </Link>
          </li>
        ))}
      </ul>
      {project ? <ProjectBox courseSlug={courseSlug} title={project.title} brief={project.brief} /> : null}
    </main>
  );
}
