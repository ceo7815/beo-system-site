/** Cover URL for a course. Env wins over the value stored on the course. */
export function coverUrlFor(slug: string, dataUrl = ""): string {
  const key = `ACADEMY_COVER_${slug.replace(/-/g, "_").toUpperCase()}`;
  const direct = (process.env[key] || "").trim();
  if (direct) return direct;
  const raw = (process.env.ACADEMY_COVER_URLS || "").trim();
  if (raw) {
    try {
      const map = JSON.parse(raw) as Record<string, unknown>;
      const value = map[slug];
      if (typeof value === "string" && value.trim()) return value.trim();
    } catch {
      /* a bad map falls through to the course field */
    }
  }
  return dataUrl.trim();
}
