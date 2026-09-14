import { describe, expect, it } from "vitest";
import {
  generatePositioningPlan,
  normalizePositioningPlan,
  type PositioningInput,
} from "../domain/xhs/positioning";

const INPUT: PositioningInput = {
  track: "美妆个护",
  accountName: "测试号",
  audience: "护肤新手",
  strength: "成分党，5 年从业",
  product: "自有精华",
  tone: "",
};

describe("xhs-positioning", () => {
  it("产出完整定位方案且确定性", () => {
    const a = generatePositioningPlan(INPUT);
    const b = generatePositioningPlan(INPUT);
    expect(a).toEqual(b);
    expect(a.statement.length).toBeGreaterThan(6);
    expect(a.persona.personaName.length).toBeGreaterThan(0);
    expect(a.segments.length).toBeGreaterThanOrEqual(3);
    expect(a.growthPath.length).toBe(3);
  });

  it("内容支柱占比合计为 100", () => {
    const plan = generatePositioningPlan(INPUT);
    const total = plan.pillars.reduce((s, p) => s + p.share, 0);
    expect(total).toBe(100);
  });

  it("赛道人设有差异化映射", () => {
    const beauty = generatePositioningPlan({ ...INPUT, track: "美妆个护" });
    const travel = generatePositioningPlan({ ...INPUT, track: "旅行探店" });
    expect(beauty.persona.personaName).not.toBe(travel.persona.personaName);
  });

  it("空输入也能兜底生成", () => {
    const plan = generatePositioningPlan({ track: "", audience: "", strength: "", product: "", tone: "" });
    expect(plan.statement).toContain("综合分享");
  });

  it("normalize：LLM 部分字段覆盖 + 占比归一化", () => {
    const raw = {
      statement: "模型给出的定位",
      persona: { personaName: "成分课代表" },
      pillars: [
        { name: "干货", share: 60, goal: "教程" },
        { name: "种草", share: 40, goal: "种草" },
      ],
      risks: ["风险一"],
    };
    const plan = normalizePositioningPlan(raw, INPUT);
    expect(plan.statement).toBe("模型给出的定位");
    expect(plan.persona.personaName).toBe("成分课代表");
    // 未覆盖的字段保留本地结果
    expect(plan.growthPath.length).toBe(3);
    expect(plan.risks).toEqual(["风险一"]);
    const total = plan.pillars.reduce((s, p) => s + p.share, 0);
    expect(total).toBe(100);
  });

  it("normalize：完全非法输入回退本地", () => {
    expect(normalizePositioningPlan("not-json", INPUT)).toEqual(generatePositioningPlan(INPUT));
  });
});
