import { describe, expect, it } from "vitest";
import {
  extractCoreWord,
  generateKeywordPlan,
  normalizeKeywordPlan,
} from "../domain/xhs/keywords";
import { runToolLocal } from "../providers/local";

describe("xhs-keywords", () => {
  it("核心词提取：去修饰留主干", () => {
    expect(extractCoreWord("平价防晒实测")).toBe("防晒");
    expect(extractCoreWord("保姆级新手眼妆教程")).toBe("眼妆");
    expect(extractCoreWord("学生党笔记本推荐合集")).toBe("笔记本");
    // 全被剥完时回退主题前 6 字
    expect(extractCoreWord("避坑实测")).toBe("避坑实测".slice(0, 6));
  });

  it("产出四类关键词与埋词位置", () => {
    const plan = generateKeywordPlan({
      topic: "平价防晒实测",
      goal: "测评",
      track: "美妆个护",
      audience: "学生党",
      product: "水感防晒霜",
    });
    const types = new Set(plan.keywords.map((k) => k.type));
    expect(types.has("核心词")).toBe(true);
    expect(types.has("长尾词")).toBe(true);
    expect(types.has("场景词")).toBe(true);
    expect(types.has("人群词")).toBe(true);
    expect(plan.keywords.length).toBeGreaterThanOrEqual(7);
    expect(plan.coreWord).toBe("防晒");
    // 每个词都有埋放位置与理由
    expect(plan.keywords.every((k) => k.placement.length > 0)).toBe(true);
    expect(plan.keywords.every((k) => k.reason.length > 5)).toBe(true);
    // 需求/竞争在 0-100
    expect(plan.keywords.every((k) => k.demand >= 0 && k.demand <= 100)).toBe(true);
    expect(plan.keywords.every((k) => k.competition >= 0 && k.competition <= 100)).toBe(true);
  });

  it("标题句式与标签包含核心词", () => {
    const plan = generateKeywordPlan({ topic: "防晒实测", goal: "测评" });
    expect(plan.titlePatterns.length).toBeGreaterThanOrEqual(2);
    expect(plan.titlePatterns.every((p) => p.includes("防晒"))).toBe(true);
    expect(plan.tagSuggestions).toContain("防晒");
    expect(plan.bodyPlacement).toContain("防晒");
    expect(plan.tips.length).toBeGreaterThanOrEqual(3);
  });

  it("同输入产出同结果（确定性）", () => {
    const input = { topic: "宿舍好物清单", goal: "清单" as const, audience: "学生党" };
    expect(generateKeywordPlan(input)).toEqual(generateKeywordPlan(input));
  });

  it("normalize：LLM 词表校验后覆盖，缺失回退本地", () => {
    const input = { topic: "平价防晒实测", goal: "测评" as const };
    const merged = normalizeKeywordPlan(
      {
        coreWord: "防晒霜",
        keywords: [
          { word: "防晒霜推荐", type: "长尾词", demand: 90, competition: 20, placement: ["标题", "正文"], reason: "模型理由" },
          { word: "", demand: 80 },
          { word: "无效竞争词", demand: "高", competition: 999 },
        ],
        tagSuggestions: ["#防晒霜", "#学生党必备"],
      },
      input,
    );
    expect(merged.coreWord).toBe("防晒霜");
    expect(merged.keywords[0]).toMatchObject({ word: "防晒霜推荐", type: "长尾词", demand: 90, competition: 20 });
    // 空 word 被过滤，非法 demand 回退默认、competition 钳制到 100
    expect(merged.keywords.some((k) => k.word === "无效竞争词")).toBe(true);
    expect(merged.keywords.find((k) => k.word === "无效竞争词")?.demand).toBe(55);
    expect(merged.keywords.find((k) => k.word === "无效竞争词")?.competition).toBe(100);
    expect(merged.tagSuggestions).toEqual(["#防晒霜", "#学生党必备"]);
    // 未提供的字段保留本地
    expect(merged.tips.length).toBeGreaterThan(0);
    expect(normalizeKeywordPlan(null, input).coreWord).toBe("防晒");
  });

  it("LocalProvider.runTool 支持 keywords", async () => {
    const r = (await runToolLocal({
      tool: "keywords",
      input: { topic: "遮瑕怎么选", goal: "教程" },
    })) as ReturnType<typeof generateKeywordPlan>;
    expect(r.coreWord).toBe("遮瑕");
    expect(r.keywords.length).toBeGreaterThan(0);
  });
});
