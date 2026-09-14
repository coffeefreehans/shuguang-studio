import { describe, expect, it } from "vitest";
import { computeInsights } from "../domain/xhs/insights";
import type { Note, PerformanceRecord } from "../domain/types";

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n1",
    track: "美妆个护",
    goal: "种草",
    topicTitle: "主题",
    selectedTitle: "标题",
    bodyText: "正文",
    tags: ["防晒"],
    coverText: "",
    commentGuide: "",
    status: "published",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

function makeRecord(noteId: string, overrides: Partial<PerformanceRecord> = {}): PerformanceRecord {
  return {
    id: "r1",
    noteId,
    viewCount: 1000,
    likeCount: 40,
    favoriteCount: 30,
    commentCount: 10,
    shareCount: 5,
    followerGrowth: 3,
    note: "",
    recordedAt: Date.now(),
    ...overrides,
  };
}

describe("insights", () => {
  it("无数据时给引导文案", () => {
    const r = computeInsights([makeNote()], []);
    expect(r.hasData).toBe(false);
    expect(r.summary).toContain("回填");
  });

  it("趋势按天聚合且升序", () => {
    const d1 = new Date(); d1.setHours(10);
    const d2 = new Date(); d2.setHours(11);
    const records = [
      makeRecord("n1", { recordedAt: d2.getTime(), viewCount: 400, likeCount: 20 }),
      makeRecord("n2", { id: "r2", noteId: "n2", recordedAt: d1.getTime(), viewCount: 600, likeCount: 30 }),
      makeRecord("n1", { id: "r3", recordedAt: d1.getTime(), viewCount: 500, likeCount: 25 }),
    ];
    const r = computeInsights([makeNote(), makeNote({ id: "n2" })], records);
    expect(r.hasData).toBe(true);
    // 同一天的多条记录合并为一点
    expect(r.trend.length).toBe(1);
    expect(r.trend[0].views).toBe(1500);
    expect(r.trend[0].likes).toBe(75);
  });

  it("话题聚合：按平均点赞率排序", () => {
    const notes = [
      makeNote({ id: "n1", tags: ["防晒", "测评"] }),
      makeNote({ id: "n2", tags: ["防晒"] }),
      makeNote({ id: "n3", tags: ["眼妆"] }),
    ];
    const records = [
      makeRecord("n1", { viewCount: 1000, likeCount: 100 }), // 10%
      makeRecord("n2", { id: "r2", noteId: "n2", viewCount: 1000, likeCount: 50 }), // 5%
      makeRecord("n3", { id: "r3", noteId: "n3", viewCount: 1000, likeCount: 10 }), // 1%
    ];
    const r = computeInsights(notes, records);
    expect(r.topTags[0].tag).toBe("测评"); // 单篇 10% 高于防晒均值 7.5%
    const sunscreen = r.topTags.find((t) => t.tag === "防晒")!;
    expect(sunscreen.count).toBe(2);
    expect(sunscreen.avgLikeRate).toBeCloseTo(0.075);
    expect(r.topTags.find((t) => t.tag === "眼妆")?.avgLikeRate).toBeCloseTo(0.01);
  });

  it("Top 笔记按互动率排序且限 5 条", () => {
    const notes = Array.from({ length: 7 }, (_, i) =>
      makeNote({ id: `n${i}`, selectedTitle: `笔记${i}` }),
    );
    const records = notes.map((n, i) =>
      makeRecord(n.id, { id: `r${i}`, viewCount: 1000, likeCount: (7 - i) * 10 }),
    );
    const r = computeInsights(notes, records);
    expect(r.topNotes.length).toBe(5);
    expect(r.topNotes[0].title).toBe("笔记0");
    expect(r.topNotes[0].likeRate).toBeCloseTo(0.07);
  });

  it("summary 包含最佳话题与趋势判断", () => {
    const notes = [makeNote({ tags: ["防晒"] }), makeNote({ id: "n2", tags: ["防晒"] })];
    const yesterday = Date.now() - 86400000;
    const records = [
      makeRecord("n1", { recordedAt: yesterday, viewCount: 1000, likeCount: 20 }),
      makeRecord("n2", { id: "r2", noteId: "n2", viewCount: 1000, likeCount: 60 }),
    ];
    const r = computeInsights(notes, records);
    expect(r.summary).toContain("防晒");
    expect(r.trend.length).toBe(2);
  });
});
