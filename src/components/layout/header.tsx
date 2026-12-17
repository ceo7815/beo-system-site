"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/components/brand/logo-mark";
import { LOGO_HEADER_SIZES } from "@/lib/logo-mark";
import { site } from "@/lib/site";
import { ACADEMY_WHATSAPP_HREF } from "@/lib/academy/contact";
import { LangToggle } from "@/components/layout/lang-toggle";
import { TalkButton } from "@/components/layout/talk-button";
import { SocialRail } from "@/components/layout/social-rail";
import { HudMenu } from "@/components/layout/hud-menu";
import { ScrollProgress } from "@/components/layout/scroll-progress";

export function Header() {
  const path = usePathname() || "";
  const arabic = path.startsWith("/academy/ar");
  const academy = path.startsWith("/academy");
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-50">
        <ScrollProgress />
        <div className="hud-chrome relative z-20 flex items-start justify-between px-5 pt-3 md:px-8 md:pt-4 pointer-events-none">
          <Link
            href="/"
            prefetch={false}
            aria-label={arabic ? site.nameEn : `${site.nameEn} — ${site.nameHe}`}
            className="hud-logo pointer-events-auto shrink-0"
          >
            <LogoMark
              alt={arabic ? site.nameEn : `${site.nameEn} — ${site.nameHe}`}
              sizes={LOGO_HEADER_SIZES}
              width={320}
              height={320}
              priority
              className="h-24 w-24 object-contain md:h-52 md:w-52 lg:h-64 lg:w-64"
            />
          </Link>
          <div className="hud-slate pointer-events-auto">
            <TalkButton label={arabic ? "واتساب" : undefined} href={academy ? ACADEMY_WHATSAPP_HREF : undefined} />
            <LangToggle />
            <HudMenu />
          </div>
        </div>
      </div>
      <SocialRail />
    </>
  );
}
