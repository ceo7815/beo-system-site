const TIMEOUT_MS = 8000;

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
};

export type MailResult = { sent: true; id: string } | { sent: false; skipped: true };

export async function sendMail(message: MailMessage): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY || process.env.ACADEMY_RESEND_API_KEY || "";
  const from = process.env.ACADEMY_EMAIL_FROM || "";
  if (!key || !from) return { sent: false, skipped: true };
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: [message.to], subject: message.subject, html: message.html }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("email-http");
  const payload = (await response.json()) as { id?: string };
  return { sent: true, id: payload.id || "sent" };
}

const SELLER = "Beo Systems L.L.C";
const CONTACT = "ceo@beosystem.co.il";

export function purchaseEmail(input: {
  name: string;
  titles: string[];
  totalIls: number;
  orderId: string;
  accessUntil: string;
  chargeInAed: boolean;
}): MailMessage {
  const list = input.titles.map((title) => `<li>${escapeHtml(title)}</li>`).join("");
  const until = escapeHtml(formatDate(input.accessUntil));
  const charge = input.chargeInAed
    ? `הסכום המוצג הוא ${input.totalIls} ש״ח. החיוב מתבצע בדירהם (AED) לפי שער קבוע.`
    : `הסכום הוא ${input.totalIls} ש״ח.`;
  return {
    to: "",
    subject: "אישור רכישה, אקדמיית Beo",
    html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>שלום ${escapeHtml(input.name)},</p>
      <p>התשלום התקבל והגישה לקורס נפתחה.</p>
      <p>המוכר: ${SELLER}</p>
      <p>מספר הזמנה: ${escapeHtml(input.orderId)}</p>
      <p>הקורס:</p>
      <ul>${list}</ul>
      <p>${charge}</p>
      <p>תקופת הגישה: 12 חודשים מיום הרכישה, עד ${until}.</p>
      <p>אפשר לבטל באזור האישי, או בדוא״ל אל ${CONTACT}. החזר מלא בתוך 14 יום מיום הרכישה, בלי דמי ביטול ובלי תלות בהתקדמות. ההחזר יועבר לאמצעי התשלום בתוך 14 יום מקבלת בקשת הביטול.</p>
      <p>חשבונית מס או קבלה תישלח בדוא״ל בנפרד. היא לא מופקת אוטומטית באתר.</p>
      <p><a href="https://beosystem.com/academy/account">לאזור האישי</a></p>
      <p><a href="https://beosystem.com/academy/legal/refund">מדיניות הביטול וההחזר</a></p>
      <p>${SELLER}</p>
    </div>`,
  };
}

export function cancelEmail(input: { name: string; orderId: string; accepted: boolean; refundBy: string | null }): MailMessage {
  const refund = input.accepted
    ? `הגישה נסגרה. ההחזר יועבר לאמצעי התשלום עד ${escapeHtml(formatDate(input.refundBy || ""))}.`
    : "הבקשה נרשמה. חלפו 14 יום מהרכישה, ולכן אין החזר לפי ההבטחה, למעט זכות לפי דין או תקלה.";
  return {
    to: "",
    subject: "קיבלנו בקשת ביטול, אקדמיית Beo",
    html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>שלום ${escapeHtml(input.name)},</p>
      <p>קיבלנו בקשת ביטול להזמנה ${escapeHtml(input.orderId)}.</p>
      <p>${refund}</p>
      <p>${SELLER}</p>
    </div>`,
  };
}

function formatDate(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  return new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "numeric", year: "numeric" }).format(time);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}
