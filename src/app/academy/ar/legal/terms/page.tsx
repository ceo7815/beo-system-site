import type { Metadata } from "next";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

export const metadata: Metadata = { title: AR_AGENTS.termsTitle, robots: { index: false, follow: false } };

export default function ArabicTermsPage() {
  return (
    <main className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-semibold">{AR_AGENTS.termsTitle}</h1>
      <ul className="mt-4 space-y-3 leading-8">
        {AR_AGENTS.terms.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <p className="mt-6 leading-8">{AR_AGENTS.cancelPolicy}</p>
      <p className="mt-4">{AR_AGENTS.sellerLine}</p>
    </main>
  );
}
