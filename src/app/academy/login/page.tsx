import type { Metadata } from "next";
import { AuthScreen } from "@/components/academy/auth-screen";

export const metadata: Metadata = { title: "כניסה", robots: { index: false, follow: false } };

export default function LoginPage() {
  return <AuthScreen mode="login" />;
}
