import Link from "next/link";
import type { ReactNode } from "react";
import { AuthLinks } from "@/components/academy/client";

export function AcademyFrame({ children }: { children: ReactNode }) {
  return (
    <div className="academy-frame">
      <nav className="academy-nav" aria-label="אקדמיה">
        <Link href="/academy">אקדמיית ביו</Link>
        <Link href="/academy#courses">קורסים</Link>
        <Link href="/academy#bundles">חבילות</Link>
        <AuthLinks />
      </nav>
      {children}
    </div>
  );
}
