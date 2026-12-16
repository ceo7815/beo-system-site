"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ils } from "@/components/academy/client";
import { GuaranteeMark } from "@/components/academy/guarantee";
import { PrivacyNotice } from "@/components/academy/privacy-notice";

export function PreviewLeadForm({ courseSlug }: { courseSlug: string }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  return (
    <form
      className="mt-4 flex flex-col gap-3 sm:flex-row"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!email.trim()) {
          setMessage("אפשר לקרוא את השיעור גם בלי להשאיר אימייל.");
          return;
        }
        await api("/academy/api/preview-lead", { email, courseSlug });
        setMessage("שמרנו את האימייל. השיעור הפתוח נמצא כאן למטה.");
      }}
    >
      <label className="flex-1">
        <span className="sr-only">אימייל</span>
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="אימייל, לא חובה"
          className="w-full rounded-2xl border border-line bg-transparent px-4 py-3"
          dir="ltr"
        />
      </label>
      <button className="academy-btn" type="submit">
        לשיעור הפתוח
      </button>
      {message ? <p className="text-sm text-brand-hot sm:basis-full">{message}</p> : null}
      <PrivacyNotice kind="preview" />
    </form>
  );
}

export function StickyBuy({ href, priceIls, plan, guarantee = false }: { href: string; priceIls: number; plan: string; guarantee?: boolean }) {
  return (
    <div className="academy-sticky-cta">
      {guarantee ? <GuaranteeMark /> : null}
      <div className="flex w-full items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{ils(priceIls)}</p>
          <p className="text-xs text-muted">{plan}</p>
        </div>
        <Link className="academy-btn" href={href}>
          לרכישה
        </Link>
      </div>
    </div>
  );
}
