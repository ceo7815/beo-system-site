import type { ReactNode } from "react";
import { Noto_Sans_Arabic } from "next/font/google";
import Link from "next/link";

const arabic = Noto_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export default function ArabicAcademyLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="ar" dir="rtl" className={`${arabic.className} academy-ar`}>
      <nav className="academy-nav" aria-label="الأكاديمية">
        <Link href="/academy/ar/courses/ai-agents" className="academy-mark" aria-label="Beo Systems">
          Beo
        </Link>
        <Link href="/academy/ar/courses/ai-agents">الدورة</Link>
        <Link href="/academy/ar/login">دخول</Link>
      </nav>
      {children}
    </div>
  );
}
