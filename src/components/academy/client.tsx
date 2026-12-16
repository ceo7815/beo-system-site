"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ACCESS_LABEL } from "@/lib/academy/access";
import { aedChargeNote, formatIls } from "@/lib/academy/money";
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

export function hasMetaConsent(): boolean {
  return window.localStorage.getItem(CONSENT_KEY) === "yes";
}

export function AcademyConsent() {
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
    setChoice(value);
    if (value === "yes") window.dispatchEvent(new Event("academy-meta-consent"));
  }
  return (
    <div className="academy-consent" role="dialog" aria-label="עוגיות מדידה">
      <p className="leading-7">
        עוגיות מדידה, כמו פיקסל של Meta, יופעלו רק אם תאשרו. עוגיות ההתחברות נחוצות ואינן תלויות בבחירה הזו.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <button className="academy-btn" type="button" onClick={() => choose("yes")}>
          אישור מדידה
        </button>
        <button className="academy-btn secondary" type="button" onClick={() => choose("no")}>
          בלי מדידה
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

export function MetaPixel() {
  const pixelId = process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID || "";
  useEffect(() => {
    if (!pixelId) return;
    const send = () => {
      if (!hasMetaConsent()) return;
      loadPixel(pixelId);
      const eventId = crypto.randomUUID();
      window.fbq?.("track", "PageView", {}, { eventID: eventId });
      void api("/academy/api/meta", {
        eventName: "PageView",
        eventId,
        eventSourceUrl: window.location.href,
        consent: true,
      }).catch(() => undefined);
    };
    send();
    window.addEventListener("academy-meta-consent", send);
    return () => window.removeEventListener("academy-meta-consent", send);
  }, [pixelId]);
  return null;
}

export function TrackView({
  contentId,
  contentName,
  value,
}: {
  contentId: string;
  contentName: string;
  value: number;
}) {
  const pixelId = process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID || "";
  useEffect(() => {
    if (!pixelId) return;
    const send = () => {
      if (!hasMetaConsent()) return;
      const eventId = crypto.randomUUID();
      const payload = { content_ids: [contentId], content_name: contentName, content_type: "product", value, currency: "ILS" };
      window.fbq?.("track", "ViewContent", payload, { eventID: eventId });
      void api("/academy/api/meta", {
        eventName: "ViewContent",
        eventId,
        eventSourceUrl: window.location.href,
        value,
        contentIds: [contentId],
        contentName,
        consent: true,
      }).catch(() => undefined);
    };
    send();
    window.addEventListener("academy-meta-consent", send);
    return () => window.removeEventListener("academy-meta-consent", send);
  }, [contentId, contentName, pixelId, value]);
  return null;
}

export function trackBrowser(name: "InitiateCheckout" | "Purchase", eventId: string, value: number, contentIds: string[]) {
  const pixelId = process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID || "";
  if (!pixelId || !hasMetaConsent()) return;
  window.fbq?.("track", name, { value, currency: "ILS", content_ids: contentIds }, { eventID: eventId });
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
  return <PriceTag priceIls={price.priceIls} compareAtIls={price.compareAtIls} size={size} />;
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
