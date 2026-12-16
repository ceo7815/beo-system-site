import { createHmac, timingSafeEqual } from "node:crypto";
import { sessionSecret } from "./crypto";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** First access links in the purchase email. */
export const FIRST_ACCESS_MS = 72 * 60 * 60 * 1000;

export type MagicPurpose = "login" | "password";

export type MagicClaims = {
  email: string;
  purpose: MagicPurpose;
  nonce: string;
  exp: number;
};

export function magicToken(claims: Omit<MagicClaims, "exp">, now = Date.now(), ttl = WEEK_MS): string {
  const body = Buffer.from(JSON.stringify({ ...claims, exp: now + ttl })).toString("base64url");
  const sig = createHmac("sha256", sessionSecret()).update(`magic:${body}`).digest("base64url");
  return `${body}.${sig}`;
}

export function readMagic(token: string, now = Date.now()): MagicClaims | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", sessionSecret()).update(`magic:${body}`).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<MagicClaims>;
    if (!parsed.email || (parsed.purpose !== "login" && parsed.purpose !== "password")) return null;
    if (!parsed.nonce || typeof parsed.exp !== "number" || parsed.exp < now) return null;
    return { email: parsed.email, purpose: parsed.purpose, nonce: parsed.nonce, exp: parsed.exp };
  } catch {
    return null;
  }
}
