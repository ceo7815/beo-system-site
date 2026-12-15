import { formatIls } from "./money";

/** 497 ILS and above can be split into 6 payments. Below that, 3. */
export function defaultMaxInstallments(priceIls: number): number {
  return priceIls >= 497 ? 6 : 3;
}

export function clampInstallments(count: number, max: number): number {
  const upper = Math.max(1, Math.min(12, Math.floor(max) || 1));
  const requested = Math.floor(Number(count));
  if (!Number.isFinite(requested) || requested < 1) return 1;
  return Math.min(requested, upper);
}

export type InstallmentPlan = {
  count: number;
  perIls: number;
  firstIls: number;
};

/** Split a whole shekel total. The first payment carries any remainder. */
export function planInstallments(totalIls: number, count: number): InstallmentPlan {
  const safeCount = Math.max(1, Math.floor(count));
  const total = Math.max(0, Math.round(totalIls));
  const perIls = Math.floor(total / safeCount);
  const firstIls = total - perIls * (safeCount - 1);
  return { count: safeCount, perIls, firstIls };
}

export function formatInstallmentPlan(plan: InstallmentPlan): string {
  if (plan.count <= 1) return `תשלום אחד של ${formatIls(plan.firstIls)}`;
  if (plan.firstIls === plan.perIls) return `${plan.count} תשלומים של ${formatIls(plan.perIls)}`;
  return `${plan.count} תשלומים: הראשון ${formatIls(plan.firstIls)}, ואחר כך ${formatIls(plan.perIls)}`;
}
