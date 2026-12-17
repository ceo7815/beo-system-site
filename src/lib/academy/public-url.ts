/**
 * Absolute academy origin. Email links must not use the incoming request host:
 * Ziina's webhook and the VPS see an internal URL, not https://beosystem.com.
 * Dima sets ACADEMY_PUBLIC_URL=https://beosystem.com/academy
 */
export function academyPublicBase(): string {
  const configured = (process.env.ACADEMY_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") return "https://beosystem.com/academy";
  return "http://127.0.0.1:3456/academy";
}

export function academyUrl(path = "", locale: "he" | "ar" = "he"): string {
  const base = academyPublicBase();
  const prefix = locale === "ar" ? "/ar" : "";
  if (!path) return `${base}${prefix}`;
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${prefix}${suffix}`;
}
