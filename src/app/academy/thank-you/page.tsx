import type { Metadata } from "next";
import { ThankYouScreen } from "@/components/academy/thank-you-screen";

export const metadata: Metadata = { title: "הגישה נפתחה", robots: { index: false, follow: false } };

export default function ThankYouPage() {
  return <ThankYouScreen />;
}
