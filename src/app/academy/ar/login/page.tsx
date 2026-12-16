import type { Metadata } from "next";
import { AuthScreen } from "@/components/academy/auth-screen";

export const metadata: Metadata = { title: "دخول", robots: { index: false, follow: false } };

export default function ArabicLoginPage() {
  return <AuthScreen mode="login" locale="ar" />;
}
