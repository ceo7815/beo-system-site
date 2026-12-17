"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CourseCover } from "@/components/academy/cover";
import { coverUrlFor } from "@/lib/academy/cover";
import { AR_AGENTS } from "@/lib/academy/ar/copy";
import { AR_AI_AGENTS_PRICE_AED, arPriceLabel } from "@/lib/academy/ar/pricing";
import { site } from "@/lib/site";
import { ArWhatsAppLink } from "@/components/academy/ar/policy";
import { trackBrowser } from "@/components/academy/client";

export function ArCheckout() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [termsError, setTermsError] = useState(false);
  const termsRef = useRef<HTMLDivElement>(null);
  const [fields, setFields] = useState<{ name?: string; email?: string; phone?: string }>({});
  const price = AR_AI_AGENTS_PRICE_AED;
  const cover = coverUrlFor("ai-agents");

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    if (!agreed) {
      setTermsError(true);
      termsRef.current?.scrollIntoView({ block: "center" });
      return;
    }
    const next: { name?: string; email?: string; phone?: string } = {};
    if (name.trim().length < 2) next.name = "اكتبوا الاسم الكامل";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "البريد غير صالح";
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 15) next.phone = "الرقم غير صالح";
    setFields(next);
    if (Object.keys(next).length) return;
    if (!agreed) {
      setMessage(AR_AGENTS.payPending);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const response = await fetch("/academy/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        locale: "ar",
        courseSlug: "ai-agents",
        name,
        email,
        phone,
        termsAccepted: true,
        termsVersion: AR_AGENTS.termsVersion,
        installments: 1,
        utmSource: params.get("utm_source") || "",
        utmMedium: params.get("utm_medium") || "",
        utmCampaign: params.get("utm_campaign") || "",
        utmContent: params.get("utm_content") || "",
        utmTerm: params.get("utm_term") || "",
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { redirectUrl?: string; error?: string; eventId?: string };
    if (!response.ok || !data.redirectUrl) {
      setMessage(data.error || AR_AGENTS.payPending);
      return;
    }
    if (data.eventId) trackBrowser("InitiateCheckout", data.eventId, price, ["ai-agents"], "AED");
    window.location.assign(data.redirectUrl);
  }

  return (
    <main className="academy-checkout mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="order-1 lg:order-2">
      <article className="academy-card">
        <CourseCover src={cover} alt={AR_AGENTS.headline} />
        <h2 className="text-2xl font-semibold leading-tight">{AR_AGENTS.headline}</h2>
        <p className="mt-2 leading-7">{AR_AGENTS.subline}</p>
        <p className="mt-2 text-sm text-muted">{AR_AGENTS.lessonsMeta}</p>
        <p className="mt-4 text-4xl font-semibold">{arPriceLabel(price)}</p>
        <p className="mt-1 text-xs leading-5 text-muted">{AR_AGENTS.priceVat}</p>
        <p className="mt-2 font-semibold">{AR_AGENTS.accessLine}</p>
        <p className="mt-3 text-sm leading-7">{AR_AGENTS.policyShort}</p>
        <p className="mt-3 text-sm leading-6">{AR_AGENTS.sellerLine}. {site.email}. <ArWhatsAppLink /></p>
      </article>
      </section>
      <section className="order-2 lg:order-1">
        <p className="text-sm text-muted">{AR_AGENTS.steps}</p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight">{AR_AGENTS.checkoutTitle}</h1>
        <ul className="mt-5 space-y-2">
          {AR_AGENTS.checklist.map((item) => (
            <li key={item} className="flex items-start gap-2 leading-7">
              <span aria-hidden className="mt-1 text-brand">✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <form className="academy-card mt-5 space-y-3" onSubmit={pay}>
          <label className="block text-sm font-semibold">
            {AR_AGENTS.name}
            <input name="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" />
            {fields.name ? <span className="mt-1 block font-normal text-red-700">{fields.name}</span> : null}
          </label>
          <label className="block text-sm font-semibold">
            {AR_AGENTS.email}
            <input name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
            {fields.email ? <span className="mt-1 block font-normal text-red-700">{fields.email}</span> : null}
          </label>
          <label className="block text-sm font-semibold">
            {AR_AGENTS.phone}
            <input name="phone" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
            <span className="mt-1 block font-normal text-xs text-muted">{AR_AGENTS.phoneHint}</span>
            {fields.phone ? <span className="mt-1 block font-normal text-red-700">{fields.phone}</span> : null}
          </label>
          <p className="text-sm leading-7">{AR_AGENTS.payConsent}</p>
          <div ref={termsRef} className={termsError ? "academy-terms is-error" : "academy-terms"}>
            <label className="academy-terms-label">
              <input
                type="checkbox"
                className="academy-terms-check"
                checked={agreed}
                onChange={(event) => {
                  setAgreed(event.target.checked);
                  if (event.target.checked) setTermsError(false);
                }}
              />
              <span>
                {AR_AGENTS.termsAgree}{" "}
                <Link href="/academy/ar/legal/terms">{AR_AGENTS.termsTitle}</Link>
              </span>
            </label>
            {termsError ? <p className="mt-1 text-sm text-red-700">{AR_AGENTS.termsNeeded}</p> : null}
          </div>
          {message ? (
            <div className="academy-alert" role="alert">
              <p>{message}</p>
            </div>
          ) : null}
          <button className="academy-btn w-full text-lg" type="submit">
            {`${AR_AGENTS.pay} · ${arPriceLabel(price)}`}
          </button>
          <p className="text-xs leading-5 text-muted">🔒 {AR_AGENTS.trust}</p>
          <p className="text-xs leading-5 text-muted">{AR_AGENTS.sellerLine}. {site.email}. <ArWhatsAppLink /></p>
          <p className="text-xs leading-5">
            <Link href="/academy/ar/legal/terms">{AR_AGENTS.termsTitle}</Link>
            {" · "}
            <Link href="/academy/ar/legal/privacy">{AR_AGENTS.privacyTitle}</Link>
          </p>
        </form>
        <section className="mt-6 space-y-2">
          {[
            ["متى يُفتح الوصول؟", "فور تأكيد الدفع. تدخلون الدرس الأول من الصفحة التالية."],
            ["كيف يتم الاسترداد؟", `${AR_AGENTS.cancelPolicy} للكتابة: ${site.email}.`],
            ["كيف يتم التحصيل؟", "يُحصَّل المبلغ بالدرهم الإماراتي عبر Ziina. السعر المعروض 519 د.إ، والسعر شامل ضريبة القيمة المضافة."],
          ].map(([q, a]) => (
            <details key={q} className="academy-card">
              <summary className="cursor-pointer font-semibold">{q}</summary>
              <p className="mt-2 leading-7 text-muted">{a}</p>
            </details>
          ))}
          <p className="text-sm text-muted">تحتاجون مساعدة؟ {site.email}</p>
        </section>
      </section>
    </main>
  );
}
