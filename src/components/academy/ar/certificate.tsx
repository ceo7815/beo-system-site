"use client";

import { useEffect, useState } from "react";

type Certificate = { verificationId: string; studentName: string; courseTitle: string; issuedAt: string };

export function ArCertificate({ id }: { id: string }) {
  const [certificate, setCertificate] = useState<Certificate | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/academy/api/verify/${id}`)
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as { certificate?: Certificate };
        return data.certificate ?? null;
      })
      .then((row) => {
        if (!cancelled && row && !/[\u0590-\u05FF]/.test(`${row.studentName}${row.courseTitle}`)) setCertificate(row);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id]);

  const name = certificate?.studentName || "الاسم على الشهادة";
  const course = certificate?.courseTitle || "بناء وكلاء الذكاء الاصطناعي";
  const issued = certificate?.issuedAt
    ? new Intl.DateTimeFormat("ar", { day: "numeric", month: "long", year: "numeric" }).format(Date.parse(certificate.issuedAt))
    : "";

  return (
    <main className="academy-card mx-auto max-w-2xl text-center" dir="rtl">
      <p className="academy-kicker">شهادة إتمام</p>
      <p className="mt-2 text-sm">Beo Systems L.L.C, Dubai</p>
      <h1 className="mt-4 text-4xl font-semibold">{name}</h1>
      <p className="mt-4 text-lg">لإتمام {course}</p>
      {issued ? <p className="mt-2 text-muted">{issued}</p> : null}
      <p className="mt-6 text-sm" dir="ltr">{certificate?.verificationId || id}</p>
      <button className="academy-btn mt-6" type="button" onClick={() => window.print()}>طباعة</button>
    </main>
  );
}
