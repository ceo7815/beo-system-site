"use client";

import { useState } from "react";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

export default function ArabicLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/academy/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      setError("تعذر الدخول. تحققوا من البريد وكلمة المرور.");
      return;
    }
    window.location.assign("/academy/ar/account");
  }

  return (
    <main className="mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">{AR_AGENTS.loginTitle}</h1>
      <form className="academy-card mt-5 space-y-3" onSubmit={submit}>
        <label className="block text-sm font-semibold">
          {AR_AGENTS.email}
          <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
        </label>
        <label className="block text-sm font-semibold">
          {AR_AGENTS.passwordLabel}
          <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
        </label>
        {error ? <p className="text-sm">{error}</p> : null}
        <button className="academy-btn w-full" type="submit">{AR_AGENTS.loginButton}</button>
      </form>
      <button
        className="academy-btn secondary mt-4 w-full"
        type="button"
        onClick={async () => {
          setError("");
          const response = await fetch("/academy/api/auth/magic", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email, locale: "ar" }),
          });
          setError(response.ok ? "إذا كان البريد مسجلاً، أُرسل رابط الدخول." : "تعذر إرسال الرابط.");
        }}
      >
        إرسال رابط الدخول
      </button>
      <button
        className="academy-btn secondary mt-3 w-full"
        type="button"
        onClick={async () => {
          setError("");
          const response = await fetch("/academy/api/auth/magic", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email, locale: "ar", purpose: "password" }),
          });
          setError(response.ok ? "إذا كان البريد مسجلاً، أُرسل رابط كلمة المرور." : "تعذر إرسال الرابط.");
        }}
      >
        إرسال رابط كلمة المرور
      </button>
    </main>
  );
}
