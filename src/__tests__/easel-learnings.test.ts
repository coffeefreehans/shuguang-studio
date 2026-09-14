import { describe, expect, it } from "vitest";
import { mergeMemory, memoryPrompt } from "../domain/xhs/memory";
import { runQualityGate } from "../domain/xhs/qualityGate";
import { aiFlavorCount, rewriteDeAI } from "../domain/xhs/deai";
import { FESTIVALS, festivalOfMonth } from "../domain/xhs/festivals";
import type { Note } from "../domain/types";

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n1",
    track: "美妆个护",
    goal: "种草",
    topicTitle: "主题",
    selectedTitle: "保湿精华真的值",
    bodyText: "正文",
    tags: [],
    coverText: "",
    commentGuide: "",
    status: "published",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

describe("memory", () => {
  it("去重合并、新记忆在前、限 10 条", () => {
    const merged = mergeMemory(["清单型点赞率高", "周三发布效果好"], ["清单型点赞率高", "避坑类收藏稳定"], 3);
    expect(merged).toEqual(["避坑类收藏稳定", "清单型点赞率高", "周三发布效果好"]);
    expect(mergeMemory([], Array.from({ length: 15 }, (_, i) => `经验${i}`))).toHaveLength(10);
  });

  it("memoryPrompt 空返回空串", () => {
    expect(memoryPrompt(undefined)).toBe("");
    expect(memoryPrompt(["经验A"])).toContain("1. 经验A");
  });
});

describe("qualityGate", () => {
  it("健康笔记全过", () => {
    const r = runQualityGate(
      makeNote({
        selectedTitle: "保湿精华真的值",
        bodyText: "先说结论".padEnd(150, "，正文内容丰富具体"),
        tags: ["护肤", "精华", "测评"],
        commentGuide: "你们用什么精华？",
      }),
    );
    expect(r.level).toBe("pass");
  });

  it("敏感词判 fail，缺标签/引导判 warn", () => {
    const bad = runQualityGate(makeNote({ bodyText: "这个是绝对的第一名" }));
    expect(bad.level).toBe("fail");
    expect(bad.items.find((i) => i.key === "compliance")?.status).toBe("fail");

    const warn = runQualityGate(makeNote({ tags: [], commentGuide: "", bodyText: "短" }));
    expect(warn.level).toBe("warn");
    expect(warn.items.find((i) => i.key === "tags")?.status).toBe("warn");
  });

  it("正文超 1000 字判 fail", () => {
    const r = runQualityGate(makeNote({ bodyText: "长".repeat(1001) }));
    expect(r.level).toBe("fail");
  });
});

describe("deai", () => {
  it("清洗 AI 套话与空泛收尾", () => {
    const out = rewriteDeAI("总而言之，这款精华值得一试。希望这篇笔记对你有所帮助！赶紧收藏起来吧！");
    expect(out).not.toContain("总而言之");
    expect(out).not.toContain("希望这篇笔记");
    expect(out).toContain("一句话总结");
  });

  it("AI 味计数", () => {
    expect(aiFlavorCount("总而言之综上所述")).toBeGreaterThanOrEqual(2);
    expect(aiFlavorCount("今天逛街买的")).toBe(0);
  });
});

describe("festivals", () => {
  it("11 月有双11，6 月有 618", () => {
    expect(festivalOfMonth(11).some((f) => f.name === "双11")).toBe(true);
    expect(festivalOfMonth(6).some((f) => f.name === "618大促")).toBe(true);
    expect(FESTIVALS.length).toBeGreaterThanOrEqual(14);
  });
});
