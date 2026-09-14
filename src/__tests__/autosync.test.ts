import { describe, expect, it } from "vitest";
import {
  isAutoSyncedToday,
  matchCreatorNotes,
  toPerformanceRecord,
  type CreatorNoteStats,
} from "../domain/xhs/autoSync";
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

function makeStats(title: string, noteId = "a".repeat(24)): CreatorNoteStats {
  return { noteId, title, views: 1000, likes: 50, favorites: 30, comments: 8, shares: 4, publishedLabel: "" };
}

describe("autoSync", () => {
  it("标题精确匹配", () => {
    const { matched, unmatched } = matchCreatorNotes(
      [makeNote(), makeNote({ id: "n2", selectedTitle: "防晒测评" })],
      [makeStats("保湿精华真的值"), makeStats("防晒测评", "b".repeat(24))],
    );
    expect(matched).toHaveLength(2);
    expect(unmatched).toHaveLength(0);
  });

  it("包含匹配（发布时补了话题后缀）", () => {
    const { matched } = matchCreatorNotes(
      [makeNote({ selectedTitle: "保湿精华真的值" })],
      [makeStats("保湿精华真的值｜护肤分享")],
    );
    expect(matched).toHaveLength(1);
  });

  it("未匹配的进 unmatched", () => {
    const { matched, unmatched } = matchCreatorNotes(
      [makeNote()],
      [makeStats("完全无关的标题", "c".repeat(24))],
    );
    expect(matched).toHaveLength(0);
    expect(unmatched[0].title).toBe("完全无关的标题");
  });

  it("同一本地笔记不被重复匹配", () => {
    const { matched } = matchCreatorNotes(
      [makeNote()],
      [makeStats("保湿精华真的值"), makeStats("保湿精华真的值", "d".repeat(24))],
    );
    expect(matched).toHaveLength(1);
  });

  it("今日已同步判定 + 记录生成", () => {
    const rec = toPerformanceRecord(makeStats("标题"), "n1");
    expect(rec.note.startsWith("auto:")).toBe(true);
    expect(rec.viewCount).toBe(1000);
    expect(isAutoSyncedToday("n1", [rec])).toBe(true);
    expect(isAutoSyncedToday("n1", [])).toBe(false);
    const old = { ...rec, recordedAt: Date.now() - 2 * 86400000 };
    expect(isAutoSyncedToday("n1", [old])).toBe(false);
  });
});
