"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

export function ArAccess({ purpose }: { purpose: "login" | "password" }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token") || "";
    const timer = window.setTimeout(() => setToken(value), 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const response = await fetch("/academy/api/auth/redeem", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, locale: "ar", password: purpose === "password" ? password : undefined }),
    });
    if (!response.ok) {
      setError("الرابط غير صالح.");
      setPending(false);
      return;
    }
    router.push("/academy/ar/account");
  }

  return (
    <main className="mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">{purpose === "login" ? AR_AGENTS.magicTitle : AR_AGENTS.passwordTitle}</h1>
      <p className="mt-3 leading-7">{purpose === "login" ? AR_AGENTS.magicBody : AR_AGENTS.passwordBody}</p>
      <form className="academy-card mt-5 space-y-3" onSubmit={submit}>
        {purpose === "password" ? (
          <label className="block text-sm font-semibold">
            {AR_AGENTS.passwordLabel}
            <input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
          </label>
        ) : null}
        {error ? <p className="text-sm">{error}</p> : null}
        <button className="academy-btn w-full" type="submit" disabled={pending || !token}>
          {purpose === "login" ? AR_AGENTS.magicButton : AR_AGENTS.passwordButton}
        </button>
      </form>
    </main>
  );
}
