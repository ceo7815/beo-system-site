"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, hasMetaConsent, ils, trackBrowser } from "@/components/academy/client";
import { CourseCover } from "@/components/academy/cover";
import { coverAlt } from "@/lib/academy/cover";
import { aedChargeNote } from "@/lib/academy/money";
import { Skeleton } from "@/components/academy/parts";

type Quote = {
  items: { title: string; unitIls: number }[];
  totalIls: number;
  couponError: string | null;
};

type Offer = {
  title: string;
  coverUrl: string;
  totalIls: number;
  courseSlug: string;
  bundleSlug: string;
};

const included = ["כל השיעורים, התרגילים והבחנים", "גישה ל 12 חודשים מיום הרכישה", "תעודת סיום אחרי הקורס והפרויקט"];

function readAttribution() {
  const params = new URLSearchParams(window.location.search);
  const keys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"] as const;
  const current = Object.fromEntries(keys.map((key) => [key, params.get(key) || ""]));
  if (keys.some((key) => current[key])) sessionStorage.setItem("academy_attr", JSON.stringify(current));
  const saved = sessionStorage.getItem("academy_attr");
  const parsed = saved ? (JSON.parse(saved) as Record<string, string>) : current;
  const cookie = (name: string) => {
    const row = document.cookie.split("; ").find((item) => item.startsWith(`${name}=`));
    return row ? decodeURIComponent(row.slice(name.length + 1)) : "";
  };
  const fbclid = parsed.fbclid || "";
  return {
    utmSource: parsed.utm_source || "",
    utmMedium: parsed.utm_medium || "",
    utmCampaign: parsed.utm_campaign || "",
    utmContent: parsed.utm_content || "",
    utmTerm: parsed.utm_term || "",
    fbclid,
    fbp: cookie("_fbp"),
    fbc: cookie("_fbc") || (fbclid ? `fb.1.${Date.now()}.${fbclid}` : ""),
  };
}

export function CheckoutScreen() {
  const router = useRouter();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [chargeNote, setChargeNote] = useState("");
  const [testOnly, setTestOnly] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const courseSlug = params.get("course") || "";
    const bundleSlug = params.get("bundle") || "";
    Promise.all([
      api<{ courses: { slug: string; title: string; coverUrl: string }[]; bundles: { slug: string; title: string; courseSlugs: string[] }[] }>(
        "/academy/api/catalog",
      ),
      api<{ quote: Quote; charge: { aed: string; minimumAed: string; raised: boolean } | null }>("/academy/api/checkout/quote", {
        courseSlug,
        bundleSlug,
      }),
    ])
      .then(([catalog, quoted]) => {
        if (!quoted.quote.items.length) {
          setError(quoted.quote.couponError || "המוצר לא זמין");
          return;
        }
        const course = catalog.courses.find((item) => item.slug === courseSlug);
        const bundle = catalog.bundles.find((item) => item.slug === bundleSlug);
        const title = quoted.quote.items[0]?.title || course?.title || bundle?.title || "";
        const coverUrl = course?.coverUrl || catalog.courses.find((item) => item.slug === bundle?.courseSlugs[0])?.coverUrl || "";
        setTestOnly(courseSlug === "payment-test");
        if (quoted.charge?.raised) {
          setChargeNote(`Ziina דורשת מינימום ${quoted.charge.minimumAed} דירהם. החיוב בפועל יהיה ${quoted.charge.aed} AED.`);
        }
        setOffer({ title, coverUrl, totalIls: quoted.quote.totalIls, courseSlug, bundleSlug });
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "לא הצלחנו לחשב מחיר"));
  }, []);

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    if (!offer) return;
    setPending(true);
    setError("");
    try {
      const result = await api<{ redirectUrl: string; eventId: string; totalIls: number; orderId: string }>(
        "/academy/api/checkout",
        {
          courseSlug: offer.courseSlug || null,
          bundleSlug: offer.bundleSlug || null,
          name,
          email,
          phone,
          termsAccepted: true,
          marketingOptIn: false,
          metaConsent: hasMetaConsent(),
          installments: 1,
          ...readAttribution(),
          idempotencyKey: `ad-${offer.courseSlug || offer.bundleSlug}-${email.trim().toLowerCase()}`,
        },
      );
      if (offer.courseSlug !== "payment-test") {
        trackBrowser("InitiateCheckout", result.eventId, result.totalIls, [offer.courseSlug || offer.bundleSlug]);
      }
      const target = new URL(result.redirectUrl, window.location.origin);
      if (target.origin === window.location.origin) router.push(`${target.pathname}${target.search}`);
      else window.location.assign(result.redirectUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "התשלום לא נפתח");
      setPending(false);
    }
  }

  if (!offer && !error) {
    return (
      <main className="academy-checkout mx-auto max-w-md space-y-3">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full" />
      </main>
    );
  }

  return (
    <main className="academy-checkout mx-auto max-w-md">
      {offer ? <CourseCover src={offer.coverUrl} alt={coverAlt(offer.title)} /> : null}
      <h1 className="text-2xl font-semibold leading-tight">{offer?.title}</h1>
      <ul className="mt-3 space-y-1 text-sm leading-6">
        {(testOnly ? ["בדיקת חיוב בלבד", "לא נפתח קורס", "אחרי התשלום מגיעים לעמוד האישור"] : included).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {offer ? (
        <>
          <p className="mt-3 text-3xl font-semibold">{ils(offer.totalIls)}</p>
          <p className="text-sm leading-6 text-muted">{chargeNote || aedChargeNote(offer.totalIls)}</p>
        </>
      ) : null}
      <p className="mt-2 text-sm leading-6">החזר מלא בתוך 14 יום, בלי דמי ביטול.</p>
      <form className="mt-4 space-y-2" onSubmit={pay}>
        <input name="name" required minLength={2} autoComplete="name" placeholder="שם מלא" value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-2xl border border-line px-4 py-3" />
        <input name="email" type="email" required autoComplete="email" placeholder="אימייל" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-2xl border border-line px-4 py-3" dir="ltr" />
        <input name="phone" type="tel" required autoComplete="tel" placeholder="טלפון" value={phone} onChange={(event) => setPhone(event.target.value)} className="w-full rounded-2xl border border-line px-4 py-3" dir="ltr" />
        {error ? <p className="text-sm text-brand-hot">{error}</p> : null}
        <button className="academy-btn mt-1 w-full text-lg" type="submit" disabled={pending || !offer}>
          {pending ? "פותחים תשלום" : "לתשלום"}
        </button>
      </form>
    </main>
  );
}

