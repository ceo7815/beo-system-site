/** Public dataset id. Override with ACADEMY_META_PIXEL_ID. Never put the CAPI token here. */
export const ACADEMY_META_PIXEL_DEFAULT = "1538437854869685";

export function academyPixelId(): string {
  const runtime = (process.env.ACADEMY_META_PIXEL_ID || process.env.META_PIXEL_ID || "").trim();
  if (runtime) return runtime;
  return (process.env.NEXT_PUBLIC_ACADEMY_META_PIXEL_ID || ACADEMY_META_PIXEL_DEFAULT).trim();
}
