"use client";

import Link from "next/link";
import { useState } from "react";
import { CourseCover } from "@/components/academy/cover";
import { coverUrlFor } from "@/lib/academy/cover";
import { AR_AGENTS } from "@/lib/academy/ar/copy";
import { AR_AI_AGENTS_PRICE_AED, arPriceLabel } from "@/lib/academy/ar/pricing";
import { site } from "@/lib/site";
import { arWhatsAppHref, arWhatsAppLabel } from "@/lib/academy/ar/contact";
import { ArPolicyMark } from "@/components/academy/ar/policy";

export function ArCheckout() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [agreed, setAgreed] = useState(false);
  const price = AR_AI_AGENTS_PRICE_AED;
  const cover = coverUrlFor("ai-agents");

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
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
    const data = (await response.json().catch(() => ({}))) as { redirectUrl?: string; error?: string };
    if (!response.ok || !data.redirectUrl) {
      setMessage(data.error || AR_AGENTS.payPending);
      return;
    }
    window.location.assign(data.redirectUrl);
  }

  return (
    <main className="academy-checkout mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="order-1 lg:order-2">
      <article className="academy-card">
        <CourseCover src={cover} alt={AR_AGENTS.headline} />
        <h2 className="text-2xl font-semibold">{AR_AGENTS.headline}</h2>
        <p className="mt-2 leading-7">{AR_AGENTS.subline}</p>
        <p className="mt-2 text-sm text-muted">{AR_AGENTS.lessonsMeta}</p>
        <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-4xl font-semibold">{arPriceLabel(price)}</span>
          <span className="text-sm leading-6 text-muted">{AR_AGENTS.priceVat}</span>
        </p>
        <p className="mt-2 font-semibold">{AR_AGENTS.accessLine}</p>
        <ArPolicyMark />
        <p className="mt-3 text-sm leading-6">{AR_AGENTS.sellerLine}. {site.email}. <a href={arWhatsAppHref()} dir="ltr">{arWhatsAppLabel()}</a></p>
      </article>
      </section>
      <section className="order-2 lg:order-1">
        <p className="text-sm text-muted">{AR_AGENTS.steps}</p>
        <h1 className="mt-2 text-3xl font-semibold">{AR_AGENTS.checkoutTitle}</h1>
        <ul className="mt-4 space-y-2">
          {AR_AGENTS.checklist.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <form className="academy-card mt-5 space-y-3" onSubmit={pay}>
          <label className="block text-sm font-semibold">
            {AR_AGENTS.name}
            <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" />
          </label>
          <label className="block text-sm font-semibold">
            {AR_AGENTS.email}
            <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
          </label>
          <label className="block text-sm font-semibold">
            {AR_AGENTS.phone}
            <input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
            <span className="mt-1 block text-xs font-normal text-muted">{AR_AGENTS.phoneHint}</span>
          </label>
          <ArPolicyMark />
          <p className="text-sm leading-7">{AR_AGENTS.payConsent}</p>
          <label className="flex items-start gap-2 text-sm leading-6">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
            <span>
              {AR_AGENTS.termsAgree}{" "}
              <Link href="/academy/ar/legal/terms">{AR_AGENTS.termsTitle}</Link>
            </span>
          </label>
          {message ? <p className="text-sm leading-6">{message}</p> : null}
          <button className="academy-btn w-full text-lg" type="submit" disabled={!agreed}>
            {`${AR_AGENTS.pay} ${arPriceLabel(price)}`}
          </button>
          <p className="text-xs leading-5 text-muted">{AR_AGENTS.trust}</p>
          <p className="text-xs leading-5 text-muted">{AR_AGENTS.sellerLine}. {site.email}. <a href={arWhatsAppHref()} dir="ltr">{arWhatsAppLabel()}</a></p>
          <p className="text-xs">
            <Link href="/academy/ar/legal/terms">{AR_AGENTS.termsTitle}</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
