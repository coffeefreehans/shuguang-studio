import { describe, expect, it } from "vitest";
import { calculateCreditsFromUsage } from "../providers/openai";
import { getQuota, quotaRemaining } from "../domain/entitlements";
import { getFeatureCreditAmount } from "../domain/credits";

describe("credits calculation and billing", () => {
  it("enforces value-based integer pricing for features", () => {
    expect(getFeatureCreditAmount("titles")).toBe(5);
    expect(getFeatureCreditAmount("hotspot")).toBe(5);
    expect(getFeatureCreditAmount("topics")).toBe(5);
    expect(getFeatureCreditAmount("keywords")).toBe(5);
    expect(getFeatureCreditAmount("case_extract")).toBe(5);
    expect(getFeatureCreditAmount("cover")).toBe(5);
    expect(getFeatureCreditAmount("positioning")).toBe(10);
    expect(getFeatureCreditAmount("layout")).toBe(10);
    expect(getFeatureCreditAmount("imaging")).toBe(10);
    expect(getFeatureCreditAmount("writer")).toBe(15);
    expect(getFeatureCreditAmount("writer_batch")).toBe(90);
    expect(getFeatureCreditAmount("buddy")).toBe(0);
    expect(getFeatureCreditAmount("audit")).toBe(0);
    expect(getFeatureCreditAmount("analytics")).toBe(0);
    expect(getFeatureCreditAmount("render")).toBe(0);
  });
  it("calculates credits based on DeepSeek official pricing and 4x profit margin", () => {
    // 假设 1,000,000 miss tokens -> 2.00 元 * 400 = 800 积分
    const resMiss = calculateCreditsFromUsage({
      prompt_tokens: 1_000_000,
      completion_tokens: 0,
      prompt_cache_hit_tokens: 0,
      prompt_cache_miss_tokens: 1_000_000,
    });
    expect(resMiss).toBe(800);

    // 假设 1,000,000 hit tokens -> 0.04 元 * 400 = 16 积分
    const resHit = calculateCreditsFromUsage({
      prompt_tokens: 1_000_000,
      completion_tokens: 0,
      prompt_cache_hit_tokens: 1_000_000,
      prompt_cache_miss_tokens: 0,
    });
    expect(resHit).toBe(16);

    // 假设 1,000,000 output tokens -> 8.00 元 * 400 = 3200 积分
    const resOut = calculateCreditsFromUsage({
      prompt_tokens: 0,
      completion_tokens: 1_000_000,
    });
    expect(resOut).toBe(3200);
  });

  it("calculates realistic note generation credits accurately (~2.5 credits)", () => {
    // 单篇笔记典型实测：输入 600 (300 hit + 300 miss), 输出 700
    // cost = (300 * 0.04 + 300 * 2.0 + 700 * 8.0) / 1e6 = (12 + 600 + 5600) / 1e6 = 0.006212 元
    // credits = 0.006212 * 400 = 2.4848 -> 四舍五入到 1 位小数: 2.5 积分
    const noteCredits = calculateCreditsFromUsage({
      prompt_tokens: 600,
      completion_tokens: 700,
      prompt_cache_hit_tokens: 300,
      prompt_cache_miss_tokens: 300,
    });
    expect(noteCredits).toBe(2.5);
  });

  it("calculates lightweight topic generation credits (~1.0 credits)", () => {
    // 选题生成：输入 320 (160 hit + 160 miss), 输出 230
    // cost = (160 * 0.04 + 160 * 2.0 + 230 * 8.0) / 1e6 = (6.4 + 320 + 1840) / 1e6 = 0.0021664 元
    // credits = 0.0021664 * 400 = 0.86656 -> 0.9 积分
    const topicCredits = calculateCreditsFromUsage({
      prompt_tokens: 320,
      completion_tokens: 230,
      prompt_cache_hit_tokens: 160,
      prompt_cache_miss_tokens: 160,
    });
    expect(topicCredits).toBe(0.9);
  });

  it("handles fallback and minimum clamping gracefully", () => {
    expect(calculateCreditsFromUsage(undefined)).toBe(2.5);
    expect(calculateCreditsFromUsage({ prompt_tokens: 1, completion_tokens: 1 })).toBe(0.1);
  });

  it("deducts decimal credits smoothly without floating point rounding artifacts", () => {
    const proQuota = getQuota("pro", "content.generate");
    expect(proQuota).toBe(1000);

    // 消耗 12.8 积分
    const remainingAfter1 = quotaRemaining("pro", "content.generate", 12.8);
    expect(remainingAfter1).toBe(987.2);

    // 再消耗 2.5 积分 (总计 15.3 积分)
    const remainingAfter2 = quotaRemaining("pro", "content.generate", 15.3);
    expect(remainingAfter2).toBe(984.7);
  });
});
