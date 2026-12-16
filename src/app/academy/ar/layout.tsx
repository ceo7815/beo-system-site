import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Noto_Sans_Arabic } from "next/font/google";
import Link from "next/link";
import { AR_AGENTS } from "@/lib/academy/ar/copy";
import { site } from "@/lib/site";
import { arWhatsAppHref, arWhatsAppLabel } from "@/lib/academy/ar/contact";

export const metadata: Metadata = {
  title: { default: `${AR_AGENTS.headline} | Beo Systems`, template: "%s | Beo Systems" },
  description: AR_AGENTS.subline,
  keywords: ["Beo Systems", "واتساب"],
  openGraph: {
    title: AR_AGENTS.headline,
    description: AR_AGENTS.subline,
    locale: "ar_SA",
    siteName: "Beo Systems",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: AR_AGENTS.headline,
    description: AR_AGENTS.subline,
  },
};

const arabic = Noto_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export default function ArabicAcademyLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="ar" dir="rtl" className={`${arabic.className} academy-ar`}>
      <div className="academy-frame">
      <nav className="academy-nav" aria-label="الأكاديمية">
        <Link href="/academy/ar/courses/ai-agents" className="academy-mark" aria-label="Beo Systems">
          Beo
        </Link>
        <Link href="/academy/ar/courses/ai-agents">الدورة</Link>
        <Link href="/academy/ar/account">دوراتي</Link>
        <Link href="/academy/ar/login">دخول</Link>
      </nav>
      {children}
      <footer className="academy-foot">
        <p>{AR_AGENTS.sellerLine}</p>
        <p>{site.email}</p>
        <p><a href={arWhatsAppHref()} dir="ltr">{arWhatsAppLabel()}</a></p>
        <p className="mt-3 max-w-3xl leading-7">{AR_AGENTS.cancelPolicy}</p>
        <p className="mt-2 flex flex-wrap gap-4">
          <Link href="/academy/ar/legal/terms">{AR_AGENTS.termsTitle}</Link>
          <Link href="/academy/ar/legal/privacy">{AR_AGENTS.privacyTitle}</Link>
        </p>
      </footer>
      </div>
    </div>
  );
}
