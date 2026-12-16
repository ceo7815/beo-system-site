"use client";

import Link from "next/link";
import { useState } from "react";
import { CourseCover } from "@/components/academy/cover";
import { coverAlt } from "@/lib/academy/cover";
import { coverUrlFor } from "@/lib/academy/cover";
import { AR_AGENTS } from "@/lib/academy/ar/copy";
import { AR_AI_AGENTS_PRICE_AED, arPriceLabel } from "@/lib/academy/ar/pricing";

export function ArCheckout() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const price = AR_AI_AGENTS_PRICE_AED;
  const cover = coverUrlFor("ai-agents");

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    if (price == null) {
      setMessage(AR_AGENTS.payPending);
      return;
    }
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
        installments: 1,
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
    <main className="academy-ar-checkout mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
      <article className="academy-card">
        <CourseCover src={cover} alt={coverAlt(AR_AGENTS.headline)} />
        <h2 className="text-2xl font-semibold">{AR_AGENTS.headline}</h2>
        <p className="mt-2 leading-7">{AR_AGENTS.subline}</p>
        <p className="mt-2 text-sm text-muted">{AR_AGENTS.lessonsMeta}</p>
        <p className="mt-4 text-4xl font-semibold">{arPriceLabel(price)}</p>
        <p className="mt-2 text-sm leading-6 text-muted">{AR_AGENTS.pricePending}</p>
        <p className="mt-2 font-semibold">{AR_AGENTS.accessLine}</p>
      </article>
      <section>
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
          {message ? <p className="text-sm leading-6">{message}</p> : null}
          <p className="text-sm leading-6 text-muted">{AR_AGENTS.previewPay}</p>
          <button className="academy-btn w-full text-lg" type="submit" disabled={price == null}>
            {price == null ? AR_AGENTS.payPending : `${AR_AGENTS.pay} · ${arPriceLabel(price)}`}
          </button>
          <p className="text-xs leading-5 text-muted">{AR_AGENTS.trust}</p>
          <p className="text-xs leading-5 text-muted">{AR_AGENTS.seller}. {AR_AGENTS.contact}</p>
          <p className="text-xs">
            <Link href="/academy/ar/legal/terms">{AR_AGENTS.termsTitle}</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
