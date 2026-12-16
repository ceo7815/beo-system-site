import type { ReactNode } from "react";
import { AcademyFrame } from "@/components/academy/frame";
import { AcademyConsent, MetaPixel } from "@/components/academy/client";
import "./academy.css";

export default function AcademyLayout({ children }: { children: ReactNode }) {
  return (
    <div className="academy-root">
      <MetaPixel />
      <AcademyConsent />
      <AcademyFrame>{children}</AcademyFrame>
    </div>
  );
}
