import type { Metadata } from "next";
import { AccessLink } from "@/components/academy/access-link";

export const metadata: Metadata = { title: "בחירת סיסמה", robots: { index: false, follow: false } };

export default function SetPasswordPage() {
  return <AccessLink purpose="password" />;
}
