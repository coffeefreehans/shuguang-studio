import { describe, expect, it } from "vitest";
import { generateAdvice } from "../domain/review";
import type { Note, PerformanceRecord } from "../domain/types";

function note(id: string, title: string): Note {
  return {
    id,
    track: "美妆个护",
    goal: "种草",
    topicTitle: title,
    selectedTitle: title,
    bodyText: "body",
    tags: [],
    coverText: "",
    commentGuide: "",
    status: "published",
    createdAt: 0,
    updatedAt: 0,
  };
}

function record(
  noteId: string,
  over: Partial<PerformanceRecord> = {},
): PerformanceRecord {
  return {
    id: noteId + "-r",
    noteId,
    viewCount: 100,
    likeCount: 10,
    favoriteCount: 5,
    commentCount: 1,
    shareCount: 1,
    followerGrowth: 0,
    note: "",
    recordedAt: 0,
    ...over,
  };
}

describe("generateAdvice", () => {
  it("returns empty for no records", () => {
    expect(generateAdvice([], [])).toEqual([]);
  });

  it("highlights best and worst notes", () => {
    const notes = [note("a", "好内容"), note("b", "差内容")];
    const records = [
      record("a", { likeCount: 50, favoriteCount: 30 }),
      record("b", { likeCount: 1, favoriteCount: 0 }),
    ];
    const advice = generateAdvice(records, notes);
    const texts = advice.map((a) => a.text).join("");
    expect(texts).toContain("好内容");
    expect(texts).toContain("差内容");
    expect(advice.some((a) => a.kind === "positive")).toBe(true);
    expect(advice.some((a) => a.kind === "warning")).toBe(true);
  });

  it("mentions high favorite rate as a positive signal", () => {
    const notes = [note("a", "清单")]
    const records = [record("a", { viewCount: 100, favoriteCount: 30 })]
    const advice = generateAdvice(records, notes)
    expect(advice.some((a) => a.text.includes("收藏率最高"))).toBe(true)
  })
})