export function TestPayScreen() {
  const router = useRouter();
  const [message, setMessage] = useState("בודקים את ההזמנה");
  const [pending, setPending] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [sig, setSig] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  const [plan, setPlan] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("order") || "";
    const signature = params.get("sig") || "";
    api<{ order: { totalIls: number; status: string; installmentLabel?: string; items: { title: string }[] } }>(`/academy/api/orders/${id}`)
      .then((data) => {
        setOrderId(id);
        setSig(signature);
        setTotal(data.order.totalIls);
        setPlan(data.order.installmentLabel || "");
        setMessage(data.order.status === "paid" ? "התשלום כבר אושר" : "זה תשלום בדיקה. שום כרטיס לא מחויב.");
      })
      .catch((caught) => setMessage(caught instanceof Error ? caught.message : "ההזמנה לא נטענה"));
  }, []);

  async function confirm() {
    setPending(true);
    try {
      await api("/academy/api/webhooks/test", { orderId, sig });
      router.push(`/academy/thank-you?order=${encodeURIComponent(orderId)}`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "האישור נכשל");
      setPending(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg">
      <p className="academy-kicker">בדיקה</p>
      <h1 className="mt-3 text-4xl font-semibold">אישור תשלום בדיקה</h1>
      <p className="mt-4 leading-7">{message}</p>
      {total !== null ? <p className="mt-4 text-2xl font-semibold">{ils(total)}</p> : <Skeleton className="mt-4 h-8 w-32" />}
      {plan ? <p className="mt-2 text-brand-hot">{plan}</p> : null}
      <button className="academy-btn mt-6 w-full" type="button" disabled={pending || !orderId} onClick={confirm}>
        {pending ? "מאשרים" : "אישור תשלום בדיקה"}
      </button>
    </main>
  );
}

export function ReturnScreen() {
  const [state, setState] = useState<"loading" | "paid" | "wait" | "error">("loading");
  const [total, setTotal] = useState(0);
  const [courses, setCourses] = useState<string[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("order") || "";
    if (!id) {
      queueMicrotask(() => setState("error"));
      return;
    }
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      try {
        await api("/academy/api/payments/ziina/confirm", { orderId: id }).catch(() => undefined);
        const data = await api<{ order: { status: string; totalIls: number; courseSlugs: string[]; eventId: string } }>(
          `/academy/api/orders/${id}`,
        );
        if (stopped) return;
        if (data.order.status === "paid") {
          setTotal(data.order.totalIls);
          setCourses(data.order.courseSlugs);
          setState("paid");
          window.clearInterval(timer);
          const key = `academy-purchase-${data.order.eventId}`;
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, "1");
            trackBrowser("Purchase", data.order.eventId, data.order.totalIls, data.order.courseSlugs);
          }
          return;
        }
        setState("wait");
      } catch {
        if (!stopped) setState("error");
      }
    };
    void tick();
    timer = window.setInterval(tick, 2000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  if (state === "loading" || state === "wait") {
    return (
      <main>
        <h1 className="text-4xl font-semibold">ממתינים לאישור</h1>
        <Skeleton className="mt-6 h-24 w-full" />
      </main>
    );
  }
  if (state === "error") {
    return (
      <main>
        <h1 className="text-4xl font-semibold">לא מצאנו את ההזמנה</h1>
        <Link className="academy-btn mt-6" href="/academy/account">
          לאזור האישי
        </Link>
      </main>
    );
  }
  return (
    <main>
      <p className="academy-kicker">שולם</p>
      <h1 className="mt-3 text-4xl font-semibold">הגישה נפתחה</h1>
      <p className="mt-4 leading-7">התשלום על סך {ils(total)} אושר. הקורסים מחכים באזור האישי.</p>
      <ul className="mt-4 space-y-2">
        {courses.map((slug) => (
          <li key={slug}>
            <Link className="text-brand-hot" href={`/academy/learn/${slug}`}>
              {slug}
            </Link>
          </li>
        ))}
      </ul>
      <Link className="academy-btn mt-6" href="/academy/account">
        לאזור האישי
      </Link>
    </main>
  );
}
