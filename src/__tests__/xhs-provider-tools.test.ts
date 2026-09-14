import { describe, expect, it } from "vitest";
import { LocalProvider } from "../providers/local";
import { OpenAIProvider } from "../providers/openai";
import type { ToolCall } from "../domain/xhs/registry";
import { DEFAULT_PROFILE } from "../domain/generator";
import type { Note, PerformanceRecord } from "../domain/types";

const PROFILE = { ...DEFAULT_PROFILE, contentTrack: "美妆个护", productName: "保湿精华" };

const NOTE: Note = {
  id: "n1",
  track: "美妆个护",
  goal: "种草",
  topicTitle: "主题",
  selectedTitle: "标题",
  bodyText: "正文要点一二三",
  tags: ["护肤"],
  coverText: "",
  commentGuide: "",
  status: "published",
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

const RECORD: PerformanceRecord = {
  id: "r1",
  noteId: "n1",
  viewCount: 1000,
  likeCount: 40,
  favoriteCount: 30,
  commentCount: 10,
  shareCount: 5,
  followerGrowth: 2,
  note: "",
  recordedAt: Date.now(),
};

const CTX = { profile: PROFILE, notes: [NOTE], records: [RECORD], packages: {} };

const CALLS: ToolCall[] = [
  { tool: "buddy", input: CTX },
  { tool: "audit", input: CTX },
  {
    tool: "positioning",
    input: { track: "美妆个护", audience: "学生党", strength: "", product: "精华", tone: "" },
  },
  { tool: "hotspot", input: { profile: PROFILE, goal: "种草", count: 4 } },
  { tool: "titles", input: { topic: "平价防晒", goal: "测评", track: "美妆个护", count: 4 } },
  { tool: "writer", input: { profile: PROFILE, goal: "种草", topic: "精华实测" } },
  { tool: "cover", input: { title: "精华实测", goal: "种草", track: "美妆个护" } },
  { tool: "layout", input: { title: "标题", bodyText: "要点一\n要点二\n要点三", tags: [], goal: "种草" } },
  { tool: "imaging", input: { topic: "精华实测", goal: "种草", track: "美妆个护", pageCount: 3 } },
  { tool: "analytics", input: { note: NOTE, records: [RECORD] } },
];

describe("providers runTool", () => {
  const local = new LocalProvider();

  it("LocalProvider 十个工具全部分发成功", async () => {
    for (const call of CALLS) {
      const result = await local.runTool(call);
      expect(result).toBeTruthy();
    }
  });

  it("buddy 返回阶段与行动，writer 返回可保存正文", async () => {
    const buddy = await local.runTool({ tool: "buddy", input: CTX });
    expect(buddy.stage.length).toBeGreaterThan(0);
    expect(buddy.actions.length).toBeGreaterThan(0);

    const writer = await local.runTool({
      tool: "writer",
      input: { profile: PROFILE, goal: "教程", topic: "精华手法教程" },
    });
    expect(writer.bodyText.length).toBeGreaterThan(10);
    expect(writer.outline.length).toBeGreaterThan(0);
    expect(writer.tags.length).toBeGreaterThan(0);
  });

  it("OpenAIProvider 模型失败时降级本地引擎（结构完整）", async () => {
    const broken = new OpenAIProvider({
      provider: "openai",
      baseUrl: "http://localhost:1",
      model: "x",
      apiKey: "",
    });
    for (const call of CALLS) {
      const result = await broken.runTool(call);
      expect(result).toBeTruthy();
    }
  });

  it("OpenAIProvider 解析模型 JSON 并兜底缺失字段", async () => {
    const provider = new OpenAIProvider({
      provider: "openai",
      baseUrl: "http://mock",
      model: "mock",
      apiKey: "",
    });
    // 直接测 normalize 路径：模拟模型返回不完整 JSON
    const raw = {
      statement: "模型定位",
      pillars: [{ name: "干货", share: 100, goal: "教程" }],
    };
    const { normalizeToolResult } = await import("../providers/local");
    const merged = normalizeToolResult(
      { tool: "positioning", input: { track: "美妆个护", audience: "", strength: "", product: "", tone: "" } },
      raw,
    );
    expect(merged).toBeTruthy();
    expect((merged as { statement: string }).statement).toBe("模型定位");
    expect((merged as { growthPath: unknown[] }).growthPath.length).toBe(3);
    void provider;
  });
});
