"use client";

import { useEffect, useState } from "react";
import { api } from "@/components/academy/client";
import type { AcademySettings } from "@/lib/academy/types";

export function InstructorCard({ fallback }: { fallback: AcademySettings }) {
  const [settings, setSettings] = useState(fallback);
  useEffect(() => {
    api<{ settings: AcademySettings }>("/academy/api/settings")
      .then((data) => setSettings(data.settings))
      .catch(() => undefined);
  }, []);
  return (
    <section className="academy-card mt-12">
      <p className="text-sm text-brand-hot">{settings.instructorIsPlaceholder ? "טקסט זמני, לא ביוגרפיה של אדם" : "המרצה"}</p>
      <h2 className="mt-2 text-2xl font-semibold">{settings.instructorRole}</h2>
      <p className="mt-1 text-lg">{settings.instructorName}</p>
      <div className="mt-4 grid h-24 w-24 place-items-center rounded-full border border-line text-sm text-muted">
        {settings.instructorPhoto ? "תמונה שמורה" : "תמונה"}
      </div>
      <p className="mt-4 leading-8">{settings.instructorBio}</p>
    </section>
  );
}
