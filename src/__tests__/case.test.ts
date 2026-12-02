import { describe, expect, it } from "vitest";
import {
  BUILTIN_CASES,
  extractCaseLocal,
  extractNoteIdFromUrl,
  extractUrlFromText,
  getCaseCategory,
  getCaseSourceUrl,
  type CaseTemplate,
} from "../domain/case";

describe("case classification and source link helpers", () => {
  it("classifies builtin templates as builtin", () => {
    for (const c of BUILTIN_CASES) {
      expect(getCaseCategory(c)).toBe("builtin");
      expect(getCaseSourceUrl(c)).toBeUndefined();
    }
  });

  it("classifies extracted hot cases as hot and resolves source URL", () => {
    const extracted = extractCaseLocal({
      title: "为什么你化了妆还是显老？",
      categoryLabel: "美妆个护",
      heatScore: 12000,
      sourceUrl: "https://www.xiaohongshu.com/explore/671234567890abcdef123456?xsec_token=abc",
      authorName: "美妆达人",
      sourceNoteId: "671234567890abcdef123456",
      sourceCategory: "beauty",
    });

    expect(getCaseCategory(extracted)).toBe("hot");
    expect(getCaseSourceUrl(extracted)).toBe(
      "https://www.xiaohongshu.com/explore/671234567890abcdef123456?xsec_token=abc",
    );
    expect(extracted.sourceNoteId).toBe("671234567890abcdef123456");
    expect(extracted.sourceCategory).toBe("beauty");
  });

  it("falls back to constructing explore URL from sourceNoteId when sourceUrl is absent", () => {
    const c: CaseTemplate = {
      ...BUILTIN_CASES[0],
      id: "extracted-test-1",
      builtin: false,
      sourceTitle: "热榜标题",
      sourceNoteId: "671234567890abcdef123456",
    };

    expect(getCaseCategory(c)).toBe("hot");
    expect(getCaseSourceUrl(c)).toBe(
      "https://www.xiaohongshu.com/explore/671234567890abcdef123456",
    );
  });

  it("extracts URL and noteId from pasted text during local extraction", () => {
    const url = "https://www.xiaohongshu.com/explore/67aabbccddeeff0011223344?xsec_source=pc_search";
    expect(extractUrlFromText(`看看这篇爆款 ${url} 太强了`)).toBe(url);
    expect(extractNoteIdFromUrl(url)).toBe("67aabbccddeeff0011223344");

    const extracted = extractCaseLocal({
      title: "看看这篇爆款",
      body: `参考链接：${url}`,
    });
    expect(extracted.sourceUrl).toBe(url);
    expect(extracted.sourceNoteId).toBe("67aabbccddeeff0011223344");
  });

  it("classifies manually created cases without source metadata as custom", () => {
    const custom: CaseTemplate = {
      ...BUILTIN_CASES[0],
      id: "custom-1",
      builtin: false,
    };
    expect(getCaseCategory(custom)).toBe("custom");
    expect(getCaseSourceUrl(custom)).toBeUndefined();
  });
});
