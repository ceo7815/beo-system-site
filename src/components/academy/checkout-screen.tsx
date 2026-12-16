"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, hasMetaConsent, ils, trackBrowser, type ApiUser } from "@/components/academy/client";
import { aedChargeNote } from "@/lib/academy/money";
import { ACCESS_LABEL } from "@/lib/academy/access";
import { Skeleton } from "@/components/academy/parts";

type Quote = {
  items: { title: string; unitIls: number }[];
  subtotalIls: number;
  discountIls: number;
  totalIls: number;
  couponCode: string | null;
  couponError: string | null;
  maxInstallments: number;
};

export function CheckoutScreen() {
  const router = useRouter();
  const [user, setUser] = useState<ApiUser | null | undefined>(undefined);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [coupon, setCoupon] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [selection, setSelection] = useState({ courseSlug: "", bundleSlug: "" });
  const [installments, setInstallments] = useState(1);
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [guarantee, setGuarantee] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = { courseSlug: params.get("course") || "", bundleSlug: params.get("bundle") || "" };
    api<{ user: ApiUser | null }>("/academy/api/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => setUser(null));
    api<{ quote: Quote }>("/academy/api/checkout/quote", next)
      .then((data) => {
        setSelection(next);
        setQuote(data.quote);
        setInstallments(data.quote.maxInstallments > 1 ? data.quote.maxInstallments : 1);
      })
    api<{ settings: { guaranteeText: string } }>("/academy/api/settings")
      .then((data) => setGuarantee(data.settings.guaranteeText))
      .catch((caught) => setError(caught instanceof Error ? caught.message : "לא הצלחנו לחשב מחיר"));
  }, []);

  async function applyCoupon(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const data = await api<{ quote: Quote }>("/academy/api/checkout/quote", { ...selection, couponCode: coupon });
    setQuote(data.quote);
  }

  async function pay() {
    setPending(true);
    setError("");
    try {
      const result = await api<{ redirectUrl: string; eventId: string; totalIls: number; orderId: string }>(
        "/academy/api/checkout",
        {
          ...selection,
          couponCode: coupon || null,
          installments,
          termsAccepted: terms,
          marketingOptIn: marketing,
          metaConsent: hasMetaConsent(),
          idempotencyKey: `web-${selection.courseSlug || selection.bundleSlug}-${coupon || "none"}-${installments}`,
        },
      );
      trackBrowser("InitiateCheckout", result.eventId, result.totalIls, [selection.courseSlug || selection.bundleSlug]);
      const target = new URL(result.redirectUrl, window.location.origin);
      if (target.origin === window.location.origin) router.push(`${target.pathname}${target.search}`);
      else window.location.assign(result.redirectUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "התשלום לא נפתח");
      setPending(false);
    }
  }

  if (user === undefined || !quote) {
    return (
      <main className="space-y-3">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full" />
      </main>
    );
  }

  const next = `/academy/checkout?${selection.bundleSlug ? `bundle=${selection.bundleSlug}` : `course=${selection.courseSlug}`}`;

  return (
    <main className="mx-auto max-w-xl">
      <h1 className="text-4xl font-semibold">קופה</h1>
      <p className="mt-3 text-muted">תשלום בשקלים. אחרי אישור, הקורסים נפתחים בחשבון.</p>
      {!user ? (
        <p className="academy-card mt-6 leading-7">
          כדי לשלם צריך חשבון.{" "}
          <Link className="text-brand-hot" href={`/academy/login?next=${encodeURIComponent(next)}`}>
            כניסה
          </Link>{" "}
          או{" "}
          <Link className="text-brand-hot" href={`/academy/signup?next=${encodeURIComponent(next)}`}>
            הרשמה
          </Link>
          .
        </p>
      ) : (
        <p className="mt-4 text-sm text-muted">מחוברים: {user.email}</p>
      )}
      <div className="academy-card mt-6 space-y-3">
        {quote.items.map((item) => (
          <p key={item.title} className="flex justify-between gap-4">
            <span>{item.title}</span>
            <span>{ils(item.unitIls)}</span>
          </p>
        ))}
        <p className="flex justify-between gap-4 border-t border-line pt-3 text-muted">
          <span>הנחה</span>
          <span>{ils(quote.discountIls)}</span>
        </p>
        <p className="flex justify-between gap-4 text-xl font-semibold">
          <span>לתשלום</span>
          <span>{ils(quote.totalIls)}</span>
        </p>
        <p className="text-sm leading-6 text-muted">{aedChargeNote(quote.totalIls)}</p>
        <p className="text-sm leading-6 text-muted">{ACCESS_LABEL}</p>
        {quote.couponError ? <p className="text-brand-hot">{quote.couponError}</p> : null}
        {quote.couponCode ? <p className="text-sm text-brand-hot">קופון {quote.couponCode} הוחל</p> : null}
        <p className="text-brand-hot">{installmentLabel(quote.totalIls, installments)}</p>
      </div>
      {quote.maxInstallments > 1 ? (
        <label className="mt-4 block">
          <span className="text-sm text-muted">מספר תשלומים</span>
          <select
            className="mt-1 w-full rounded-2xl border border-line bg-bg px-4 py-3"
            value={installments}
            onChange={(event) => setInstallments(Number(event.target.value))}
          >
            {Array.from({ length: quote.maxInstallments }, (_, index) => index + 1).map((count) => (
              <option key={count} value={count}>
                {installmentLabel(quote.totalIls, count)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {guarantee ? <p className="academy-card mt-4 leading-7">{guarantee}</p> : null}
      <label className="mt-4 flex items-start gap-2">
        <input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} />
        <span>
          קראנו ואנחנו מסכימים <Link className="text-brand-hot" href="/academy/legal/terms">לתנאי הרכישה</Link>
          {" "}
          ו<Link className="text-brand-hot" href="/academy/legal/refund">למדיניות הביטול וההחזר</Link>.
        </span>
      </label>
      <label className="mt-3 flex items-start gap-2">
        <input type="checkbox" checked={marketing} onChange={(event) => setMarketing(event.target.checked)} />
        <span>אנחנו מסכימים לקבל הודעות שיווקיות. אפשר להסיר אותן בכל עת. הסימון הזה לא נדרש כדי לקנות.</span>
      </label>
      <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={applyCoupon}>
        <label className="flex-1">
          <span className="sr-only">קופון</span>
          <input
            value={coupon}
            onChange={(event) => setCoupon(event.target.value)}
            placeholder="קוד קופון"
            className="w-full rounded-2xl border border-line bg-transparent px-4 py-3"
          />
        </label>
        <button className="academy-btn secondary" type="submit">
          החלת קופון
        </button>
      </form>
      {error ? <p className="mt-4 text-brand-hot">{error}</p> : null}
      <button className="academy-btn mt-6 w-full" type="button" disabled={!user || !terms || pending || quote.items.length === 0} onClick={pay}>
        {pending ? "פותחים תשלום" : "המשך לתשלום"}
      </button>
    </main>
  );
}

function installmentLabel(total: number, count: number) {
  if (count <= 1) return `תשלום אחד של ${ils(total)}`;
  const per = Math.floor(total / count);
  const first = total - per * (count - 1);
  if (first === per) return `${count} תשלומים של ${ils(per)}`;
  return `${count} תשלומים: הראשון ${ils(first)}, ואחר כך ${ils(per)}`;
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
      router.push(`/academy/checkout/return?order=${encodeURIComponent(orderId)}`);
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
