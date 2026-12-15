import type { Metadata } from "next";
import { CertificateView } from "@/components/academy/certificate-view";

export const dynamicParams = true;
export const metadata: Metadata = { title: "תעודת סיום", robots: { index: false, follow: false } };

export function generateStaticParams() {
  return [{ id: "sample" }];
}

export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CertificateView id={id} />;
}
