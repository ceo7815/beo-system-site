import type { ReactNode } from "react";
import { AcademyShell } from "@/components/academy/academy-shell";
import "./academy.css";

export default function AcademyLayout({ children }: { children: ReactNode }) {
  return <AcademyShell>{children}</AcademyShell>;
}
