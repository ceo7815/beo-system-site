"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

type Purchase = {
  id: string;
  locale?: string;
  currency?: string;
  totalAed?: number | null;
  totalIls: number;
  paidAt: string | null;
  titles: string[];
  canCancel: boolean;
};

export function ArAccount() {
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetch("/academy/api/auth/me")
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json() as Promise<{ user?: { email?: string } | null }>;
      })
      .then(async (data) => {
        if (!data?.user) {
          setSignedIn(false);
          setReady(true);
          return;
        }
        setSignedIn(true);
        setEmail(data.user.email || "");
        const bought = await fetch("/academy/api/account/purchases");
        if (bought.ok) {
          const body = (await bought.json()) as { purchases?: Purchase[] };
          setPurchases((body.purchases || []).filter((row) => row.locale === "ar"));
        }
        setReady(true);
      })
      .catch(() => setReady(true));
  }, []);

  if (!ready) return <main><p>دوراتي</p></main>;
  if (!signedIn) {
    return (
      <main>
        <h1 className="text-4xl font-semibold">دوراتي</h1>
        <p className="mt-4 leading-7">للوصول إلى الدورات يلزم تسجيل الدخول.</p>
        <Link className="academy-btn mt-6" href="/academy/ar/login">دخول</Link>
      </main>
    );
  }

  return (
    <main>
      <p className="academy-kicker">حساب</p>
      <h1 className="mt-3 text-4xl font-semibold">مرحباً</h1>
      <p className="mt-2 text-muted" dir="ltr">{email}</p>
      <button
        className="academy-btn secondary mt-4"
        type="button"
        onClick={async () => {
          await fetch("/academy/api/auth/logout", { method: "POST" });
          window.location.assign("/academy/ar/login");
        }}
      >
        خروج
      </button>
      <section className="mt-8">
        <h2 className="text-2xl font-semibold">دوراتكم</h2>
        {purchases.length === 0 ? (
          <p className="mt-4 leading-7 text-muted">
            لا توجد دورة مفتوحة بعد.{" "}
            <Link className="text-brand-hot" href="/academy/ar/courses/ai-agents">اختيار الدورة</Link>
          </p>
        ) : (
          <article className="academy-card mt-4">
            <div className="flex items-center gap-4">
              <div className="academy-ring" style={{ ["--p" as string]: 0 }}>
                <span>0%</span>
              </div>
              <div>
                <h3 className="text-xl font-semibold">متابعة من حيث توقفتم</h3>
                <p className="mt-1">وكيل واتساب</p>
                <p className="text-sm text-muted">519 د.إ. {AR_AGENTS.priceVat}</p>
              </div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-brand-hot" style={{ width: "0%" }} />
            </div>
            <Link className="academy-btn mt-4" href="/academy/ar/learn/ai-agents">متابعة التعلم</Link>
          </article>
        )}
      </section>
      <section className="mt-10">
        <h2 className="text-2xl font-semibold">إلغاء طلب</h2>
        <p className="mt-3 leading-8">{AR_AGENTS.cancelPolicy}</p>
        {purchases.map((purchase) => (
          <article key={purchase.id} className="academy-card mt-4">
            <p className="font-semibold">{purchase.titles.filter((title) => !/[\u0590-\u05FF]/.test(title)).join(", ") || "وكيل واتساب"}</p>
            <p className="mt-2 text-sm text-muted">{purchase.totalAed || purchase.totalIls} د.إ</p>
            {purchase.canCancel ? (
              <button
                className="academy-btn secondary mt-4"
                type="button"
                onClick={async () => {
                  const response = await fetch("/academy/api/account/cancel", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ orderId: purchase.id }),
                  });
                  const data = (await response.json().catch(() => ({}))) as { message?: string };
                  setNotice(data.message && !/[\u0590-\u05FF]/.test(data.message) ? data.message : AR_AGENTS.cancelPolicy);
                }}
              >
                طلب إلغاء
              </button>
            ) : null}
          </article>
        ))}
        {notice ? <p className="mt-4 leading-8">{notice}</p> : null}
      </section>
    </main>
  );
}
