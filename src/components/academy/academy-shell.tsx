"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AcademyFrame } from "@/components/academy/frame";
import { AcademyConsent, MetaPixel } from "@/components/academy/client";

export function AcademyShell({ children }: { children: ReactNode }) {
  const arabic = (usePathname() || "").startsWith("/academy/ar");
  return (
    <div className="academy-root">
      <MetaPixel />
      {arabic ? null : <AcademyConsent />}
      {arabic ? children : <AcademyFrame>{children}</AcademyFrame>}
    </div>
  );
}
