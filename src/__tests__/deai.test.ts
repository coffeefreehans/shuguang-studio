import { describe, expect, it } from "vitest";
import {
  aiFlavorCount,
  analyzeAiFlavor,
  humanizeNoteText,
  replaceAiIssue,
  rewriteDeAI,
  splitDenseParagraphs,
  stripMarkdownArtifacts,
} from "../domain/xhs/deai";

describe("deai detection & humanizer", () => {
  it("detects AI clichés, formal buzzwords, markdown residue and empty closings", () => {
    const sample = [
      "### 护肤避坑指南",
      "在这个快节奏的时代，**深层补水**非常重要。首先，我们要赋能肌肤屏障；其次，值得一提的是这款精华不仅温和而且实用。",
      "总而言之，让我们一起开启精致生活吧！希望这篇笔记对你有所帮助！",
    ].join("\n\n");

    const report = analyzeAiFlavor(sample);
    expect(report.aiScore).toBeGreaterThanOrEqual(50);
    expect(report.humanScore).toBe(100 - report.aiScore);
    expect(report.level).toBe("high");
    expect(report.metrics.clicheHits).toBeGreaterThanOrEqual(5);
    expect(report.metrics.markdownResidueCount).toBeGreaterThanOrEqual(2);

    const ids = report.issues.map((i) => i.id);
    expect(ids).toContain("cliche-shidai");
    expect(ids).toContain("cliche-zongeryanzhi");
    expect(ids).toContain("formal-funeng");
    expect(ids).toContain("fmt-markdown-bold");
    expect(ids).toContain("fmt-markdown-list");
    expect(ids).toContain("close-xiwang");
  });

  it("recognizes natural human Xiaohongshu copy with low AI score and positive signals", () => {
    const natural = [
      "姐妹们听我一句劝，熬夜党早上8点赶地铁前别乱叠涂精华！",
      "我自己亲测连用14天，花128块钱买的这瓶反而不黏枕头✨",
      "评论区说说你们最近踩过最离谱的护肤雷是啥？",
    ].join("\n\n");

    const report = analyzeAiFlavor(natural);
    expect(report.aiScore).toBe(0);
    expect(report.humanScore).toBe(100);
    expect(report.level).toBe("low");
    expect(report.issues).toHaveLength(0);
    expect(report.metrics.humanSignals.length).toBeGreaterThanOrEqual(3);
  });

  it("detects dense long paragraphs and splits them cleanly", () => {
    const dense =
      "早上起床之后发现脸上干到起皮，于是我赶紧把化妆水拍了两遍。接着又厚涂了一层修护面霜，等了大概十分钟才上防晒。结果出门吹了半小时冷风居然完全没卡粉，连鼻翼两侧平时最容易斑驳的地方都很服帖，真是让我太惊喜了。";
    const report = analyzeAiFlavor(dense);
    expect(report.metrics.longParagraphCount).toBe(1);
    expect(report.issues.some((i) => i.id === "fmt-long-paragraph")).toBe(true);

    const split = splitDenseParagraphs(dense, 70);
    expect(split.splitCount).toBe(1);
    expect(split.text.split("\n\n").length).toBeGreaterThanOrEqual(2);
  });

  it("supports single-issue deterministic replacement and markdown stripping", () => {
    const raw = "**重点提醒**：总而言之，这款精华值得一试。";
    const afterBold = replaceAiIssue(raw, "fmt-markdown-bold");
    expect(afterBold).not.toContain("**");
    expect(afterBold).toContain("重点提醒");

    const afterCliche = replaceAiIssue(afterBold, "cliche-zongeryanzhi");
    expect(afterCliche).not.toContain("总而言之");
    expect(afterCliche).toContain("一句话总结：");

    const mdClean = stripMarkdownArtifacts("### 标题\n- 第一条\n**加粗**");
    expect(mdClean.cleanedCount).toBe(3);
    expect(mdClean.text).toContain("标题");
    expect(mdClean.text).toContain("· 第一条");
    expect(mdClean.text).toContain("加粗");
  });

  it("humanizeNoteText reduces AI score and reports detailed before/after metrics", () => {
    const aiDraft = [
      "### 通勤护肤推荐",
      "在这个快节奏的时代，**修护屏障**非常重要。首先，它可以为您赋能；其次，值得一提的是它无与伦比。综上所述，赶紧收藏起来吧！让我们一起变美吧！",
    ].join("\n\n");

    const res = humanizeNoteText(aiDraft);
    expect(res.clichesReplaced).toBeGreaterThanOrEqual(5);
    expect(res.markdownCleaned).toBeGreaterThanOrEqual(2);
    expect(res.afterReport.aiScore).toBeLessThan(res.beforeReport.aiScore);
    expect(res.text).not.toContain("**");
    expect(res.text).not.toContain("###");
    expect(res.text).not.toContain("综上所述");
    expect(res.text).not.toContain("让我们一起");
  });

  it("preserves rewriteDeAI and aiFlavorCount compatibility", () => {
    expect(aiFlavorCount("总而言之综上所述")).toBeGreaterThanOrEqual(2);
    const rewritten = rewriteDeAI("总而言之，**重点**如下。希望这篇笔记对你有所帮助！");
    expect(rewritten).toContain("一句话总结：");
    expect(rewritten).not.toContain("**");
    expect(rewritten).not.toContain("希望这篇笔记");
  });
});
