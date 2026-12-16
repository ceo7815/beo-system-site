import type { Metadata } from "next";
import { ArThanks } from "@/components/academy/ar/thanks";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

export const metadata: Metadata = { title: AR_AGENTS.thanksTitle, robots: { index: false, follow: false } };

export default function ArabicThankYouPage() {
  return <ArThanks />;
}
