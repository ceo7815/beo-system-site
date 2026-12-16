"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Noto_Sans_Arabic } from "next/font/google";
import { usePathname } from "next/navigation";
import { AuthLinks } from "@/components/academy/client";
import { LogoMark } from "@/components/brand/logo-mark";
import { ArWhatsAppLink } from "@/components/academy/ar/policy";
import { AR_AGENTS } from "@/lib/academy/ar/copy";

const arabicFont = Noto_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "600", "700"], display: "swap" });

export function AcademyFrame({ children }: { children: ReactNode }) {
  const arabic = (usePathname() || "").startsWith("/academy/ar");
  return (
    <div className={arabic ? `${arabicFont.className} academy-frame academy-ar` : "academy-frame"} lang={arabic ? "ar" : undefined} dir={arabic ? "rtl" : undefined}>
      <nav className="academy-nav" aria-label={arabic ? "الأكاديمية" : "אקדמיה"}>
        <Link href={arabic ? "/academy/ar/courses/ai-agents" : "/academy"} className="academy-mark" aria-label="Beo Systems">
          <LogoMark alt="" sizes="52px" width={120} height={120} />
        </Link>
        <Link href={arabic ? "/academy/ar/courses/ai-agents" : "/academy"}>{arabic ? "أكاديمية بيو" : "אקדמיית ביו"}</Link>
        <Link href={arabic ? "/academy/ar/courses/ai-agents" : "/academy#courses"}>{arabic ? "الدورة" : "קורסים"}</Link>
        {arabic ? null : <Link href="/academy#bundles">חבילות</Link>}
        <AuthLinks />
      </nav>
      {children}
      <footer className="academy-foot">
        <p>Beo Systems L.L.C</p>
        {arabic ? (
          <>
            <p className="mt-2 max-w-3xl leading-7">{AR_AGENTS.cancelPolicy}</p>
            <p className="mt-2">
              <ArWhatsAppLink />
            </p>
          </>
        ) : null}
        <p className="mt-2 flex flex-wrap gap-4">
          <Link href={arabic ? "/academy/ar/legal/terms" : "/academy/legal/terms"}>{arabic ? "شروط الشراء" : "תנאי רכישה"}</Link>
          {arabic ? null : <Link href="/academy/legal/refund">ביטול והחזר</Link>}
          <Link href={arabic ? "/academy/ar/legal/privacy" : "/academy/legal/privacy"}>{arabic ? "الخصوصية" : "פרטיות"}</Link>
        </p>
      </footer>
    </div>
  );
}
