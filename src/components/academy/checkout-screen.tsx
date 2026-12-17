"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, hasMetaConsent, ils, trackBrowser } from "@/components/academy/client";
import { BundleCover, CourseCover } from "@/components/academy/cover";
import { GuaranteeMark } from "@/components/academy/guarantee";
import { coverAlt } from "@/lib/academy/cover";
import { ACADEMY_CONTACT_EMAIL, ACADEMY_SELLER, defaultBundles } from "@/lib/academy/defaults";
import { aedChargeNote } from "@/lib/academy/money";
import { Skeleton } from "@/components/academy/parts";

type Quote = {
  items: { title: string; unitIls: number }[];
  totalIls: number;
  couponError: string | null;
};

type Offer = {
  title: string;
  promise: string;
  coverUrl: string;
  covers: { slug: string; title: string; coverUrl: string }[];
  lessons: number;
  minutes: number;
  totalIls: number;
  courseSlug: string;
  bundleSlug: string;
  upsell: boolean;
};

const COVER = "https://pub-10424f85937e411287a26bff5d2366e5.r2.dev/covers";

const STATIC_COURSES: Record<string, { title: string; priceIls: number; lessons: number; minutes: number; promise: string }> = {
  "chatgpt-from-zero": { title: "ChatGPT ובינה מלאכותית מאפס", priceIls: 297, lessons: 24, minutes: 315, promise: "לומדים להשתמש ב־ChatGPT ולחסוך שעות עבודה בשבוע. מאפס, בעברית" },
  "ai-for-business": { title: "AI לעסקים ואוטומציות", priceIls: 697, lessons: 24, minutes: 319, promise: "לומדים להכניס AI לעסק ולחסוך שעות על פניות ומעקב" },
  "ai-agents": { title: "בניית סוכני AI", priceIls: 897, lessons: 24, minutes: 328, promise: "סוכן AI שקורא פניות בוואטסאפ, ממיין ופותח משימה, ואתם מאשרים" },
  "ai-images": { title: "יצירת תמונות ועיצוב באמצעות AI", priceIls: 397, lessons: 24, minutes: 312, promise: "לומדים לייצר תמונות לעסק בלי מעצב בכל פוסט" },
  "ai-video": { title: "יצירת סרטונים באמצעות AI", priceIls: 497, lessons: 24, minutes: 320, promise: "לומדים להפיק סרטון עסקי קצר בלי צוות הפקה" },
  "vibe-coding": { title: "Vibe Coding: בניית אתרים ואפליקציות בעזרת AI", priceIls: 997, lessons: 24, minutes: 315, promise: "לומדים לבנות דף או כלי קטן עם AI, ולבדוק לפני פרסום" },
};

const CHECKLIST = [
  "כל השיעורים והתרגילים",
  "12 חודשים של גישה",
  "תעודת סיום",
  "החזר מלא בתוך 14 יום, בלי דמי ביטול",
];

type FieldErrors = { name?: string; email?: string; phone?: string };

function phoneOk(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15;
}

