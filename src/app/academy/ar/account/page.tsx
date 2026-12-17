import type { Metadata } from "next";
import { ArAccount } from "@/components/academy/ar/account";

export const metadata: Metadata = { title: "دوراتي", robots: { index: false, follow: false } };

export default function ArabicAccountPage() {
  return <ArAccount />;
}
