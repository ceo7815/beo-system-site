import Link from "next/link";

export function PrivacyNotice({ kind }: { kind: "signup" | "preview" }) {
  return (
    <p className="academy-privacy mt-4 w-full basis-full text-sm leading-7 text-muted">
      {kind === "signup" ? (
        <>
          המידע משמש לפתיחת החשבון ולגישה לקורס. שם, דוא״ל וסיסמה נדרשים כדי לפתוח חשבון. בליהם אי אפשר להירשם. המידע נמסר אל Ziina לצורך תשלום, ואל ספק הדוא״ל אם הוגדר. הוא עשוי להישמר מחוץ לישראל, לרבות באיחוד האמירויות. פיקסל של Meta פועל רק אם אישרתם עוגיות מדידה.{" "}
        </>
      ) : (
        <>
          השארת דוא״ל בשיעור הפתוח היא רשות, כדי לזכור שביקשתם את השיעור. אפשר לקרוא את השיעור גם בלי למסור דוא״ל. הדוא״ל נשמר אצלנו ועשוי להישמר מחוץ לישראל, לרבות באיחוד האמירויות.{" "}
        </>
      )}
      <Link className="text-brand-hot" href="/academy/legal/privacy">
        מדיניות הפרטיות
      </Link>
      .
    </p>
  );
}
