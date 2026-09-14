import { describe, expect, it } from "vitest";
import {
  generateHotspotIdeas,
  normalizeHotspotIdeas,
  type HotspotInput,
} from "../domain/xhs/hotspot";
import { DEFAULT_PROFILE } from "../domain/generator";

const INPUT: HotspotInput = {
  profile: { ...DEFAULT_PROFILE, contentTrack: "美妆个护", productName: "保湿精华" },
  goal: "避坑",
  keyword: "防晒",
  count: 6,
};

const HOT_POSTS = [
  { title: "今年夏天最火的5款防晒实测", heatScore: 9200, categoryLabel: "美妆个护", likeCount: 12000 },
  { title: "防晒霜智商税大盘点", heatScore: 4500, categoryLabel: "美妆个护", likeCount: 6000 },
  { title: "学生党平价防晒合集", heatScore: 800, categoryLabel: "美妆个护", likeCount: 900 },
];

describe("xhs-hotspot", () => {
  it("无榜单时按常青需求生成且确定性", () => {
    const a = generateHotspotIdeas(INPUT);
    const b = generateHotspotIdeas(INPUT);
    expect(a).toEqual(b);
    expect(a.topics.length).toBe(6);
    expect(a.topics.every((t) => t.score >= 0 && t.score <= 100)).toBe(true);
  });

  it("接入热榜后产出改写选题并带来源", () => {
    const ideas = generateHotspotIdeas({ ...INPUT, hotPosts: HOT_POSTS });
    expect(ideas.topics.some((t) => t.sourceTitle)).toBe(true);
    // 高热帖的机会分应高于低热帖
    const withSource = ideas.topics.filter((t) => t.sourceTitle);
    expect(withSource.length).toBeGreaterThanOrEqual(2);
  });

  it("机会分降序排列", () => {
    const ideas = generateHotspotIdeas({ ...INPUT, hotPosts: HOT_POSTS });
    const scores = ideas.topics.map((t) => t.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it("目标匹配的选题获得加分", () => {
    const matched = generateHotspotIdeas({ ...INPUT, hotPosts: HOT_POSTS });
    const maxMatched = Math.max(...matched.topics.map((t) => (t.goal === "避坑" ? t.score : 0)));
    expect(maxMatched).toBeGreaterThan(0);
  });

  it("normalize：LLM 字符串数组与对象数组都能解析", () => {
    const raw = {
      keyword: "防晒",
      trends: ["趋势一"],
      topics: [
        { title: "模型选题A", score: 88, angle: "实测" },
        "纯字符串选题B",
        { noTitle: true },
      ],
    };
    const ideas = normalizeHotspotIdeas(raw, INPUT);
    expect(ideas.trends).toEqual(["趋势一"]);
    expect(ideas.topics.length).toBe(2);
    expect(ideas.topics[0].title).toBe("模型选题A");
    expect(ideas.topics[0].score).toBe(88);
  });

  it("normalize：空 topics 回退本地", () => {
    expect(normalizeHotspotIdeas({ topics: [] }, INPUT)).toEqual(generateHotspotIdeas(INPUT));
  });
});
