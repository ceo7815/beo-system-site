import type { Metadata } from "next";
import { AccessLink } from "@/components/academy/access-link";

export const metadata: Metadata = { title: "כניסה", robots: { index: false, follow: false } };

export default function MagicPage() {
  return <AccessLink purpose="login" />;
}
