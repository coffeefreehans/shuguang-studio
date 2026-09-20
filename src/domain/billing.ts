/** 订阅计费域：套餐购买周期与定价（前后端共享，服务端为授权边界）。
 *  Team 套餐暂不开放购买（团队功能未开放入口），仅保留类型兼容既有数据。 */
export type BillingPeriod = "monthly" | "quarterly" | "yearly";

export interface PeriodMeta {
  id: BillingPeriod;
  /** 订阅时长（按 30 天/月计） */
  months: 1 | 3 | 12;
  label: string;
  /** 分为单位 */
  priceCents: number;
  /** 营销角标，如「省 33%」 */
  badge?: string;
}

/** Pro 单价 39 元/月：季付省 15%，年付省 36%（送 1,000 积分/月） */
export const PRO_PERIODS: PeriodMeta[] = [
  { id: "monthly", months: 1, label: "月付", priceCents: 3900 },
  { id: "quarterly", months: 3, label: "季付", priceCents: 9900, badge: "省 15%" },
  { id: "yearly", months: 12, label: "年付", priceCents: 29900, badge: "省 36%" },
];

export function isBillingPeriod(v: string): v is BillingPeriod {
  return PRO_PERIODS.some((p) => p.id === v);
}

export function getPeriod(id: string): PeriodMeta {
  return PRO_PERIODS.find((p) => p.id === id) ?? PRO_PERIODS[0];
}

/** 订阅到期时间：在 base（当前时间或现有到期时间）上顺延 N 个月。 */
export function expiresFrom(base: number, months: number): number {
  return base + months * 30 * 24 * 60 * 60 * 1000;
}

/** 折合每月价格（元，保留 1 位小数）。 */
export function monthlyEquivalentCents(meta: PeriodMeta): number {
  return Math.round(meta.priceCents / meta.months);
}

/** 对比按月付的省钱比例（百分比整数）。 */
export function savingsPercent(meta: PeriodMeta): number {
  const full = 3900 * meta.months;
  if (full <= meta.priceCents) return 0;
  return Math.round(((full - meta.priceCents) / full) * 100);
}

/** 可购买的套餐：Team 暂不开放 */
export function isPurchasablePlan(plan: string): boolean {
  return plan === "pro";
}

/** Stripe 收款价（美元/分）：约按 ¥1 ≈ $0.15 定价，后台可随汇率调整 */
export const STRIPE_PRICES: Record<BillingPeriod, number> = {
  monthly: 590,    // $5.90 / 月
  quarterly: 1490, // $14.90 / 季
  yearly: 4490,    // $44.90 / 年
};

export function stripePriceCents(period: BillingPeriod): number {
  return STRIPE_PRICES[period] ?? STRIPE_PRICES.monthly;
}
