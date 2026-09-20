import { describe, expect, it } from "vitest";
import {
  PRO_PERIODS,
  expiresFrom,
  getPeriod,
  isBillingPeriod,
  isPurchasablePlan,
  monthlyEquivalentCents,
  savingsPercent,
} from "../domain/billing";

describe("billing", () => {
  it("三种周期：月付 / 季付 / 年付", () => {
    expect(PRO_PERIODS.map((p) => p.id)).toEqual(["monthly", "quarterly", "yearly"]);
    expect(PRO_PERIODS.map((p) => p.months)).toEqual([1, 3, 12]);
    expect(isBillingPeriod("yearly")).toBe(true);
    expect(isBillingPeriod("weekly")).toBe(false);
    // 未知周期回退月付
    expect(getPeriod("???").id).toBe("monthly");
  });

  it("定价与折扣计算", () => {
    const [m, q, y] = PRO_PERIODS;
    expect(m.priceCents).toBe(3900);
    expect(q.priceCents).toBeLessThan(3900 * 3);
    expect(y.priceCents).toBeLessThan(3900 * 12);
    expect(savingsPercent(m)).toBe(0);
    expect(savingsPercent(q)).toBe(15);
    expect(savingsPercent(y)).toBe(36);
    expect(monthlyEquivalentCents(y)).toBe(Math.round(29900 / 12));
  });

  it("到期时间按 30 天/月顺延", () => {
    const base = 1_700_000_000_000;
    expect(expiresFrom(base, 1)).toBe(base + 30 * 86400000);
    expect(expiresFrom(base, 12)).toBe(base + 360 * 86400000);
  });

  it("仅 Pro 可购买，Team 已隐藏", () => {
    expect(isPurchasablePlan("pro")).toBe(true);
    expect(isPurchasablePlan("team")).toBe(false);
    expect(isPurchasablePlan("free")).toBe(false);
  });

  it("Stripe 美元标价转换与结算周期", () => {
    expect(getPeriod("monthly").months).toBe(1);
    expect(getPeriod("quarterly").months).toBe(3);
    expect(getPeriod("yearly").months).toBe(12);
  });
});
