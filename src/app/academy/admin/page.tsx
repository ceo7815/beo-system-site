import type { Metadata } from "next";
import { AdminScreen } from "@/components/academy/admin-screen";

export const metadata: Metadata = { title: "ניהול האקדמיה", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminScreen />;
}
