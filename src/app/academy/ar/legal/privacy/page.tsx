import type { Metadata } from "next";
import Link from "next/link";
import { AR_PRIVACY } from "@/lib/academy/ar/privacy";

export const metadata: Metadata = { title: AR_PRIVACY.title, robots: { index: false, follow: false } };

export default function ArabicPrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-semibold">{AR_PRIVACY.title}</h1>
      <p className="mt-3 text-sm text-muted">آخر تحديث: {AR_PRIVACY.updated}</p>
      <div className="mt-8 space-y-8">
        {AR_PRIVACY.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-2xl font-semibold">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-3 leading-8">{paragraph}</p>
            ))}
          </section>
        ))}
      </div>
      <p className="mt-10">
        <Link className="text-brand" href="/academy/ar/legal/terms">شروط الشراء</Link>
      </p>
    </main>
  );
}
