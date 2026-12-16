"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ils, trackBrowser } from "@/components/academy/client";
import { Skeleton } from "@/components/academy/parts";

type Upsell = {
  slug: string;
  title: string;
  priceIls: number;
  discountIls: number | null;
};

type Paid = {
  status: string;
  totalIls: number;
  title: string;
  courseSlug: string;
  eventId: string;
  upsell: Upsell | null;
};

export function ThankYouScreen({ locale = "he" }: { locale?: "he" | "ar" }) {
  const arabic = locale === "ar";
  const [order, setOrder] = useState<Paid | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("order") || "";
    const intentId = params.get("intent") || "";
    if (!orderId) {
      queueMicrotask(() => setError("לא מצאנו את ההזמנה"));
      return;
    }
    api<{
      status: string;
      upsell: Upsell | null;
      order: { status: string; totalIls: number; items: { title: string }[]; courseSlugs: string[]; eventId: string };
    }>("/academy/api/payments/ziina/confirm", { orderId, intentId })
      .then((data) => {
        const paid = {
          status: data.order.status,
          totalIls: data.order.totalIls,
          title: data.order.items[0]?.title || "",
          courseSlug: data.order.courseSlugs[0] || "",
          eventId: data.order.eventId,
          upsell: data.upsell,
        };
        setOrder(paid);
        if (paid.status === "paid") {
          const key = `academy-purchase-${paid.eventId}`;
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, "1");
            trackBrowser("Purchase", paid.eventId, paid.totalIls, data.order.courseSlugs);
          }
        }
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "האישור לא נטען"));
  }, []);

  if (!order && !error) {
    return (
      <main className="academy-checkout mx-auto max-w-md">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="mt-4 h-24 w-full" />
      </main>
    );
  }

  if (!order || order.status !== "paid") {
    return (
      <main className="academy-checkout mx-auto max-w-md">
        <h1 className="text-3xl font-semibold">{arabic ? "لم يُؤكد الدفع بعد" : "התשלום עדיין לא אושר"}</h1>
        <p className="mt-3 leading-7">{arabic ? "إذا اكتمل الدفع، حدّثوا الصفحة بعد لحظة." : error || "אם החיוב הושלם, רעננו את העמוד בעוד רגע."}</p>
      </main>
    );
  }

  return (
    <main className="academy-checkout mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">{arabic ? "تم فتح الوصول" : "הגישה נפתחה"}</h1>
      <p className="mt-3 text-lg">{arabic ? "وكيل واتساب" : order.title}</p>
      <p className="mt-2 text-muted">
        {arabic ? "519 د.إ. السعر شامل ضريبة القيمة المضافة. الوصول مفتوح 12 شهراً." : order.courseSlug === "payment-test" ? `${ils(order.totalIls)}. לא נפתח קורס.` : `${ils(order.totalIls)}. הגישה פתוחה ל 12 חודשים.`}
      </p>
      {arabic || order.courseSlug === "payment-test" || !order.upsell ? null : (
        <section className="academy-card mt-6">
          <h2 className="text-xl font-semibold">הצעד הבא: {order.upsell.title}</h2>
          <p className="mt-2 text-2xl font-semibold">
            {order.upsell.discountIls ? ils(Math.max(1, order.upsell.priceIls - order.upsell.discountIls)) : ils(order.upsell.priceIls)}
          </p>
          {order.upsell.discountIls ? <p className="mt-1 text-sm text-muted">הנחת רוכשים: {ils(order.upsell.discountIls)} פחות</p> : null}
          <Link
            className="academy-btn mt-4 w-full"
            href={`/academy/checkout?course=${order.upsell.slug}${order.upsell.discountIls ? "&upsell=1" : ""}`}
          >
            להוסיף את הקורס
          </Link>
        </section>
      )}
      {order.courseSlug === "payment-test" ? null : (
        <Link className="academy-btn mt-6 w-full" href={arabic ? "/academy/ar/learn/ai-agents" : order.courseSlug ? `/academy/learn/${order.courseSlug}` : "/academy/account"}>
          {arabic ? "ابدأ التعلم" : "מתחילים ללמוד"}
        </Link>
      )}
    </main>
  );
}
