import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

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

export default function ArabicAcademyLayout({ children }: { children: ReactNode }) {
  return children;
}
