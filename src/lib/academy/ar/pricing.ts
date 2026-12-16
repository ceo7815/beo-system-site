/**
 * Saudi Arabic prices are in AED, not ILS.
 * null means the owner has not set the price yet. Do not invent a number.
 * Set a whole number of dirhams when the price is decided.
 */
export const AR_AI_AGENTS_PRICE_AED: number | null = null;

export function arCoursePriceAed(slug: string): number | null {
  if (slug === "ai-agents") return AR_AI_AGENTS_PRICE_AED;
  return null;
}

export function arPriceLabel(amount: number | null): string {
  if (amount == null) return "السعر قيد التحديد";
  return `${amount} د.إ`;
}
