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
const REPLY_TO = "ceo@beosystem.com";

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
const CONTACT = "ceo@beosystem.com";

export function purchaseEmail(input: {
  name: string;
  email: string;
  titles: string[];
  totalIls: number;
  orderId: string;
  accessUntil: string;
  chargeInAed: boolean;
  learnUrl: string;
  learnLabel: string;
  loginUrl: string;
  passwordUrl: string;
  refundUrl: string;
}): MailMessage {
  const list = input.titles.map((title) => `<li style="margin:0 0 6px">${escapeHtml(title)}</li>`).join("");
  const until = escapeHtml(formatDate(input.accessUntil));
  const charge = input.chargeInAed
    ? `שולם ${input.totalIls} ש״ח. החיוב בכרטיס בוצע בדירהם (AED) לפי השער של היום.`
    : `שולם ${input.totalIls} ש״ח.`;
  const button = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="display:block;margin:16px 0;padding:14px 18px;background:#5b2bb5;color:#ffffff;text-decoration:none;border-radius:14px;font-weight:700;text-align:center">${escapeHtml(label)}</a>`;
  return {
    to: "",
    subject: "אישור רכישה, אקדמיית Beo",
    html: `<!DOCTYPE html><html lang="he" dir="rtl"><body style="margin:0;background:#f7f7fb;color:#1c1430;font-family:Arial,sans-serif;line-height:1.7">
      <div style="max-width:480px;margin:0 auto;padding:24px 16px">
        <div style="background:#ffffff;border-radius:20px;padding:24px 20px">
          <p style="margin:0 0 12px">שלום ${escapeHtml(input.name)},</p>
          <p style="margin:0 0 12px">התשלום התקבל והגישה נפתחה.</p>
          <p style="margin:0 0 4px">המוכר: ${SELLER}</p>
          <p style="margin:0 0 4px">מספר הזמנה: ${escapeHtml(input.orderId)}</p>
          <p style="margin:12px 0 4px">הקורס:</p>
          <ul style="margin:0 0 12px;padding:0 18px 0 0">${list}</ul>
          <p style="margin:0 0 12px">${charge}</p>
          <p style="margin:0 0 12px">תקופת הגישה: 12 חודשים מיום הרכישה, עד ${until}.</p>
          ${button(input.learnUrl, input.learnLabel)}
          <p style="margin:0 0 8px">הכניסה היא עם האימייל ${escapeHtml(input.email)}.</p>
          <p style="margin:0 0 8px"><a href="${escapeHtml(input.loginUrl)}">קישור כניסה</a>. הוא נפתח בכפתור בעמוד, ותקף ל 72 שעות.</p>
          <p style="margin:0 0 12px"><a href="${escapeHtml(input.passwordUrl)}">בחירת סיסמה</a>. גם הקישור הזה תקף ל 72 שעות.</p>
          <p style="margin:0 0 8px">החזר מלא בתוך 14 יום מיום הרכישה, בלי דמי ביטול ובלי תלות בהתקדמות. אפשר לבטל באזור האישי או לכתוב אל ${CONTACT}.</p>
          <p style="margin:0 0 8px">חשבונית מס או קבלה תישלח בדוא״ל בנפרד.</p>
          <p style="margin:0"><a href="${escapeHtml(input.refundUrl)}">מדיניות הביטול וההחזר</a></p>
        </div>
        <p style="color:#3f3854;font-size:13px;margin:16px 0 0">${SELLER}</p>
      </div>
    </body></html>`,
  };
}

export function purchaseEmailAr(input: {
  name: string;
  email: string;
  titles: string[];
  totalAed: number;
  orderId: string;
  accessUntil: string;
  learnUrl: string;
  loginUrl: string;
  passwordUrl: string;
  termsUrl: string;
}): MailMessage {
  const list = input.titles.map((title) => `<li style="margin:0 0 6px">${escapeHtml(title)}</li>`).join("");
  const until = escapeHtml(formatDate(input.accessUntil));
  const button = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="display:block;margin:16px 0;padding:14px 18px;background:#5b2bb5;color:#ffffff;text-decoration:none;border-radius:14px;font-weight:700;text-align:center">${escapeHtml(label)}</a>`;
  return {
    to: "",
    subject: "تأكيد الشراء، أكاديمية Beo",
    html: `<!DOCTYPE html><html lang="ar" dir="rtl"><body style="margin:0;background:#f7f7fb;color:#1c1430;font-family:Arial,sans-serif;line-height:1.7">
      <div style="max-width:480px;margin:0 auto;padding:24px 16px">
        <div style="background:#ffffff;border-radius:20px;padding:24px 20px">
          <p style="margin:0 0 12px">مرحباً ${escapeHtml(input.name)},</p>
          <p style="margin:0 0 12px">تم استلام الدفع وفتح الوصول.</p>
          <p style="margin:0 0 4px">البائع: ${SELLER}</p>
          <p style="margin:0 0 4px">رقم الطلب: ${escapeHtml(input.orderId)}</p>
          <p style="margin:12px 0 4px">الدورة:</p>
          <ul style="margin:0 0 12px;padding:0 18px 0 0">${list}</ul>
          <p style="margin:0 0 12px">المبلغ المدفوع ${input.totalAed} درهماً إماراتياً.</p>
          <p style="margin:0 0 12px">مدة الوصول 12 شهراً من يوم الشراء، حتى ${until}.</p>
          ${button(input.learnUrl, "ابدأ التعلم")}
          <p style="margin:0 0 8px">الدخول بالبريد ${escapeHtml(input.email)}.</p>
          <p style="margin:0 0 8px"><a href="${escapeHtml(input.loginUrl)}">رابط الدخول</a>. يُفتح بالزر في الصفحة، ويبقى صالحاً 72 ساعة.</p>
          <p style="margin:0 0 12px"><a href="${escapeHtml(input.passwordUrl)}">اختيار كلمة المرور</a>. هذا الرابط أيضاً صالح 72 ساعة.</p>
          <p style="margin:0">للدعم: ${CONTACT}. <a href="${escapeHtml(input.termsUrl)}">شروط الشراء</a></p>
        </div>
        <p style="color:#3f3854;font-size:13px;margin:16px 0 0">${SELLER}</p>
      </div>
    </body></html>`,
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
