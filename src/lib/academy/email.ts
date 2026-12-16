const TIMEOUT_MS = 8000;

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export type MailResult = { sent: true; id: string; provider: "cloudflare" | "resend" } | { sent: false; skipped: true };

const FROM_NAME = "Beo Academy";
const FROM_ADDRESS = "academy@beosystem.com";
const REPLY_TO = "ceo@beosystem.co.il";

export function emailProvider(): "cloudflare" | "resend" {
  return (process.env.ACADEMY_EMAIL_PROVIDER || "cloudflare").toLowerCase() === "resend" ? "resend" : "cloudflare";
}

function fromAddress(): string {
  const raw = (process.env.ACADEMY_EMAIL_FROM || "").trim();
  const named = raw.match(/<([^>]+)>/);
  if (named?.[1]) return named[1].trim();
  if (raw.includes("@")) return raw;
  return FROM_ADDRESS;
}

function rtlHtml(html: string): string {
  if (/<html[\s>]/i.test(html)) return html;
  return `<!DOCTYPE html><html lang="he" dir="rtl"><body style="font-family:Arial,sans-serif;line-height:1.7;direction:rtl;text-align:right">${html}</body></html>`;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 $1")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function sendMail(message: MailMessage): Promise<MailResult> {
  const html = rtlHtml(message.html);
  const text = message.text?.trim() || htmlToText(html);
  const provider = emailProvider();
  if (provider === "cloudflare") {
    const account = process.env.CF_EMAIL_ACCOUNT_ID || "";
    const token = process.env.CF_EMAIL_API_TOKEN || "";
    if (account && token) return sendCloudflare(message, html, text, account, token);
    return sendResend(message, html, text);
  }
  return sendResend(message, html, text);
}

async function sendCloudflare(message: MailMessage, html: string, text: string, account: string, token: string): Promise<MailResult> {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/email/sending/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      to: message.to,
      from: { address: fromAddress(), name: FROM_NAME },
      reply_to: REPLY_TO,
      subject: message.subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    const fallback = await sendResend(message, html, text);
    if (fallback.sent) return fallback;
    throw new Error("email-http");
  }
  const payload = (await response.json()) as { success?: boolean; result?: { message_id?: string } };
  if (payload.success === false) {
    const fallback = await sendResend(message, html, text);
    if (fallback.sent) return fallback;
    throw new Error("email-http");
  }
  return { sent: true, id: payload.result?.message_id || "sent", provider: "cloudflare" };
}

async function sendResend(message: MailMessage, html: string, text: string): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY || process.env.ACADEMY_RESEND_API_KEY || "";
  if (!key) return { sent: false, skipped: true };
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: `${FROM_NAME} <${fromAddress()}>`,
      to: [message.to],
      reply_to: REPLY_TO,
      subject: message.subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("email-http");
  const payload = (await response.json()) as { id?: string };
  return { sent: true, id: payload.id || "sent", provider: "resend" };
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
  loginUrl?: string;
  passwordUrl?: string;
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
      ${input.loginUrl ? `<p><a href="${escapeHtml(input.loginUrl)}">קישור כניסה חד פעמי</a>. הוא תקף ל 7 ימים.</p>` : ""}
      ${input.passwordUrl ? `<p><a href="${escapeHtml(input.passwordUrl)}">בחירת סיסמה</a>. הקישור תקף ל 7 ימים.</p>` : ""}
      <p><a href="https://beosystem.com/academy/legal/refund">מדיניות הביטול וההחזר</a></p>
      <p>${SELLER}</p>
    </div>`,
  };
}

export function magicLinkEmail(input: { name: string; url: string }): MailMessage {
  return {
    to: "",
    subject: "קישור כניסה לאקדמיה",
    html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>שלום ${escapeHtml(input.name)},</p>
      <p><a href="${escapeHtml(input.url)}">כניסה לחשבון</a></p>
      <p>הקישור חד פעמי ותקף ל 7 ימים. אם לא ביקשתם אותו, אפשר להתעלם מההודעה.</p>
    </div>`,
    text: `שלום ${input.name},\nכניסה לחשבון: ${input.url}\nהקישור חד פעמי ותקף ל 7 ימים.`,
  };
}

export function setPasswordEmail(input: { name: string; url: string }): MailMessage {
  return {
    to: "",
    subject: "בחירת סיסמה לאקדמיה",
    html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>שלום ${escapeHtml(input.name)},</p>
      <p><a href="${escapeHtml(input.url)}">בחירת סיסמה</a></p>
      <p>הקישור חד פעמי ותקף ל 7 ימים.</p>
    </div>`,
    text: `שלום ${input.name},\nבחירת סיסמה: ${input.url}\nהקישור חד פעמי ותקף ל 7 ימים.`,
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
