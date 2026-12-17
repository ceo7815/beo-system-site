"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ACCESS_LABEL } from "@/lib/academy/access";
import { writeCookieConsent } from "@/lib/cookies";
import { AED_CHARGE_LINE, aedChargeNote, formatIls } from "@/lib/academy/money";
import { PriceTag } from "@/components/academy/parts";

export type ApiUser = { id: string; email: string; name: string; role: "student" | "admin" };

export async function api<T>(path: string, body?: unknown, method?: string): Promise<T> {
  const response = await fetch(path, {
    method: method ?? (body ? "POST" : "GET"),
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || "לא הצלחנו להשלים את הפעולה");
  }
  return data;
}

export function AuthLinks() {
  const [user, setUser] = useState<ApiUser | null | undefined>(undefined);
  const pathname = usePathname();
  useEffect(() => {
    api<{ user: ApiUser | null }>("/academy/api/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => setUser(null));
  }, [pathname]);
  if (user === undefined) return <span className="academy-skel inline-block h-4 w-24" />;
  const arabic = (pathname || "").startsWith("/academy/ar");
  if (!user) {
    return (
      <>
        <Link href={arabic ? "/academy/ar/login" : "/academy/login"}>{arabic ? "دخول" : "כניסה"}</Link>
        {arabic ? null : <Link href="/academy/signup">הרשמה</Link>}
      </>
    );
  }
  return (
    <>
      <Link href={arabic ? "/academy/ar/account" : "/academy/account"}>{arabic ? "دوراتي" : "האזור האישי"}</Link>
      {user.role === "admin" && !arabic ? <Link href="/academy/admin">ניהול</Link> : null}
    </>
  );
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

const CONSENT_KEY = "academy_meta_consent";
const ACADEMY_META_PIXEL_ID = "1538437854869685";

export function hasMetaConsent(): boolean {
  return window.localStorage.getItem(CONSENT_KEY) === "yes";
}

export function AcademyConsent() {
  const pathname = usePathname();
  const arabic = (pathname || "").startsWith("/academy/ar");
  const [choice, setChoice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setChoice(window.localStorage.getItem(CONSENT_KEY));
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  if (!ready || choice) return null;
  function choose(value: "yes" | "no") {
    window.localStorage.setItem(CONSENT_KEY, value);
    writeCookieConsent(
      value === "yes"
        ? { necessary: true, preferences: true, analytics: true, marketing: true }
        : { necessary: true, preferences: false, analytics: false, marketing: false },
    );
    setChoice(value);
    if (value === "yes") window.dispatchEvent(new Event("academy-meta-consent"));
  }
  return (
    <div className="academy-consent" role="dialog" aria-label={arabic ? "ملفات القياس" : "עוגיות ומדידה"}>
      <p>
        {arabic
          ? "ملفات القياس، ومنها بكسل Meta، تعمل بعد الموافقة. ملفات الدخول تبقى."
          : "עוגיות ומדידה, כולל פיקסל של Meta, רק אחרי אישור. עוגיות כניסה נשארות."}
      </p>
      <div className="academy-consent-actions">
        <button className="academy-btn" type="button" onClick={() => choose("yes")}>
          {arabic ? "موافقة" : "אישור"}
        </button>
        <button className="academy-btn secondary" type="button" onClick={() => choose("no")}>
          {arabic ? "رفض" : "בלי מדידה"}
        </button>
      </div>
    </div>
  );
}

function loadPixel(pixelId: string) {
  if (!window.fbq) {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
    const fbq = (...args: unknown[]) => {
      (fbq as unknown as { queue: unknown[] }).queue.push(args);
    };
    (fbq as unknown as { queue: unknown[] }).queue = [];
    window.fbq = fbq;
  }
  window.fbq("init", pixelId);
}

let lastPageView = "";
let lastViewContent = "";

export function MetaPixel() {
  const pathname = usePathname();
  useEffect(() => {
    const send = () => {
      if (!hasMetaConsent()) return;
      const key = `PageView:${window.location.pathname}`;
      if (lastPageView === key) return;
      lastPageView = key;
      loadPixel(ACADEMY_META_PIXEL_ID);
      window.fbq?.("track", "PageView", {}, { eventID: crypto.randomUUID() });
    };
    send();
    window.addEventListener("academy-meta-consent", send);
    return () => window.removeEventListener("academy-meta-consent", send);
  }, [pathname]);
  return null;
}

export function TrackView({
  contentId,
  contentName,
  value,
  currency = "ILS",
}: {
  contentId: string;
  contentName: string;
  value: number;
  currency?: "ILS" | "AED";
}) {
  useEffect(() => {
    const send = () => {
      if (!hasMetaConsent()) return;
      const key = `ViewContent:${contentId}:${currency}:${value}`;
      if (lastViewContent === key) return;
      lastViewContent = key;
      loadPixel(ACADEMY_META_PIXEL_ID);
      const payload = { content_ids: [contentId], content_name: contentName, content_type: "product", value, currency };
      window.fbq?.("track", "ViewContent", payload, { eventID: crypto.randomUUID() });
    };
    send();
    window.addEventListener("academy-meta-consent", send);
    return () => window.removeEventListener("academy-meta-consent", send);
  }, [contentId, contentName, currency, value]);
  return null;
}

export function trackBrowser(
  name: "InitiateCheckout" | "Purchase",
  eventId: string,
  value: number,
  contentIds: string[],
  currency: "ILS" | "AED" = "ILS",
) {
  if (!hasMetaConsent() || !eventId) return;
  loadPixel(ACADEMY_META_PIXEL_ID);
  window.fbq?.("track", name, { value, currency, content_ids: contentIds, content_type: "product" }, { eventID: eventId });
}

type Catalog = {
  courses: { slug: string; priceIls: number; compareAtIls: number | null }[];
};

let catalogPromise: Promise<Catalog> | null = null;

export function LivePrice({
  slug,
  priceIls,
  compareAtIls,
  size = "md",
}: {
  slug: string;
  priceIls: number;
  compareAtIls: number | null;
  size?: "md" | "lg";
}) {
  const [price, setPrice] = useState({ priceIls, compareAtIls });
  useEffect(() => {
    if (!catalogPromise) {
      catalogPromise = fetch("/academy/api/catalog", { signal: AbortSignal.timeout(12000) })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .catch(() => ({ courses: [] }));
    }
    void catalogPromise.then((catalog) => {
      const match = catalog.courses?.find((course) => course.slug === slug);
      if (match) setPrice({ priceIls: match.priceIls, compareAtIls: match.compareAtIls });
    });
  }, [slug]);
  return (
    <div>
      <PriceTag priceIls={price.priceIls} compareAtIls={price.compareAtIls} size={size} />
      <p className="mt-1 text-sm leading-6 text-muted">{AED_CHARGE_LINE}</p>
    </div>
  );
}

export function ils(amount: number) {
  return formatIls(amount);
}

export function ChargeNote({ slug, priceIls }: { slug: string; priceIls: number }) {
  const [amount, setAmount] = useState(priceIls);
  useEffect(() => {
    if (!catalogPromise) {
      catalogPromise = fetch("/academy/api/catalog", { signal: AbortSignal.timeout(12000) })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .catch(() => ({ courses: [] }));
    }
    void catalogPromise.then((catalog) => {
      const match = catalog.courses?.find((course) => course.slug === slug);
      if (match) setAmount(match.priceIls);
    });
  }, [slug]);
  return (
    <>
      <p className="mt-2 text-sm leading-6 text-muted">{aedChargeNote(amount)}</p>
      <p className="mt-1 text-sm leading-6 text-muted">{ACCESS_LABEL}</p>
    </>
  );
}
