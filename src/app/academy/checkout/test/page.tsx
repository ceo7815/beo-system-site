import type { Metadata } from "next";
import { TestPayScreen } from "@/components/academy/checkout-screen";

export const metadata: Metadata = { title: "תשלום בדיקה", robots: { index: false, follow: false } };

export default function TestPayPage() {
  return <TestPayScreen />;
}
