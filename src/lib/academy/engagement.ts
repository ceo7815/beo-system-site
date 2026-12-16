import { progressSummary } from "./access";
import { signPayload, verifyPayload } from "./crypto";
import { getCourse } from "./content";
import { sendMail, type MailMessage } from "./email";
import type { MemoryStore } from "./store";

const DAY = 24 * 60 * 60 * 1000;

export function unsubscribeToken(email: string): string {
  return signPayload(`unsub:${email.trim().toLowerCase()}`);
}

export function verifyUnsubscribe(email: string, token: string): boolean {
  return verifyPayload(`unsub:${email.trim().toLowerCase()}`, token);
}

export async function scheduleOnboarding(store: MemoryStore, user: { id: string; email: string; name: string }, now = Date.now()) {
  const base = { userId: user.id, email: user.email, name: user.name };
  await store.scheduleMail({ ...base, kind: "welcome", scheduledFor: new Date(now).toISOString() });
  await store.scheduleMail({ ...base, kind: "day2", scheduledFor: new Date(now + 2 * DAY).toISOString() });
  await store.scheduleMail({ ...base, kind: "day5", scheduledFor: new Date(now + 5 * DAY).toISOString() });
}

export async function runOnboarding(store: MemoryStore, now = new Date()) {
  const due = await store.dueMails(now.toISOString());
  let sent = 0;
  let skipped = 0;
  for (const mail of due) {
    if (mail.kind !== "welcome") {
      const rows = await store.listProgress(mail.userId);
      if (rows.some((row) => row.completed)) {
        await store.markMail(mail.id, true);
        skipped += 1;
        continue;
      }
    }
    const message = onboardingEmail(mail.kind, mail.name, unsubscribeToken(mail.email), mail.email);
    message.to = mail.email;
    try {
      await sendMail(message);
    } catch {
      continue;
    }
    await store.markMail(mail.id, false);
    sent += 1;
  }
  return { due: due.length, sent, skipped };
}

export async function canIssueCertificate(store: MemoryStore, userId: string, courseSlug: string): Promise<boolean> {
  const course = getCourse(courseSlug);
  if (!course) return false;
  const summary = progressSummary(course, await store.listProgress(userId, courseSlug));
  if (summary.total === 0 || summary.completed < summary.total) return false;
  const submission = await store.findSubmission(userId, courseSlug);
  if (!submission) return false;
  return Boolean(submission.text.trim() || submission.link.trim());
}

function onboardingEmail(kind: "welcome" | "day2" | "day5", name: string, token: string, email: string): MailMessage {
  const unsub = `https://beosystem.com/academy/unsubscribe?email=${encodeURIComponent(email)}&token=${token}`;
  const subjects = {
    welcome: "ברוכים הבאים לאקדמיה",
    day2: "השיעור הראשון מחכה",
    day5: "עדיין אפשר להתחיל השבוע",
  };
  const lines = {
    welcome: "החשבון פתוח. השיעור הראשון בכל קורס זמין גם לפני רכישה, והקורסים ששולמו נמצאים באזור האישי.",
    day2: "עברו יומיים בלי שיעור שסומן כהושלם. השיעור הבא מחכה באזור האישי.",
    day5: "עברו חמישה ימים בלי שיעור שהושלם. אם זה לא הזמן, אפשר להתעלם מההודעה.",
  };
  return {
    to: "",
    subject: subjects[kind],
    html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7">
      <p>שלום ${escapeHtml(name)},</p>
      <p>${lines[kind]}</p>
      <p><a href="https://beosystem.com/academy/account">לאזור האישי</a></p>
      <p style="font-size:12px"><a href="${unsub}">הסרה מרשימת ההודעות</a></p>
    </div>`,
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}
