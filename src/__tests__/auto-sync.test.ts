/**
 * 自动复盘同步领域逻辑测试：创作者数据 ↔ 内容库标题匹配、当日去重、记录转换。
 * 对应 UI：复盘页「数据自动同步」卡片与静默同步。
 */
import { describe, expect, it } from "vitest";
import {
  isAutoSyncedToday,
  matchCreatorNotes,
  toPerformanceRecord,
  type CreatorNoteStats,
} from "../domain/xhs/autoSync";
import type { Note } from "../domain/types";

const localNotes: Note[] = [
  {
    id: "n1",
    track: "美妆个护",
    goal: "种草",
    topicTitle: "t1",
    selectedTitle: "秋冬保湿不踩雷，干皮自救指南",
    bodyText: "",
    tags: [],
    coverText: "",
    commentGuide: "",
    status: "published",
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "n2",
    track: "美妆个护",
    goal: "教程",
    topicTitle: "t2",
    selectedTitle: "三步画出伪素颜妆容",
    bodyText: "",
    tags: [],
    coverText: "",
    commentGuide: "",
    status: "published",
    createdAt: 1,
    updatedAt: 1,
  },
];

function stats(partial: Partial<CreatorNoteStats>): CreatorNoteStats {
  return {
    noteId: "x1",
    title: "",
    views: 100,
    likes: 10,
    favorites: 5,
    comments: 2,
    shares: 1,
    publishedLabel: "昨天",
    ...partial,
  };
}

describe("matchCreatorNotes 标题匹配", () => {
  it("精确匹配优先", () => {
    const { matched, unmatched } = matchCreatorNotes(localNotes, [
      stats({ noteId: "a", title: "秋冬保湿不踩雷，干皮自救指南" }),
    ]);
    expect(matched).toHaveLength(1);
    expect(matched[0].note.id).toBe("n1");
    expect(unmatched).toHaveLength(0);
  });

  it("标题包含（复制发布时补话题后缀）可匹配", () => {
    const { matched } = matchCreatorNotes(localNotes, [
      stats({ title: "三步画出伪素颜妆容（附色号）" }),
    ]);
    expect(matched[0]?.note.id).toBe("n2");
  });

  it("≥10 字时前 10 字前缀可匹配", () => {
    const { matched } = matchCreatorNotes(localNotes, [
      stats({ title: "秋冬保湿不踩雷，干皮自救指南（修改版）" }),
    ]);
    expect(matched[0]?.note.id).toBe("n1");
  });

  it("匹配不上的进入 unmatched", () => {
    const { matched, unmatched } = matchCreatorNotes(localNotes, [
      stats({ noteId: "a", title: "完全无关的标题" }),
      stats({ noteId: "b", title: "秋冬保湿" }),
      stats({ noteId: "c", title: "秋冬保湿不踩雷，干皮自救指南" }), // 先到先得：短标题占用 n1 后，精确匹配抢不到
    ]);
    // "秋冬保湿" 被 n1 的包含规则匹配；随后的精确候选因 n1 已占用进入 unmatched
    expect(matched.map((m) => m.stats.noteId).sort()).toEqual(["b"]);
    expect(unmatched.map((u) => u.noteId).sort()).toEqual(["a", "c"]);
  });
});

describe("isAutoSyncedToday 当日去重", () => {
  const today = Date.now();

  it("今日已有 auto 记录 → true", () => {
    expect(
      isAutoSyncedToday("n1", [
        { noteId: "n1", note: "auto:同步", recordedAt: today },
      ]),
    ).toBe(true);
  });

  it("非 auto 记录或旧记录 → false", () => {
    expect(
      isAutoSyncedToday("n1", [
        { noteId: "n1", note: "手动填写", recordedAt: today },
        { noteId: "n1", note: "auto:同步", recordedAt: today - 40 * 86400000 },
        { noteId: "other", note: "auto:同步", recordedAt: today },
      ]),
    ).toBe(false);
  });
});

describe("toPerformanceRecord 记录转换", () => {
  it("各维度数据与 auto 标记正确落位", () => {
    const rec = toPerformanceRecord(
      { noteId: "x9", title: "t", views: 111, likes: 22, favorites: 3, comments: 4, shares: 5, publishedLabel: "" },
      "n1",
    );
    expect(rec.noteId).toBe("n1");
    expect(rec.viewCount).toBe(111);
    expect(rec.likeCount).toBe(22);
    expect(rec.favoriteCount).toBe(3);
    expect(rec.commentCount).toBe(4);
    expect(rec.shareCount).toBe(5);
    expect(rec.note.startsWith("auto:")).toBe(true);
    expect(String(rec.id)).toContain("x9");
  });
});
