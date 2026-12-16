"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AuthLinks } from "@/components/academy/client";
import { LogoMark } from "@/components/brand/logo-mark";

export function AcademyFrame({ children }: { children: ReactNode }) {
  if ((usePathname() || "").startsWith("/academy/ar")) return children;
  return (
    <div className="academy-frame">
      <nav className="academy-nav" aria-label="אקדמיה">
        <Link href="/academy" className="academy-mark" aria-label="Beo Systems">
          <LogoMark alt="" sizes="52px" width={120} height={120} />
        </Link>
        <Link href="/academy">אקדמיית ביו</Link>
        <Link href="/academy#courses">קורסים</Link>
        <Link href="/academy#bundles">חבילות</Link>
        <AuthLinks />
      </nav>
      {children}
      <footer className="academy-foot">
        <p>Beo Systems L.L.C</p>
        <p className="mt-2 flex flex-wrap gap-4">
          <Link href="/academy/legal/terms">תנאי רכישה</Link>
          <Link href="/academy/legal/refund">ביטול והחזר</Link>
          <Link href="/academy/legal/privacy">פרטיות</Link>
        </p>
      </footer>
    </div>
  );
}
