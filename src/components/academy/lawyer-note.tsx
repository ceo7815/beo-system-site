"use client";

import { useEffect, useState } from "react";
import { api, type ApiUser } from "@/components/academy/client";

export function LawyerNote() {
  const [show, setShow] = useState(process.env.NODE_ENV !== "production");
  useEffect(() => {
    if (show) return;
    api<{ user: ApiUser | null }>("/academy/api/auth/me")
      .then((data) => {
        if (data.user?.role === "admin") setShow(true);
      })
      .catch(() => undefined);
  }, [show]);
  if (!show) return null;
  return (
    <p className="academy-card mb-6 text-sm leading-7 text-brand-hot">
      הערה לבעלים: זהו נוסח טיוטה. עורך דין צריך לעבור עליו לפני שמציגים אותו כנוסח סופי ללקוחות. הערה זו לא מוצגת לרוכשים באתר חי.
    </p>
  );
}
