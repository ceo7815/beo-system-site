"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ils } from "@/components/academy/client";
import { AED_CHARGE_LINE } from "@/lib/academy/money";
import { GuaranteeMark } from "@/components/academy/guarantee";
import { PrivacyNotice } from "@/components/academy/privacy-notice";

export function PreviewLeadForm({ courseSlug, locale = "he" }: { courseSlug: string; locale?: "he" | "ar" }) {
  const arabic = locale === "ar";
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  return (
    <form
      className="mt-4 flex flex-col gap-3 sm:flex-row"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!email.trim()) {
          setMessage(arabic ? "يمكن قراءة الدرس من دون ترك بريد." : "אפשר לקרוא את השיעור גם בלי להשאיר אימייל.");
          return;
        }
        await api("/academy/api/preview-lead", { email, courseSlug });
        setMessage(arabic ? "حفظنا البريد. الدرس المفتوح في الأسفل." : "שמרנו את האימייל. השיעור הפתוח נמצא כאן למטה.");
      }}
    >
      <label className="flex-1">
        <span className="sr-only">{arabic ? "البريد" : "אימייל"}</span>
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={arabic ? "البريد، اختياري" : "אימייל, לא חובה"}
          className="w-full rounded-2xl border border-line bg-transparent px-4 py-3"
          dir="ltr"
        />
      </label>
      <button className="academy-btn" type="submit">
        {arabic ? "إلى الدرس المفتوح" : "לשיעור הפתוח"}
      </button>
      {message ? <p className="text-sm text-brand-hot sm:basis-full">{message}</p> : null}
      {arabic ? null : <PrivacyNotice kind="preview" />}
    </form>
  );
}

export function StickyBuy({ href, priceIls, plan, guarantee = false, locale = "he", priceLabel, policy }: { href: string; priceIls: number; plan: string; guarantee?: boolean; locale?: "he" | "ar"; priceLabel?: string; policy?: string }) {
  const arabic = locale === "ar";
  return (
    <div className="academy-sticky-cta">
      {guarantee && !arabic ? <GuaranteeMark /> : null}
      <div className="flex w-full items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{arabic ? priceLabel : ils(priceIls)}</p>
          <p className="text-xs leading-5 text-muted">{arabic ? policy : AED_CHARGE_LINE}</p>
          <p className="text-xs text-muted">{plan}</p>
        </div>
        <Link className="academy-btn" href={href}>
          {arabic ? "للشراء" : "לרכישה"}
        </Link>
      </div>
    </div>
  );
}
