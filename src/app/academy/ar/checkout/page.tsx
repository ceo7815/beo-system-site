import type { Metadata } from "next";
import { ArCheckout } from "@/components/academy/ar/checkout";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

export const metadata: Metadata = { title: AR_AGENTS.checkoutTitle, robots: { index: false, follow: false } };

export default function ArabicCheckoutPage() {
  return <ArCheckout />;
}
