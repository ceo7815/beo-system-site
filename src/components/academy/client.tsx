"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { formatIls } from "@/lib/academy/money";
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
  if (!user) {
    return (
      <>
        <Link href="/academy/login">כניסה</Link>
        <Link href="/academy/signup">הרשמה</Link>
      </>
    );
  }
  return (
    <>
      <Link href="/academy/account">האזור האישי</Link>
      {user.role === "admin" ? <Link href="/academy/admin">ניהול</Link> : null}
    </>
  );
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

export function MetaPixel() {
  const pixelId = process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID || "";
  useEffect(() => {
    if (!pixelId) return;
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
    const eventId = crypto.randomUUID();
    window.fbq("track", "PageView", {}, { eventID: eventId });
    void api("/academy/api/meta", {
      eventName: "PageView",
      eventId,
      eventSourceUrl: window.location.href,
    }).catch(() => undefined);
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
    }).catch(() => undefined);
  }, [contentId, contentName, pixelId, value]);
  return null;
}

export function trackBrowser(name: "InitiateCheckout" | "Purchase", eventId: string, value: number, contentIds: string[]) {
  const pixelId = process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID || "";
  if (!pixelId) return;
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
