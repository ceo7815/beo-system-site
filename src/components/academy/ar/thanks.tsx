"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

export function ArThanks() {
  const [paid, setPaid] = useState<boolean | null>(null);
  const [slug, setSlug] = useState("ai-agents");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("order") || "";
    const intentId = params.get("intent") || "";
    if (!orderId) {
      setPaid(false);
      return;
    }
    fetch("/academy/api/payments/ziina/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId, intentId }),
    })
      .then((response) => response.json())
      .then((data: { order?: { status?: string; courseSlugs?: string[] } }) => {
        setPaid(data.order?.status === "paid");
        setSlug(data.order?.courseSlugs?.[0] || "ai-agents");
      })
      .catch(() => setPaid(false));
  }, []);

  if (paid == null) return <main className="mx-auto max-w-md"><p>{AR_AGENTS.thanksPending}</p></main>;
  if (!paid) {
    return (
      <main className="mx-auto max-w-md">
        <h1 className="text-3xl font-semibold">{AR_AGENTS.thanksPending}</h1>
      </main>
    );
  }
  return (
    <main className="mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">{AR_AGENTS.thanksTitle}</h1>
      <p className="mt-3 leading-7">{AR_AGENTS.accessLine}</p>
      <section className="academy-card mt-6">
        <h2 className="text-xl font-semibold">{AR_AGENTS.upsellTitle}</h2>
        <p className="mt-2 leading-7">{AR_AGENTS.upsellBody}</p>
      </section>
      <Link className="academy-btn mt-6 w-full" href={`/academy/ar/learn/ai-agents/${slug === "ai-agents" ? "chat-vs-agent" : "chat-vs-agent"}`}>
        {AR_AGENTS.start}
      </Link>
    </main>
  );
}
