import type { MailMessage } from "../email";
import { ACADEMY_WHATSAPP_DISPLAY, ACADEMY_WHATSAPP_HREF } from "../contact";

const SELLER = "Beo Systems L.L.C";
const CONTACT = "ceo@beosystem.com";
const POLICY =
  "يمكنك إلغاء الطلب واسترداد المبلغ خلال 7 أيام ما لم يتم فتح الوصول إلى الدورة. بعد فتح الوصول لا يتم الاسترداد، إلا في حال وجود عطل يمنع الوصول.";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}

function formatDate(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  return new Intl.DateTimeFormat("ar", { day: "numeric", month: "numeric", year: "numeric" }).format(time);
}

function button(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="display:block;margin:16px 0;padding:16px 18px;background:#5b2bb5;color:#ffffff;text-decoration:none;border-radius:16px;font-weight:700;text-align:center">${escapeHtml(label)}</a>`;
}

export function purchaseEmailAr(input: {
  name: string;
  email: string;
  titles: string[];
  totalAed: number;
  orderId: string;
  accessUntil: string;
  learnUrl: string;
  accountUrl: string;
  loginUrl: string;
  passwordUrl: string;
  termsUrl: string;
}): MailMessage {
  const list = input.titles.map((title) => `<li style="margin:0 0 6px">${escapeHtml(title)}</li>`).join("");
  const until = escapeHtml(formatDate(input.accessUntil));
  return {
    to: "",
    subject: "تأكيد الشراء، أكاديمية Beo",
    html: `<!DOCTYPE html><html lang="ar" dir="rtl"><body style="margin:0;background:#f7f7fb;color:#1c1830;font-family:Arial,sans-serif;line-height:1.7">
      <div style="max-width:480px;margin:0 auto;padding:24px 16px">
        <div style="background:#ffffff;border-radius:20px;padding:24px 20px">
          <p style="margin:0 0 12px">مرحباً ${escapeHtml(input.name)},</p>
          <p style="margin:0 0 12px">تم استلام الدفع وفتح الوصول.</p>
          <p style="margin:0 0 4px">البائع: ${SELLER}</p>
          <p style="margin:0 0 4px">رقم الطلب: ${escapeHtml(input.orderId)}</p>
          <p style="margin:12px 0 4px">الدورة:</p>
          <ul style="margin:0 0 12px;padding:0 18px 0 0">${list}</ul>
          <h2 style="font-size:16px;margin:16px 0 8px">الإيصال</h2>
          <p style="margin:0 0 12px">المبلغ المدفوع ${input.totalAed} درهماً إماراتياً. السعر شامل ضريبة القيمة المضافة.</p>
          <h2 style="font-size:16px;margin:16px 0 8px">الوصول</h2>
          <p style="margin:0 0 12px">مدة الوصول 12 شهراً من يوم الشراء، حتى ${until}.</p>
          <p style="margin:0 0 12px">${POLICY}</p>
          ${button(input.learnUrl, "ابدأ التعلم")}
          <p style="margin:0 0 8px"><a href="${escapeHtml(input.accountUrl)}">دوراتي</a></p>
          <p style="margin:0 0 8px">الدخول بالبريد ${escapeHtml(input.email)}.</p>
          <p style="margin:0 0 8px"><a href="${escapeHtml(input.loginUrl)}">رابط الدخول</a>. يُفتح بالزر في الصفحة، ويبقى صالحاً 72 ساعة.</p>
          <p style="margin:0 0 12px"><a href="${escapeHtml(input.passwordUrl)}">اختيار كلمة المرور</a>. هذا الرابط أيضاً صالح 72 ساعة.</p>
          <p style="margin:0">للدعم: ${CONTACT}. واتساب: <a href="${ACADEMY_WHATSAPP_HREF}"><bdi dir="ltr">${ACADEMY_WHATSAPP_DISPLAY}</bdi></a>. <a href="${escapeHtml(input.termsUrl)}">شروط الشراء</a></p>
        </div>
        <p style="color:#3f3854;font-size:13px;margin:16px 0 0">${SELLER}</p>
      </div>
    </body></html>`,
  };
}

export function magicLinkEmailAr(input: { name: string; url: string }): MailMessage {
  return {
    to: "",
    subject: "رابط الدخول إلى الأكاديمية",
    html: `<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>مرحباً ${escapeHtml(input.name)},</p>
      <p><a href="${escapeHtml(input.url)}">دخول إلى الحساب</a></p>
      <p>الرابط يُستخدم مرة واحدة ويبقى صالحاً 7 أيام. إذا لم تطلبوه، تجاهلوا هذه الرسالة.</p>
      <p>للدعم: ${CONTACT}. واتساب: <a href="${ACADEMY_WHATSAPP_HREF}"><bdi dir="ltr">${ACADEMY_WHATSAPP_DISPLAY}</bdi></a></p>
    </div>`,
    text: `مرحباً ${input.name},\nدخول إلى الحساب: ${input.url}\nالرابط يُستخدم مرة واحدة ويبقى صالحاً 7 أيام.`,
  };
}

export function setPasswordEmailAr(input: { name: string; url: string }): MailMessage {
  return {
    to: "",
    subject: "اختيار كلمة مرور للأكاديمية",
    html: `<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>مرحباً ${escapeHtml(input.name)},</p>
      <p><a href="${escapeHtml(input.url)}">اختيار كلمة المرور</a></p>
      <p>الرابط يُستخدم مرة واحدة ويبقى صالحاً 7 أيام.</p>
      <p>للدعم: ${CONTACT}. واتساب: <a href="${ACADEMY_WHATSAPP_HREF}"><bdi dir="ltr">${ACADEMY_WHATSAPP_DISPLAY}</bdi></a></p>
    </div>`,
    text: `مرحباً ${input.name},\nاختيار كلمة المرور: ${input.url}\nالرابط يُستخدم مرة واحدة ويبقى صالحاً 7 أيام.`,
  };
}

export function cancelEmailAr(input: { name: string; orderId: string; accepted: boolean; refundBy: string | null }): MailMessage {
  const line = input.accepted
    ? `أُغلق الوصول. يُعاد المبلغ إلى وسيلة الدفع حتى ${escapeHtml(formatDate(input.refundBy || ""))}.`
    : POLICY;
  return {
    to: "",
    subject: "طلب الإلغاء، أكاديمية Beo",
    html: `<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>مرحباً ${escapeHtml(input.name)},</p>
      <p>وصلنا طلب إلغاء للطلب ${escapeHtml(input.orderId)}.</p>
      <p>${line}</p>
      <p>${SELLER}. واتساب: <a href="${ACADEMY_WHATSAPP_HREF}"><bdi dir="ltr">${ACADEMY_WHATSAPP_DISPLAY}</bdi></a></p>
    </div>`,
  };
}
