/** Fixed dirham price, VAT included. Not an exchange-rate conversion from shekels. */
export const AR_AI_AGENTS_PRICE_AED = 519;

export function arCoursePriceAed(slug: string): number | null {
  if (slug === "ai-agents") return AR_AI_AGENTS_PRICE_AED;
  return null;
}

export function arPriceLabel(amount: number): string {
  return `${amount} د.إ`;
}
