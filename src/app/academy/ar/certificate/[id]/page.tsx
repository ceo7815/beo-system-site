import type { Metadata } from "next";
import { ArCertificate } from "@/components/academy/ar/certificate";

export const dynamicParams = false;
export const metadata: Metadata = { title: "شهادة إتمام", robots: { index: false, follow: false } };

export function generateStaticParams() {
  return [{ id: "sample" }];
}

export default async function ArabicCertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ArCertificate id={id} />;
}
