"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type ApiUser } from "@/components/academy/client";
import { Skeleton } from "@/components/academy/parts";

type Owned = {
  slug: string;
  title: string;
  summary: { completed: number; total: number; percent: number; resumeSlug: string };
};

export function AccountScreen() {
  const router = useRouter();
  const [user, setUser] = useState<ApiUser | null | undefined>(undefined);
  const [courses, setCourses] = useState<Owned[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ user: ApiUser | null }>("/academy/api/auth/me")
      .then(async (data) => {
        setUser(data.user);
        if (!data.user) return;
        const catalog = await api<{ courses: { slug: string; title: string }[] }>("/academy/api/catalog");
        const owned: Owned[] = [];
        for (const course of catalog.courses) {
          const detail = await api<{ entitled: boolean; summary: Owned["summary"] }>(`/academy/api/learn/${course.slug}`);
          if (detail.entitled) owned.push({ slug: course.slug, title: course.title, summary: detail.summary });
        }
        setCourses(owned);
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "לא הצלחנו לטעון את החשבון"));
  }, []);

  async function logout() {
    await api("/academy/api/auth/logout", {});
    router.push("/academy");
    router.refresh();
  }

  if (user === undefined || (user && !courses && !error)) {
    return (
      <main className="space-y-3">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </main>
    );
  }

  if (!user) {
    return (
      <main>
        <h1 className="text-4xl font-semibold">האזור האישי</h1>
        <p className="mt-4 leading-7">כדי לראות קורסים צריך להתחבר.</p>
        <Link className="academy-btn mt-6" href="/academy/login?next=/academy/account">
          כניסה
        </Link>
      </main>
    );
  }

  return (
    <main>
      <p className="academy-kicker">חשבון</p>
      <h1 className="mt-3 text-4xl font-semibold">שלום {user.name}</h1>
      <p className="mt-2 text-muted">{user.email}</p>
      <button className="academy-btn secondary mt-4" type="button" onClick={logout}>
        יציאה
      </button>
      {error ? <p className="mt-4 text-brand-hot">{error}</p> : null}
      <section className="mt-8">
        <h2 className="text-2xl font-semibold">הקורסים שלכם</h2>
        {courses && courses.length === 0 ? (
          <p className="mt-4 leading-7 text-muted">
            עדיין אין קורס פתוח.{" "}
            <Link className="text-brand-hot" href="/academy#courses">
              לבחירת קורס
            </Link>
          </p>
        ) : (
          <div className="mt-4 grid gap-4">
            {courses?.map((course) => (
              <article key={course.slug} className="academy-card">
                <div className="flex items-center gap-4">
                  <div className="academy-ring" style={{ ["--p" as string]: course.summary.percent }}>
                    <span>{course.summary.percent}%</span>
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold">ממשיכים מאיפה שעצרתם</h3>
                    <p className="mt-1">{course.title}</p>
                    <p className="text-sm text-muted">
                      {course.summary.completed} מתוך {course.summary.total} שיעורים
                    </p>
                  </div>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-brand-hot" style={{ width: `${course.summary.percent}%` }} />
                </div>
                <Link className="academy-btn mt-4" href={`/academy/learn/${course.slug}/${course.summary.resumeSlug}`}>
                  המשך למידה
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
