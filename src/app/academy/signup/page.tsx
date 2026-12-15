import type { Metadata } from "next";
import { AuthScreen } from "@/components/academy/auth-screen";

export const metadata: Metadata = { title: "הרשמה", robots: { index: false, follow: false } };

export default function SignupPage() {
  return <AuthScreen mode="signup" />;
}
