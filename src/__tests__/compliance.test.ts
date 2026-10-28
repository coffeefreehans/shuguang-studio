import { describe, expect, it } from "vitest";
import { autoFixCompliance, checkCompliance, replaceComplianceIssue } from "../domain/compliance";

describe("compliance", () => {
  it("detects sensitive words", () => {
    const hits = checkCompliance("这是最顶级的保湿精华，百分百有效");
    const words = hits.map((h) => h.word);
    expect(words).toContain("最");
    expect(words).toContain("顶级");
    expect(words).toContain("百分百");
  });

  it("returns empty for clean text", () => {
    expect(checkCompliance("保湿精华使用感受分享，价格适中")).toEqual([]);
  });

  it("deduplicates repeated words", () => {
    const hits = checkCompliance("最最最");
    expect(hits.filter((h) => h.word === "最")).toHaveLength(1);
  });

  it("replaces a single sensitive word with safe replacement", () => {
    const original = "全网第一好用！加微信联系我";
    const replaced = replaceComplianceIssue(original, "加微信", "主页有惊喜");
    expect(replaced).toBe("全网第一好用！主页有惊喜联系我");
  });

  it("auto fixes multiple compliance issues safely", () => {
    const text = "全网第一护肤神器，百分百暴瘦，赶紧加微信";
    const { fixedText, replacedCount } = autoFixCompliance(text);
    expect(replacedCount).toBeGreaterThanOrEqual(3);
    expect(fixedText).not.toContain("全网第一");
    expect(fixedText).not.toContain("百分百");
    expect(fixedText).not.toContain("加微信");
  });
});
