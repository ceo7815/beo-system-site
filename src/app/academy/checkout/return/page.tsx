import type { Metadata } from "next";
import { ReturnScreen } from "@/components/academy/checkout-screen";

export const metadata: Metadata = { title: "אישור רכישה", robots: { index: false, follow: false } };

export default function ReturnPage() {
  return <ReturnScreen />;
}
