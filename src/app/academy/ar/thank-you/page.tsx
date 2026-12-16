import type { Metadata } from "next";
import { ThankYouScreen } from "@/components/academy/thank-you-screen";

export const metadata: Metadata = { title: "تم فتح الوصول", robots: { index: false, follow: false } };

export default function ArabicThankYouPage() {
  return <ThankYouScreen locale="ar" />;
}