function emailOk(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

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

function staticOffer(courseSlug: string, bundleSlug: string, upsell: boolean): Offer | null {
  if (bundleSlug) {
    const bundle = defaultBundles.find((item) => item.slug === bundleSlug && item.active);
    if (!bundle) return null;
    const included = bundle.courseSlugs.map((slug) => STATIC_COURSES[slug]).filter(Boolean);
    return {
      title: bundle.title,
      promise: bundle.description,
      coverUrl: included[0] ? `${COVER}/${bundle.courseSlugs[0]}.webp` : "",
      covers: included.map((course, index) => ({
        slug: bundle.courseSlugs[index],
        title: course.title,
        coverUrl: `${COVER}/${bundle.courseSlugs[index]}.webp`,
      })),
      lessons: included.reduce((sum, course) => sum + course.lessons, 0),
      minutes: included.reduce((sum, course) => sum + course.minutes, 0),
      totalIls: bundle.priceIls,
      courseSlug: "",
      bundleSlug,
      upsell,
    };
  }
  const course = STATIC_COURSES[courseSlug];
  if (!course) return null;
  return {
    title: course.title,
    promise: course.promise,
    coverUrl: `${COVER}/${courseSlug}.webp`,
    covers: [],
    lessons: course.lessons,
    minutes: course.minutes,
    totalIls: course.priceIls,
    courseSlug,
    bundleSlug: "",
    upsell,
  };
}

export function CheckoutScreen() {
  const router = useRouter();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [fields, setFields] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState(false);
  const [chargeNote, setChargeNote] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const courseSlug = params.get("course") || "";
    const bundleSlug = params.get("bundle") || "";
    const upsell = params.get("upsell") === "1";
    const local = staticOffer(courseSlug, bundleSlug, upsell);
    queueMicrotask(() => {
      if (local) setOffer(local);
      setReady(true);
    });
    api<{ quote: Quote; charge: { aed: string; minimumAed: string; raised: boolean } | null }>("/academy/api/checkout/quote", {
      courseSlug,
      bundleSlug,
      upsell,
    })
      .then((quoted) => {
        if (!quoted.quote.items.length) return;
        const title = quoted.quote.items[0]?.title || "";
        setOffer((current) =>
          current
            ? { ...current, title: title || current.title, totalIls: quoted.quote.totalIls }
            : {
                title,
                promise: courseSlug === "payment-test" ? "בדיקת חיוב בלבד. לא נפתח קורס." : "",
                coverUrl: "",
                covers: [],
                lessons: 0,
                minutes: 0,
                totalIls: quoted.quote.totalIls,
                courseSlug,
                bundleSlug,
                upsell,
              },
        );
        if (quoted.charge?.raised) {
          setChargeNote(`Ziina דורשת מינימום ${quoted.charge.minimumAed} דירהם. החיוב בפועל יהיה ${quoted.charge.aed} AED.`);
        }
      })
      .catch(() => {
        if (local) setPreview(true);
      });
  }, []);

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (name.trim().length < 2) next.name = "כתבו שם מלא";
    if (!emailOk(email.trim())) next.email = "האימייל לא תקין";
    if (!phoneOk(phone)) next.phone = "מספר לא תקין. ישראל 05X, או איחוד האמירויות +971";
    return next;
  }

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    if (!offer || preview) return;
    const next = validate();
    setFields(next);
    if (Object.keys(next).length) return;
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
          upsell: offer.upsell,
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
      setError(caught instanceof Error ? caught.message : "התשלום לא נפתח. אפשר לנסות שוב.");
      setPending(false);
    }
  }

  if (!ready) {
    return (
      <main className="academy-checkout mx-auto max-w-5xl space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-40 w-full" />
      </main>
    );
  }

  return (
    <main className="academy-checkout mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="order-1 lg:order-2">
        {offer?.covers.length ? (
          <BundleCover covers={offer.covers} />
        ) : offer ? (
          <CourseCover src={offer.coverUrl} alt={coverAlt(offer.title)} />
        ) : null}
        <article className="academy-card">
          <h2 className="text-2xl font-semibold leading-tight">{offer?.title || "המוצר לא נמצא"}</h2>
          {offer ? <p className="mt-2 leading-7">{offer.promise}</p> : null}
          {offer ? (
            <p className="mt-2 text-sm text-muted">
              {offer.lessons} שיעורים · {offer.minutes} דקות
            </p>
          ) : null}
          {offer?.covers.length ? (
            <ul className="mt-3 space-y-1 text-sm leading-6">
              {offer.covers.map((course) => (
                <li key={course.slug}>{course.title}</li>
              ))}
            </ul>
          ) : null}
          {offer ? <p className="mt-4 text-4xl font-semibold">{ils(offer.totalIls)}</p> : null}
          {offer ? <p className="mt-1 text-xs leading-5 text-muted">{chargeNote || aedChargeNote(offer.totalIls)}</p> : null}
          <GuaranteeMark />
        </article>
      </section>

      <section className="order-2 lg:order-1">
        <p className="text-sm text-muted">פרטים · תשלום · גישה</p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight">כמעט סיימת, עוד צעד אחד</h1>
        <ul className="mt-5 space-y-2">
          {CHECKLIST.map((item) => (
            <li key={item} className="flex items-start gap-2 leading-7">
              <span aria-hidden className="mt-1 text-brand">✓</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <form className="academy-card mt-5 space-y-3" onSubmit={pay} noValidate>
          <label className="block text-sm font-semibold">
            שם מלא
            <input name="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" />
            {fields.name ? <span className="mt-1 block font-normal text-red-700">{fields.name}</span> : null}
          </label>
          <label className="block text-sm font-semibold">
            אימייל
            <input name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
            {fields.email ? <span className="mt-1 block font-normal text-red-700">{fields.email}</span> : null}
          </label>
          <label className="block text-sm font-semibold">
            טלפון
            <input name="phone" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className="mt-1 w-full rounded-2xl border border-line px-4 py-3 font-normal" dir="ltr" />
            <span className="mt-1 block font-normal text-xs text-muted">ישראל 05X, או איחוד האמירויות +971</span>
            {fields.phone ? <span className="mt-1 block font-normal text-red-700">{fields.phone}</span> : null}
          </label>
          {error ? (
            <div className="academy-alert" role="alert">
              <p>{error}</p>
              <button type="button" className="mt-2 underline" onClick={() => setError("")}>
                סגירה וניסיון נוסף
              </button>
            </div>
          ) : null}
          {preview ? <p className="text-sm leading-6 text-muted">תצוגה מקדימה, התשלום פעיל רק באתר החי</p> : null}
          <GuaranteeMark />
          <button className="academy-btn w-full text-lg" type="submit" disabled={pending || !offer || preview}>
            {pending ? "פותחים תשלום" : `לתשלום מאובטח · ${offer ? ils(offer.totalIls) : ""}`}
          </button>
          <p className="text-xs leading-5 text-muted">🔒 תשלום מאובטח דרך Ziina · Apple Pay · Visa · Mastercard</p>
          <p className="text-xs leading-5 text-muted">החזר מלא בתוך 14 יום, בלי דמי ביטול. המוכרת: {ACADEMY_SELLER}.</p>
          <p className="text-xs leading-5">
            <Link href="/academy/legal/terms">תנאי רכישה</Link>
            {" · "}
            <Link href="/academy/legal/privacy">פרטיות</Link>
          </p>
        </form>
        <section className="mt-6 space-y-2">
          {[
            ["מתי נפתחת הגישה?", "מיד אחרי שהתשלום מאושר. נכנסים לשיעור הראשון מהעמוד הבא."],
            ["איך מקבלים החזר?", "בתוך 14 יום מהרכישה, בלי דמי ביטול. כותבים מאזור האישי או אל " + ACADEMY_CONTACT_EMAIL + "."],
            ["למה החיוב בדירהם?", "Ziina מחייבת במטבע של איחוד האמירויות. המחיר שאתם רואים נשאר בשקלים."],
          ].map(([q, a]) => (
            <details key={q} className="academy-card">
              <summary className="cursor-pointer font-semibold">{q}</summary>
              <p className="mt-2 leading-7 text-muted">{a}</p>
            </details>
          ))}
          <p className="text-sm text-muted">צריך עזרה? {ACADEMY_CONTACT_EMAIL}</p>
        </section>
      </section>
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
        const data = await api<{ order: { id: string; status: string; totalIls: number; totalAed?: number | null; currency?: "ILS" | "AED"; courseSlugs: string[] } }>(
          `/academy/api/orders/${id}`,
        );
        if (stopped) return;
        if (data.order.status === "paid") {
          setTotal(data.order.totalIls);
          setCourses(data.order.courseSlugs);
          setState("paid");
          window.clearInterval(timer);
          const key = `academy-purchase-${data.order.id}`;
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, "1");
            const currency = data.order.currency === "AED" ? "AED" : "ILS";
            const value = currency === "AED" ? data.order.totalAed ?? 519 : data.order.totalIls;
            trackBrowser("Purchase", data.order.id, value, data.order.courseSlugs, currency);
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
