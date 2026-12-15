"use client";

import { useEffect, useState } from "react";
import { api } from "@/components/academy/client";
import { Skeleton } from "@/components/academy/parts";

type Certificate = { verificationId: string; studentName: string; courseTitle: string; issuedAt: string };

export function CertificateView({ id }: { id: string }) {
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ certificate: Certificate }>(`/academy/api/verify/${id}`)
      .then((data) => setCertificate(data.certificate))
      .catch((caught) => setError(caught instanceof Error ? caught.message : "התעודה לא נמצאה"));
  }, [id]);
  if (error) return <main><h1 className="text-3xl font-semibold">התעודה לא נמצאה</h1></main>;
  if (!certificate) return <main><Skeleton className="h-64 w-full" /></main>;
  return (
    <main className="academy-card mx-auto max-w-2xl text-center">
      <p className="academy-kicker">תעודת סיום</p>
      <h1 className="mt-4 text-4xl font-semibold">{certificate.studentName}</h1>
      <p className="mt-4 text-lg">השלים את {certificate.courseTitle}</p>
      <p className="mt-2 text-muted">{new Date(certificate.issuedAt).toLocaleDateString("he-IL")}</p>
      <p className="mt-6 text-sm" dir="ltr">
        {certificate.verificationId}
      </p>
      <button className="academy-btn mt-6" type="button" onClick={() => window.print()}>
        הדפסה או שמירה לקובץ PDF
      </button>
    </main>
  );
}

export function VerifyView({ id }: { id: string }) {
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    api<{ certificate: Certificate }>(`/academy/api/verify/${id}`)
      .then((data) => setCertificate(data.certificate))
      .catch(() => setMissing(true));
  }, [id]);
  if (missing) return <main><h1 className="text-3xl font-semibold">לא מצאנו תעודה עם המזהה הזה</h1></main>;
  if (!certificate) return <main><Skeleton className="h-40 w-full" /></main>;
  return (
    <main className="mx-auto max-w-xl">
      <h1 className="text-4xl font-semibold">תעודה מאומתת</h1>
      <p className="mt-4 text-lg">{certificate.studentName}</p>
      <p className="mt-2">{certificate.courseTitle}</p>
      <p className="mt-2 text-muted">{new Date(certificate.issuedAt).toLocaleDateString("he-IL")}</p>
      <p className="mt-4 text-sm" dir="ltr">{certificate.verificationId}</p>
    </main>
  );
}
