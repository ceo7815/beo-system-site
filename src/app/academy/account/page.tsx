import type { Metadata } from "next";
import { AccountScreen } from "@/components/academy/account-screen";

export const metadata: Metadata = { title: "האזור האישי", robots: { index: false, follow: false } };

export default function AccountPage() {
  return <AccountScreen />;
}
