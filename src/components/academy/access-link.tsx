"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function AccessLink({ purpose }: { purpose: "login" | "password" }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [token, setToken] = useState("");

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token") || "";
    const timer = window.setTimeout(() => setToken(value), 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch("/academy/api/auth/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, password: purpose === "password" ? password : undefined }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; next?: string };
      if (!response.ok) {
        setError(data.error || "הקישור לא נפתח. נסו שוב.");
        setPending(false);
        return;
      }
      router.push(data.next?.includes("/academy/") ? new URL(data.next).pathname : "/academy/account");
    } catch {
      setError("הקישור לא נפתח. נסו שוב.");
      setPending(false);
    }
  }

  return (
    <main className="mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">{purpose === "login" ? "כניסה לחשבון" : "בחירת סיסמה"}</h1>
      <p className="mt-3 leading-7 text-muted">
        {purpose === "login"
          ? "הקישור לא נפתח לבד. לחצו על הכפתור כדי להיכנס."
          : "בחרו סיסמה לחשבון. הקישור לא נשמר עד שלוחצים על הכפתור."}
      </p>
      <form className="academy-card mt-5 space-y-3" onSubmit={submit}>
        {purpose === "password" ? (
          <label className="block text-sm font-semibold">
            סיסמה חדשה
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal"
              dir="ltr"
            />
          </label>
        ) : null}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <button className="academy-btn w-full" type="submit" disabled={pending || !token}>
          {pending ? "נכנסים" : purpose === "login" ? "כניסה לחשבון" : "שמירת הסיסמה"}
        </button>
      </form>
    </main>
  );
}
