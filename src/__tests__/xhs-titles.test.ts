import { describe, expect, it } from "vitest";
import {
  generateTitleBatch,
  gradeOf,
  normalizeTitleBatch,
  scoreTitle,
  type TitleInput,
} from "../domain/xhs/titles";

const INPUT: TitleInput = {
  topic: "平价防晒怎么选",
  goal: "测评",
  track: "美妆个护",
  audience: "学生党",
  product: "防晒霜",
  count: 6,
};

describe("xhs-title scoreTitle", () => {
  it("强标题得分高于弱标题", () => {
    const strong = scoreTitle("为什么你的防晒总是白涂？5个真相没人说");
    const weak = scoreTitle("防晒");
    expect(strong.score).toBeGreaterThan(weak.score);
    expect(gradeOf(weak.score)).toBe("C");
  });

  it("四维分项都在上限内", () => {
    const { breakdown } = scoreTitle("别再乱买了！3款防晒霜实测30天，第2款绝了");
    expect(breakdown.hook).toBeLessThanOrEqual(30);
    expect(breakdown.length).toBeLessThanOrEqual(20);
    expect(breakdown.emotion).toBeLessThanOrEqual(25);
    expect(breakdown.specificity).toBeLessThanOrEqual(25);
  });

  it("超长标题给出折叠建议", () => {
    const r = scoreTitle("这是一个特别特别特别特别长的小红书标题已经超过了二十个字的限制");
    expect(r.suggestion).toContain("折叠");
  });

  it("评分是纯函数", () => {
    const t = "亲测30天的防晒清单，照抄不踩雷";
    expect(scoreTitle(t)).toEqual(scoreTitle(t));
  });

  it("gradeOf 分档正确", () => {
    expect(gradeOf(85)).toBe("S");
    expect(gradeOf(72)).toBe("A");
    expect(gradeOf(60)).toBe("B");
    expect(gradeOf(30)).toBe("C");
  });
});

describe("xhs-title generateTitleBatch", () => {
  it("生成指定数量且按分数降序", () => {
    const batch = generateTitleBatch(INPUT);
    expect(batch.candidates.length).toBeGreaterThanOrEqual(6);
    const scores = batch.candidates.map((c) => c.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it("相同输入产出相同结果", () => {
    expect(generateTitleBatch(INPUT)).toEqual(generateTitleBatch(INPUT));
  });

  it("候选覆盖多种风格", () => {
    const batch = generateTitleBatch(INPUT);
    const styles = new Set(batch.candidates.map((c) => c.style));
    expect(styles.size).toBeGreaterThanOrEqual(4);
  });
});

describe("xhs-title normalizeTitleBatch", () => {
  it("LLM 候选被重新评分排序", () => {
    const raw = {
      topic: "平价防晒怎么选",
      candidates: [
        { text: "防晒霜避坑！这5种别买", style: "反差劝退型" },
        { text: "", style: "空候选应被过滤" },
        "纯字符串候选也能识别",
      ],
    };
    const batch = normalizeTitleBatch(raw, INPUT);
    expect(batch.candidates.length).toBe(2);
    expect(batch.candidates[0].score).toBeGreaterThanOrEqual(batch.candidates[1].score);
    expect(batch.candidates.every((c) => c.breakdown !== undefined)).toBe(true);
  });

  it("非法输入回退本地引擎", () => {
    const fallback = normalizeTitleBatch(null, INPUT);
    expect(fallback.candidates.length).toBeGreaterThan(0);
    expect(fallback).toEqual(generateTitleBatch(INPUT));
  });
});
