import { describe, expect, it } from "vitest";
import { checkCompliance } from "../domain/compliance";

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
});
