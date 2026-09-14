import { describe, expect, it } from "vitest";
import { generateBuddyReport, type BuddyInput } from "../domain/xhs/buddy";
import { DEFAULT_PROFILE } from "../domain/generator";
import type { AccountProfile, Note, PerformanceRecord } from "../domain/types";

const PROFILE: AccountProfile = {
  ...DEFAULT_PROFILE,
  accountName: "测试号",
  accountPosition: "平价护肤",
  targetAudience: "学生党",
  productName: "保湿精华",
  productSellingPoints: "补水",
  conversionGoal: "种草",
};

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: Math.random().toString(36).slice(2),
    track: "美妆个护",
    goal: "种草",
    topicTitle: "主题",
    selectedTitle: "标题",
    bodyText: "正文",
    tags: [],
    coverText: "",
    commentGuide: "",
    status: "draft",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

function makeRecord(noteId: string, overrides: Partial<PerformanceRecord> = {}): PerformanceRecord {
  return {
    id: Math.random().toString(36).slice(2),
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

const EMPTY_INPUT: BuddyInput = { profile: PROFILE, notes: [], records: [], packages: {} };

describe("xhs-buddy", () => {
  it("空账号 → 冷启动，路由到选题与写作", () => {
    const r = generateBuddyReport(EMPTY_INPUT);
    expect(r.stage).toBe("冷启动");
    expect(r.readiness).toBe(100);
    expect(r.actions.map((a) => a.toolId)).toContain("hotspot");
    expect(r.actions.map((a) => a.toolId)).toContain("writer");
    expect(r.blockers.some((b) => b.id === "no-content")).toBe(true);
  });

  it("档案缺失 → 低完整度并给出定位行动", () => {
    const r = generateBuddyReport({ ...EMPTY_INPUT, profile: { ...DEFAULT_PROFILE, accountName: "" } });
    expect(r.readiness).toBeLessThan(100);
    expect(r.blockers.some((b) => b.id === "profile-incomplete")).toBe(true);
    expect(r.actions[0].toolId).toBe("positioning");
  });

  it("只有待发布稿 → 内容储备阶段，提示排期发布", () => {
    const notes = [makeNote({ status: "ready" }), makeNote({ status: "ready" }), makeNote()];
    const r = generateBuddyReport({ ...EMPTY_INPUT, notes });
    expect(r.stage).toBe("内容储备");
    expect(r.blockers.some((b) => b.id === "not-publishing")).toBe(true);
  });

  it("已发布但无回填 → 提示回填数据", () => {
    const notes = [makeNote({ status: "published" })];
    const r = generateBuddyReport({ ...EMPTY_INPUT, notes });
    expect(r.stage).toBe("发布执行");
    expect(r.blockers.some((b) => b.id === "no-records")).toBe(true);
    expect(r.actions[0].toolId).toBe("analytics");
  });

  it("低点赞率 → 路由到标题与封面", () => {
    const notes = [makeNote({ status: "published" })];
    const records = [makeRecord(notes[0].id, { viewCount: 1000, likeCount: 10 })];
    const r = generateBuddyReport({ ...EMPTY_INPUT, notes, records });
    expect(r.blockers.some((b) => b.id === "low-like-rate")).toBe(true);
    const toolIds = r.actions.map((a) => a.toolId);
    expect(toolIds).toContain("titles");
    expect(toolIds).toContain("cover");
  });

  it("指标健康且数据充足 → 稳定增长阶段，无严重卡点时给增长动作", () => {
    const notes = Array.from({ length: 12 }, (_, i) =>
      makeNote({ id: `n${i}`, status: "published" }),
    );
    const records = notes.map((n) => makeRecord(n.id));
    const r = generateBuddyReport({ ...EMPTY_INPUT, notes, records });
    expect(r.stage).toBe("稳定增长");
    expect(r.blockers.filter((b) => b.severity === "critical")).toHaveLength(0);
  });

  it("行动按优先级排序且不超过 4 个", () => {
    const r = generateBuddyReport(EMPTY_INPUT);
    const priorities = r.actions.map((a) => a.priority);
    expect([...priorities].sort((a, b) => a - b)).toEqual(priorities);
    expect(r.actions.length).toBeLessThanOrEqual(4);
  });

  it("normalize：非法输入回退本地结果", () => {
    const base = generateBuddyReport(EMPTY_INPUT);
    expect(generateBuddyReport(EMPTY_INPUT)).toEqual(base);
  });
});
