"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/academy/client";
import { PrivacyNotice } from "@/components/academy/privacy-notice";
import { Skeleton } from "@/components/academy/parts";

export function AuthScreen({ mode, locale = "he" }: { mode: "login" | "signup"; locale?: "he" | "ar" }) {
  const arabic = locale === "ar";
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [magicNote, setMagicNote] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await api(mode === "login" ? "/academy/api/auth/login" : "/academy/api/auth/signup", {
        name: String(form.get("name") || ""),
        email: String(form.get("email") || ""),
        password: String(form.get("password") || ""),
      });
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && next.startsWith("/academy") ? next : arabic ? "/academy/ar/account" : "/academy/account");
      router.refresh();
    } catch (caught) {
      setError(arabic ? "تعذر الدخول. تحققوا من البريد وكلمة المرور." : caught instanceof Error ? caught.message : "לא הצלחנו להתחבר");
      setPending(false);
    }
  }

  return (
    <main className="mx-auto max-w-md">
      <h1 className="text-4xl font-semibold">{arabic ? "دخول" : mode === "login" ? "כניסה" : "הרשמה"}</h1>
      <p className="mt-3 leading-7 text-muted">
        {arabic ? "ادخلوا إلى حساب الأكاديمية." : mode === "login" ? "נכנסים לחשבון האקדמיה." : "פותחים חשבון כדי לרכוש קורס ולשמור התקדמות."}
      </p>
      <form className="mt-8 space-y-4" method="post" onSubmit={onSubmit}>
        {mode === "signup" ? (
          <label className="block">
            <span className="text-sm text-muted">שם</span>
            <input name="name" required minLength={2} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-4 py-3" />
          </label>
        ) : null}
        <label className="block">
          <span className="text-sm text-muted">{arabic ? "البريد" : "אימייל"}</span>
          <input name="email" type="email" required autoComplete="email" className="mt-1 w-full rounded-2xl border border-line bg-transparent px-4 py-3" dir="ltr" />
        </label>
        <label className="block">
          <span className="text-sm text-muted">{arabic ? "كلمة المرور" : "סיסמה"}</span>
          <input name="password" type="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} className="mt-1 w-full rounded-2xl border border-line bg-transparent px-4 py-3" dir="ltr" />
        </label>
        {error ? <p className="text-brand-hot">{error}</p> : null}
        <button className="academy-btn w-full" type="submit" disabled={pending}>
          {pending ? (arabic ? "لحظة" : "רגע") : arabic ? "دخول" : mode === "login" ? "כניסה" : "יצירת חשבון"}
        </button>
      </form>
      {mode === "login" ? (
        <form
          className="mt-6 space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setMagicNote("");
            setError("");
            try {
              await api("/academy/api/auth/magic", { email: String(form.get("magicEmail") || ""), locale: arabic ? "ar" : "he", purpose: "login" });
              setMagicNote(arabic ? "إذا كان البريد مسجلاً، أُرسل رابط الدخول." : "אם יש חשבון באימייל הזה, נשלח קישור כניסה.");
            } catch (caught) {
              setError(arabic ? "تعذر إرسال الرابط." : caught instanceof Error ? caught.message : "לא הצלחנו לשלוח קישור");
            }
          }}
        >
          <p className="text-sm text-muted">{arabic ? "أو نرسل رابط الدخول إلى البريد." : "או שנשלח קישור כניסה לאימייל."}</p>
          <input name="magicEmail" type="email" required placeholder={arabic ? "البريد" : "אימייל"} className="w-full rounded-2xl border border-line px-4 py-3" dir="ltr" />
          <button className="academy-btn secondary w-full" type="submit">
            {arabic ? "أرسلوا رابط الدخول" : "שלחו לי קישור כניסה"}
          </button>
          {magicNote ? <p className="text-sm">{magicNote}</p> : null}
        </form>
      ) : null}
      {mode === "signup" ? <PrivacyNotice kind="signup" /> : null}
      <p className="mt-6 text-muted">
        {arabic ? null : mode === "login" ? (
          <Link href="/academy/signup">אין חשבון? להרשמה</Link>
        ) : (
          <Link href="/academy/login">יש חשבון? לכניסה</Link>
        )}
      </p>
      {pending ? <Skeleton className="mt-4 h-2 w-full" /> : null}
    </main>
  );
}
