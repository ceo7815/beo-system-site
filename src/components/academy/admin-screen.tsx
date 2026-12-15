"use client";

import { useEffect, useState, type ReactNode } from "react";
import { api, ils } from "@/components/academy/client";
import { Skeleton } from "@/components/academy/parts";

type Price = { slug: string; title: string; priceIls: number; compareAtIls: number | null; maxInstallments: number | null };
type Coupon = {
  id: string;
  code: string;
  kind: "percent" | "fixed";
  amount: number;
  expiresAt: string | null;
  maxUses: number | null;
  uses: number;
  active: boolean;
  courseSlugs: string[] | null;
};
type Bundle = { id: string; slug: string; title: string; description: string; priceIls: number; courseSlugs: string[]; active: boolean };
type Order = {
  id: string;
  status: string;
  totalIls: number;
  createdAt: string;
  couponCode: string | null;
  student: { email?: string; name?: string } | null;
  items: { title: string }[];
};
type Student = { id: string; name: string; email: string; role: string; courses: string[] };
type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

export function AdminScreen() {
  const [tab, setTab] = useState<"prices" | "coupons" | "bundles" | "orders" | "students" | "settings" | "consents" | "submissions" | "certificates">("prices");
  const [prices, setPrices] = useState<Price[] | null>(null);
  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [bundles, setBundles] = useState<Bundle[] | null>(null);
  const [orders, setOrders] = useState<Page<Order> | null>(null);
  const [students, setStudents] = useState<Page<Student> | null>(null);
  const [consents, setConsents] = useState<Page<{ id: string; email: string; kind: string; accepted: boolean; createdAt: string }> | null>(null);
  const [submissions, setSubmissions] = useState<Page<{ id: string; courseSlug: string; text: string; link: string }> | null>(null);
  const [certificates, setCertificates] = useState<Page<{ id: string; verificationId: string; studentName: string; courseTitle: string }> | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const state = await api<{ prices: Price[]; coupons: Coupon[]; bundles: Bundle[] }>("/academy/api/admin/state");
    setPrices(state.prices);
    setCoupons(state.coupons);
    setBundles(state.bundles);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load().catch((caught) => setError(caught instanceof Error ? caught.message : "אין גישה"));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function loadOrders(page: number) {
    setOrders(await api<Page<Order>>(`/academy/api/admin/orders?page=${page}`));
  }
  async function loadStudents(page: number) {
    setStudents(await api<Page<Student>>(`/academy/api/admin/students?page=${page}`));
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (tab === "orders") void loadOrders(1).catch((caught) => setError(caught instanceof Error ? caught.message : "שגיאה"));
      if (tab === "students") void loadStudents(1).catch((caught) => setError(caught instanceof Error ? caught.message : "שגיאה"));
      if (tab === "consents") void api<Page<{ id: string; email: string; kind: string; accepted: boolean; createdAt: string }>>("/academy/api/admin/consents?page=1").then(setConsents).catch(() => setError("שגיאה"));
      if (tab === "submissions") void api<Page<{ id: string; courseSlug: string; text: string; link: string }>>("/academy/api/admin/submissions?page=1").then(setSubmissions).catch(() => setError("שגיאה"));
      if (tab === "certificates") void api<Page<{ id: string; verificationId: string; studentName: string; courseTitle: string }>>("/academy/api/admin/certificates?page=1").then(setCertificates).catch(() => setError("שגיאה"));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [tab]);

  if (!prices && !error) {
    return (
      <main className="space-y-3">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-48 w-full" />
      </main>
    );
  }
  if (error && !prices) {
    return (
      <main>
        <h1 className="text-4xl font-semibold">ניהול</h1>
        <p className="mt-4 text-brand-hot">{error}</p>
      </main>
    );
  }

  return (
    <main>
      <h1 className="text-4xl font-semibold">ניהול האקדמיה</h1>
      <div className="mt-6 flex flex-wrap gap-2">
        {(
          [
            ["prices", "מחירים"],
            ["coupons", "קופונים"],
            ["bundles", "חבילות"],
            ["orders", "הזמנות"],
            ["students", "תלמידים"],
            ["settings", "הבטחה ומרצה"],
            ["consents", "הסכמות"],
            ["submissions", "פרויקטים"],
            ["certificates", "תעודות"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={tab === id ? "academy-btn" : "academy-btn secondary"} type="button" onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {notice ? <p className="mt-4 text-brand-hot">{notice}</p> : null}
      {error ? <p className="mt-4 text-brand-hot">{error}</p> : null}

      {tab === "prices" ? (
        <div className="mt-6 space-y-3">
          {prices?.map((price) => (
            <form
              key={price.slug}
              className="academy-card grid gap-3 md:grid-cols-[1fr_8rem_8rem_auto] md:items-end"
              onSubmit={async (event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                await api(
                  "/academy/api/admin/prices",
                  {
                    courseSlug: price.slug,
                    priceIls: Number(form.get("priceIls")),
                    compareAtIls: String(form.get("compareAtIls") || "") === "" ? null : Number(form.get("compareAtIls")),
                    maxInstallments: String(form.get("maxInstallments") || "") === "" ? null : Number(form.get("maxInstallments")),
                  },
                  "PUT",
                );
                setNotice("המחיר נשמר");
                await load();
              }}
            >
              <p className="font-semibold">{price.title}</p>
              <label>
                <span className="text-sm text-muted">מחיר</span>
                <input name="priceIls" defaultValue={price.priceIls} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-3 py-2" />
              </label>
              <label>
                <span className="text-sm text-muted">מספר תשלומים</span>
                <input name="maxInstallments" defaultValue={price.maxInstallments ?? ""} placeholder="ברירת מחדל" className="mt-1 w-full rounded-2xl border border-line bg-transparent px-3 py-2" />
              </label>
              <label>
                <span className="text-sm text-muted">מחיר מלא</span>
                <input name="compareAtIls" defaultValue={price.compareAtIls ?? ""} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-3 py-2" />
              </label>
              <button className="academy-btn" type="submit">
                שמירה
              </button>
            </form>
          ))}
        </div>
      ) : null}

      {tab === "coupons" ? (
        <div className="mt-6 space-y-4">
          <form
            className="academy-card grid gap-3 md:grid-cols-2"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              await api("/academy/api/admin/coupons", {
                code: String(form.get("code") || ""),
                kind: String(form.get("kind") || "percent"),
                amount: Number(form.get("amount")),
                maxUses: String(form.get("maxUses") || "") === "" ? null : Number(form.get("maxUses")),
                expiresAt: String(form.get("expiresAt") || "") === "" ? null : new Date(String(form.get("expiresAt"))).toISOString(),
                active: true,
                courseSlugs: null,
              });
              setNotice("הקופון נשמר");
              (event.target as HTMLFormElement).reset();
              await load();
            }}
          >
            <input name="code" required placeholder="קוד" className="rounded-2xl border border-line bg-transparent px-3 py-2" />
            <select name="kind" className="rounded-2xl border border-line bg-bg px-3 py-2">
              <option value="percent">אחוז</option>
              <option value="fixed">סכום בשקלים</option>
            </select>
            <input name="amount" required type="number" placeholder="גובה" className="rounded-2xl border border-line bg-transparent px-3 py-2" />
            <input name="maxUses" type="number" placeholder="מכסת שימוש" className="rounded-2xl border border-line bg-transparent px-3 py-2" />
            <input name="expiresAt" type="date" className="rounded-2xl border border-line bg-transparent px-3 py-2" />
            <button className="academy-btn" type="submit">
              הוספת קופון
            </button>
          </form>
          <ul className="space-y-2">
            {coupons?.map((coupon) => (
              <li key={coupon.id} className="academy-card flex flex-wrap items-center justify-between gap-3">
                <p>
                  {coupon.code} · {coupon.kind === "percent" ? `${coupon.amount}%` : ils(coupon.amount)} · {coupon.uses}
                  {coupon.maxUses ? `/${coupon.maxUses}` : ""} שימושים
                </p>
                <button
                  className="academy-btn secondary"
                  type="button"
                  onClick={async () => {
                    await api(`/academy/api/admin/coupons/${coupon.id}`, undefined, "DELETE");
                    await load();
                  }}
                >
                  מחיקה
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "bundles" ? (
        <ul className="mt-6 space-y-3">
          {bundles?.map((bundle) => (
            <li key={bundle.id}>
              <form
                className="academy-card grid gap-3"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  await api("/academy/api/admin/bundles", {
                    id: bundle.id,
                    slug: bundle.slug,
                    title: String(form.get("title") || bundle.title),
                    description: bundle.description,
                    priceIls: Number(form.get("priceIls")),
                    courseSlugs: String(form.get("courseSlugs") || "")
                      .split(",")
                      .map((item) => item.trim())
                      .filter(Boolean),
                    active: form.get("active") === "on",
                  });
                  setNotice("החבילה נשמרה");
                  await load();
                }}
              >
                <input name="title" defaultValue={bundle.title} className="rounded-2xl border border-line bg-transparent px-3 py-2" />
                <input name="priceIls" defaultValue={bundle.priceIls} className="rounded-2xl border border-line bg-transparent px-3 py-2" />
                <input name="courseSlugs" defaultValue={bundle.courseSlugs.join(", ")} className="rounded-2xl border border-line bg-transparent px-3 py-2" />
                <label className="flex items-center gap-2">
                  <input name="active" type="checkbox" defaultChecked={bundle.active} />
                  פעילה
                </label>
                <button className="academy-btn w-fit" type="submit">
                  שמירה
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : null}

      {tab === "settings" ? <SettingsPanel onSaved={() => setNotice("ההגדרות נשמרו")} /> : null}
      {tab === "consents" ? (
        <ul className="mt-6 space-y-2">
          {consents?.items.map((row) => (
            <li key={row.id} className="academy-card text-sm">
              {row.email} · {row.kind} · {row.accepted ? "אושר" : "הוסר"} · {new Date(row.createdAt).toLocaleString("he-IL")}
            </li>
          ))}
        </ul>
      ) : null}
      {tab === "submissions" ? (
        <ul className="mt-6 space-y-2">
          {submissions?.items.map((row) => (
            <li key={row.id} className="academy-card text-sm">
              <p>{row.courseSlug}</p>
              <p className="mt-1">{row.text}</p>
              {row.link ? <p className="mt-1" dir="ltr">{row.link}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {tab === "certificates" ? (
        <ul className="mt-6 space-y-2">
          {certificates?.items.map((row) => (
            <li key={row.id} className="academy-card text-sm">
              {row.studentName} · {row.courseTitle} · {row.verificationId}
            </li>
          ))}
        </ul>
      ) : null}

      {tab === "orders" ? (
        <Pager
          page={orders}
          onPage={loadOrders}
          render={(order) => (
            <article key={order.id} className="academy-card">
              <p className="font-semibold">
                {order.status} · {ils(order.totalIls)}
              </p>
              <p className="text-sm text-muted">
                {order.student?.name} · {order.student?.email}
              </p>
              <p className="mt-1 text-sm">{order.items.map((item) => item.title).join(", ")}</p>
              <p className="text-sm text-muted">{new Date(order.createdAt).toLocaleString("he-IL")}</p>
            </article>
          )}
        />
      ) : null}

      {tab === "students" ? (
        <Pager
          page={students}
          onPage={loadStudents}
          render={(student) => (
            <article key={student.id} className="academy-card">
              <p className="font-semibold">{student.name}</p>
              <p className="text-sm text-muted" dir="ltr">
                {student.email}
              </p>
              <p className="mt-2 text-sm">{student.courses.length ? student.courses.join(", ") : "בלי קורסים"}</p>
            </article>
          )}
        />
      ) : null}
    </main>
  );
}

function SettingsPanel({ onSaved }: { onSaved: () => void }) {
  const [settings, setSettings] = useState<{
    guaranteeText: string;
    instructorName: string;
    instructorRole: string;
    instructorPhoto: string;
    instructorBio: string;
    instructorIsPlaceholder: boolean;
  } | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void api<{ settings: NonNullable<typeof settings> }>("/academy/api/settings").then((data) => setSettings(data.settings));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  if (!settings) return <Skeleton className="mt-6 h-40 w-full" />;
  return (
    <form
      className="academy-card mt-6 grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        await api(
          "/academy/api/admin/settings",
          {
            guaranteeText: String(form.get("guaranteeText") || ""),
            instructorName: String(form.get("instructorName") || ""),
            instructorRole: String(form.get("instructorRole") || ""),
            instructorPhoto: String(form.get("instructorPhoto") || ""),
            instructorBio: String(form.get("instructorBio") || ""),
            instructorIsPlaceholder: form.get("instructorIsPlaceholder") === "on",
          },
          "PUT",
        );
        onSaved();
      }}
    >
      <label>
        <span className="text-sm text-muted">טקסט ההבטחה</span>
        <textarea name="guaranteeText" defaultValue={settings.guaranteeText} className="mt-1 min-h-24 w-full rounded-2xl border border-line bg-transparent px-3 py-2" />
      </label>
      <label>
        <span className="text-sm text-muted">שם המרצה</span>
        <input name="instructorName" defaultValue={settings.instructorName} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-3 py-2" />
      </label>
      <label>
        <span className="text-sm text-muted">תפקיד</span>
        <input name="instructorRole" defaultValue={settings.instructorRole} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-3 py-2" />
      </label>
      <label>
        <span className="text-sm text-muted">כתובת תמונה</span>
        <input name="instructorPhoto" defaultValue={settings.instructorPhoto} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-3 py-2" dir="ltr" />
      </label>
      <label>
        <span className="text-sm text-muted">ביוגרפיה</span>
        <textarea name="instructorBio" defaultValue={settings.instructorBio} className="mt-1 min-h-24 w-full rounded-2xl border border-line bg-transparent px-3 py-2" />
      </label>
      <label className="flex items-center gap-2">
        <input name="instructorIsPlaceholder" type="checkbox" defaultChecked={settings.instructorIsPlaceholder} />
        זה עדיין טקסט זמני, לא אדם אמיתי
      </label>
      <button className="academy-btn w-fit" type="submit">שמירה</button>
    </form>
  );
}

function Pager<T extends { id: string }>({
  page,
  onPage,
  render,
}: {
  page: Page<T> | null;
  onPage: (page: number) => Promise<void>;
  render: (item: T) => ReactNode;
}) {
  if (!page) return <Skeleton className="mt-6 h-40 w-full" />;
  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
  return (
    <div className="mt-6 space-y-3">
      <p className="text-sm text-muted">
        {page.total} רשומות · עמוד {page.page} מתוך {pages}
      </p>
      {page.items.map((item) => render(item))}
      <div className="flex gap-2">
        <button className="academy-btn secondary" type="button" disabled={page.page <= 1} onClick={() => onPage(page.page - 1)}>
          הקודם
        </button>
        <button className="academy-btn secondary" type="button" disabled={page.page >= pages} onClick={() => onPage(page.page + 1)}>
          הבא
        </button>
      </div>
    </div>
  );
}
