"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ils, trackBrowser } from "@/components/academy/client";
import { Skeleton } from "@/components/academy/parts";

type Paid = {
  status: string;
  totalIls: number;
  title: string;
  courseSlug: string;
  eventId: string;
};

export function ThankYouScreen() {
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
      order: { status: string; totalIls: number; items: { title: string }[]; courseSlugs: string[]; eventId: string };
    }>("/academy/api/payments/ziina/confirm", { orderId, intentId })
      .then((data) => {
        const paid = {
          status: data.order.status,
          totalIls: data.order.totalIls,
          title: data.order.items[0]?.title || "",
          courseSlug: data.order.courseSlugs[0] || "",
          eventId: data.order.eventId,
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
        <h1 className="text-3xl font-semibold">התשלום עדיין לא אושר</h1>
        <p className="mt-3 leading-7">{error || "אם החיוב הושלם, רעננו את העמוד בעוד רגע."}</p>
      </main>
    );
  }

  return (
    <main className="academy-checkout mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">הגישה נפתחה</h1>
      <p className="mt-3 text-lg">{order.title}</p>
      <p className="mt-2 text-muted">
        {order.courseSlug === "payment-test" ? `${ils(order.totalIls)}. לא נפתח קורס.` : `${ils(order.totalIls)}. הגישה פתוחה ל 12 חודשים.`}
      </p>
      {order.courseSlug === "payment-test" ? null : (
        <Link className="academy-btn mt-6 w-full" href={order.courseSlug ? `/academy/learn/${order.courseSlug}` : "/academy/account"}>
          מתחילים ללמוד
        </Link>
      )}
    </main>
  );
}
