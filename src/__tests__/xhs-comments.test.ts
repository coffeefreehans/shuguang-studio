import { describe, expect, it } from "vitest";
import { analyzeComments, classifyComment } from "../domain/xhs/comments";

describe("xhs comments analysis", () => {
  it("意图分类覆盖四类", () => {
    expect(classifyComment("链接发一下")).toBe("购买意向");
    expect(classifyComment("敏感肌怎么选？")).toBe("提问");
    expect(classifyComment("不过持妆一般")).toBe("建议吐槽");
    expect(classifyComment("太好看了爱了")).toBe("好评");
    expect(classifyComment("哈哈")).toBe("其他");
  });

  it("分组计数与选题线索排序", () => {
    const r = analyzeComments([
      { author: "a", content: "求链接", likeCount: 3 },
      { author: "b", content: "多少钱", likeCount: 88 },
      { author: "c", content: "学生党适合哪款？", likeCount: 50 },
      { author: "d", content: "太好看了", likeCount: 10 },
    ]);
    expect(r.total).toBe(4);
    const buy = r.groups.find((g) => g.intent === "购买意向");
    expect(buy?.count).toBe(2);
    // topicSeeds 只收提问类
    expect(r.topicSeeds).toEqual(["学生党适合哪款？"]);
  });

  it("空评论给兜底文案", () => {
    expect(analyzeComments([]).summary).toContain("没有采集到");
  });

  it("summary 含转化与选题信号", () => {
    const r = analyzeComments([
      { author: "a", content: "链接呢", likeCount: 0 },
      { author: "b", content: "怎么用？", likeCount: 0 },
    ]);
    expect(r.summary).toContain("求购买链接");
    expect(r.summary).toContain("提问");
  });
});
