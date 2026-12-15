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

export function purchaseEmail(input: { name: string; titles: string[]; totalIls: number }): MailMessage {
  const list = input.titles.map((title) => `<li>${escapeHtml(title)}</li>`).join("");
  return {
    to: "",
    subject: "הגישה לאקדמיה נפתחה",
    html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>שלום ${escapeHtml(input.name)},</p>
      <p>התשלום על סך ${input.totalIls} ש״ח התקבל. הקורסים פתוחים בחשבון שלך:</p>
      <ul>${list}</ul>
      <p><a href="https://beosystem.com/academy/account">לאזור האישי</a></p>
      <p>ביו סיסטם, אקדמיית AI</p>
    </div>`,
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}
