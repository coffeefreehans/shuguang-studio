import { describe, expect, it } from "vitest";
import { generateAuditReport, normalizeAuditReport } from "../domain/xhs/audit";
import { generateNoteDiagnosis, normalizeNoteDiagnosis } from "../domain/xhs/analytics";
import { DEFAULT_PROFILE } from "../domain/generator";
import type { AccountProfile, Note, PerformanceRecord } from "../domain/types";

const PROFILE: AccountProfile = {
  ...DEFAULT_PROFILE,
  accountName: "测试号",
  accountPosition: "平价护肤",
  targetAudience: "学生党",
  productName: "保湿精华",
  conversionGoal: "种草",
};

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "n1",
    track: "美妆个护",
    goal: "种草",
    topicTitle: "主题",
    selectedTitle: "保湿精华真的值",
    bodyText: "正文内容，绝对好用百分百回购",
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
    id: "r1",
    noteId,
    viewCount: 1000,
    likeCount: 40,
    favoriteCount: 35,
    commentCount: 8,
    shareCount: 6,
    followerGrowth: 5,
    note: "",
    recordedAt: Date.now(),
    ...overrides,
  };
}

const CTX = { profile: PROFILE, notes: [] as Note[], records: [] as PerformanceRecord[], packages: {} };

describe("xhs-account-audit", () => {
  it("空账号：定位/储备/数据低分，给出下一步工具", () => {
    const r = generateAuditReport(CTX);
    expect(r.overallScore).toBeLessThan(50);
    expect(r.dimensions.length).toBe(6);
    expect(r.nextToolId).toBe("hotspot");
    expect(r.dimensions.find((d) => d.key === "data")?.findings[0]).toContain("没有回填");
  });

  it("档案完整 + 数据健康 → 高分且无风险项", () => {
    const notes = Array.from({ length: 20 }, (_, i) =>
      makeNote({ id: `n${i}`, status: "published", bodyText: "干净正文没有敏感词" }),
    );
    const records = notes.map((n, i) =>
      makeRecord(n.id, { id: `r${i}`, likeCount: 60, favoriteCount: 60, commentCount: 15 }),
    );
    const r = generateAuditReport({ ...CTX, notes, records });
    expect(r.overallScore).toBeGreaterThan(60);
    expect(r.topRisks).toEqual(["暂无明显风险项"]);
  });

  it("敏感词扣分并进入风险清单", () => {
    // 整体健康的账号里混入一篇敏感词笔记：合规应是唯一短板并进入 topRisks
    const notes = [
      makeNote({ id: "bad", status: "published", bodyText: "这个是绝对的第一名，百分百有效" }),
      ...Array.from({ length: 19 }, (_, i) =>
        makeNote({
          id: `n${i}`,
          status: "published",
          selectedTitle: `保湿精华分享 ${i}`,
          bodyText: "干净正文没有敏感词",
        }),
      ),
    ];
    const records = notes.map((n, i) =>
      makeRecord(n.id, { id: `r${i}`, likeCount: 60, favoriteCount: 60, commentCount: 15 }),
    );
    const r = generateAuditReport({ ...CTX, notes, records });
    const compliance = r.dimensions.find((d) => d.key === "compliance");
    expect(compliance?.score).toBeLessThan(75);
    expect(compliance?.status).not.toBe("good");
    expect(r.topRisks.some((t) => t.includes("合规"))).toBe(true);
  });

  it("normalize：分数以本地为准，LLM 只覆盖文字", () => {
    const base = generateAuditReport(CTX);
    const merged = normalizeAuditReport(
      { summary: "模型结论", dimensions: [{ key: "data", suggestions: ["模型建议"] }] },
      CTX,
    );
    expect(merged.summary).toBe("模型结论");
    expect(merged.overallScore).toBe(base.overallScore);
    const data = merged.dimensions.find((d) => d.key === "data");
    expect(data?.suggestions).toEqual(["模型建议"]);
    // 未提及维度保留本地
    const reserve = merged.dimensions.find((d) => d.key === "reserve");
    expect(reserve).toEqual(base.dimensions.find((d) => d.key === "reserve"));
  });
});

describe("xhs-note-analytics", () => {
  it("无数据时给回填引导", () => {
    const d = generateNoteDiagnosis({ note: makeNote({ status: "published" }), records: [] });
    expect(d.hasData).toBe(false);
    expect(d.verdict).toContain("回填");
  });

  it("健康数据：全部达标，产出规律而非问题", () => {
    const d = generateNoteDiagnosis({
      note: makeNote({ goal: "清单" }),
      records: [makeRecord("n1")],
    });
    expect(d.hasData).toBe(true);
    expect(d.problems.length).toBe(0);
    expect(d.strengths.length).toBeGreaterThanOrEqual(2);
    expect(d.rules.length).toBeGreaterThan(0);
    expect(d.score).toBeGreaterThan(50);
  });

  it("低互动数据：定位点击率问题并路由到标题工具", () => {
    const d = generateNoteDiagnosis({
      note: makeNote({ status: "published" }),
      records: [makeRecord("n1", { viewCount: 2000, likeCount: 10, favoriteCount: 4, commentCount: 1 })],
    });
    expect(d.problems.some((p) => p.area === "点击率" && p.toolId === "titles")).toBe(true);
    expect(d.problems.some((p) => p.area === "收藏转化")).toBe(true);
    expect(d.verdict).toContain("点击率");
  });

  it("收藏高于点赞时沉淀工具型规律", () => {
    const d = generateNoteDiagnosis({
      note: makeNote(),
      records: [makeRecord("n1", { likeCount: 10, favoriteCount: 40 })],
    });
    expect(d.rules.some((r) => r.includes("工具型"))).toBe(true);
  });

  it("多记录取累计值", () => {
    const d = generateNoteDiagnosis({
      note: makeNote(),
      records: [makeRecord("n1", { viewCount: 500 }), makeRecord("n1", { id: "r2", viewCount: 500 })],
    });
    expect(d.totals.views).toBe(1000);
  });

  it("normalize：LLM 问题与本地问题合并去重", () => {
    const input = {
      note: makeNote({ status: "published" as const }),
      records: [makeRecord("n1", { viewCount: 2000, likeCount: 10, favoriteCount: 4, commentCount: 1 })],
    };
    const base = generateNoteDiagnosis(input);
    const merged = normalizeNoteDiagnosis(
      {
        verdict: "模型结论",
        problems: [
          {
            area: "点击率",
            severity: "critical",
            evidence: "模型证据",
            diagnosis: "模型诊断",
            fix: "模型改进",
            toolId: "titles",
          },
        ],
        rules: ["模型规律"],
      },
      input,
    );
    expect(merged.verdict).toBe("模型结论");
    expect(merged.rules).toEqual(["模型规律"]);
    // 点击率被 LLM 覆盖
    const ctr = merged.problems.find((p) => p.area === "点击率");
    expect(ctr?.diagnosis).toBe("模型诊断");
    // 本地发现但 LLM 遗漏的收藏转化问题被保留
    expect(merged.problems.some((p) => p.area === "收藏转化")).toBe(true);
    expect(base.problems.length).toBeGreaterThan(0);
  });
});
