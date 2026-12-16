"use client";

import { usePathname } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { organizationGraph } from "@/lib/seo";

export function SiteJsonLd() {
  if ((usePathname() || "").startsWith("/academy/ar")) return null;
  return <JsonLd data={organizationGraph()} />;
}
