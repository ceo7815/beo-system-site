import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
    description: `${page.title} של אקדמיית Beo.`,
    path: `/academy/legal/${page.slug}`,
  });
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const page = getLegalDoc(doc);
  if (!page) notFound();
  return (
    <main className="mx-auto max-w-3xl">
      <p className="academy-kicker">מסמך</p>
      <h1 className="mt-3 text-4xl font-semibold">{page.title}</h1>
      <p className="mt-3 text-sm text-muted">עודכן לאחרונה: {page.updated}</p>
      <div className="mt-8 space-y-8">
        {page.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-2xl font-semibold">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-3 leading-8">
                <RichText text={paragraph} />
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

function RichText({ text }: { text: string }) {
  const chunks = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  return chunks.map((chunk, index) => {
    const match = chunk.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (!match) return <span key={index}>{chunk}</span>;
    const href = match[2];
    if (href.startsWith("/")) {
      return (
        <Link key={index} className="text-brand-hot" href={href}>
          {match[1]}
        </Link>
      );
    }
    if (href.startsWith("mailto:")) {
      return (
        <a key={index} className="text-brand-hot" href={href}>
          {match[1]}
        </a>
      );
    }
    return <span key={index}>{match[1]}</span>;
  });
}
