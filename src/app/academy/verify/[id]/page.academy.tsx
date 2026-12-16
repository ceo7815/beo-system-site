import type { Metadata } from "next";
import { VerifyView } from "@/components/academy/certificate-view";

export const dynamicParams = true;
export const metadata: Metadata = { title: "אימות תעודה", robots: { index: false, follow: false } };

export function generateStaticParams() {
  return [{ id: "sample" }];
}

export default async function VerifyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VerifyView id={id} />;
}
