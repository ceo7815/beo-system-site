"use client";

import { useState } from "react";
import { api } from "@/components/academy/client";

export default function UnsubscribePage() {
  const [message, setMessage] = useState("אפשר להסיר את האימייל מרשימת ההודעות השיווקיות.");
  return (
    <main className="mx-auto max-w-lg">
      <h1 className="text-4xl font-semibold">הסרה</h1>
      <p className="mt-4 leading-7">{message}</p>
      <button
        className="academy-btn mt-6"
        type="button"
        onClick={async () => {
          const params = new URLSearchParams(window.location.search);
          try {
            await api("/academy/api/unsubscribe", { email: params.get("email") || "", token: params.get("token") || "" });
            setMessage("האימייל הוסר מרשימת ההודעות השיווקיות. הודעות על רכישה וגישה לקורס יישארו.");
          } catch (caught) {
            setMessage(caught instanceof Error ? caught.message : "ההסרה נכשלה");
          }
        }}
      >
        הסירו אותי
      </button>
    </main>
  );
}
