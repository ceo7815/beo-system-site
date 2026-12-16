const COVER_HOST = "https://pub-10424f85937e411287a26bff5d2366e5.r2.dev";

function coverBase(): string {
  const raw = (process.env.ACADEMY_VIDEO_BASE_URL || COVER_HOST).trim();
  return raw.replace(/\/+$/, "");
}

const COVER_FALLBACKS: Record<string, string> = {
  "chatgpt-from-zero": `${COVER_HOST}/covers/chatgpt-from-zero.webp`,
  "ai-for-business": `${COVER_HOST}/covers/ai-for-business.webp`,
  "ai-agents": `${COVER_HOST}/covers/ai-agents.webp`,
  "ai-images": `${COVER_HOST}/covers/ai-images.webp`,
  "ai-video": `${COVER_HOST}/covers/ai-video.webp`,
  "vibe-coding": `${COVER_HOST}/covers/vibe-coding.webp`,
};

/** Cover URL for a course. A per-course override wins, then the video host, then the published R2 file. */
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
      /* a bad map falls through */
    }
  }
  if (dataUrl.trim()) return dataUrl.trim();
  if (/^[\w-]+$/.test(slug)) {
    const base = coverBase();
    if (base) return `${base}/covers/${slug}.webp`;
  }
  return COVER_FALLBACKS[slug] || "";
}

export function coverAlt(title: string): string {
  return `תמונת השער של הקורס ${title}`;
}
