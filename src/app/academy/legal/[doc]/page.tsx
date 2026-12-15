import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LawyerNote } from "@/components/academy/lawyer-note";
import { getLegalDoc, legalDocs } from "@/lib/academy/legal-copy";
import { pageMetadata } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return legalDocs.map((doc) => ({ doc: doc.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }): Promise<Metadata> {
  const { doc } = await params;
  const page = getLegalDoc(doc);
  if (!page) return {};
  return pageMetadata({
    title: page.title,
    description: `${page.title} של אקדמיית ביו סיסטם.`,
    path: `/academy/legal/${page.slug}`,
  });
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const page = getLegalDoc(doc);
  if (!page) notFound();
  return (
    <main className="mx-auto max-w-3xl">
      <LawyerNote />
      <p className="academy-kicker">מסמך</p>
      <h1 className="mt-3 text-4xl font-semibold">{page.title}</h1>
      <div className="mt-8 space-y-8">
        {page.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-2xl font-semibold">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-3 leading-8">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
      <p className="mt-10">
        <Link className="text-brand-hot" href="/academy">
          חזרה לאקדמיה
        </Link>
      </p>
    </main>
  );
}
