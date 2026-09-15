import { describe, expect, it } from "vitest";
import { generateCoverPlan, normalizeCoverPlan } from "../domain/xhs/cover";
import { generateLayoutPlan, normalizeLayoutPlan } from "../domain/xhs/layout";
import { generateImagePlan, normalizeImagePlan } from "../domain/xhs/imaging";

describe("xhs-cover", () => {
  const plan = generateCoverPlan({
    title: "平价防晒怎么选",
    goal: "种草",
    track: "美妆个护",
    productName: "防晒霜",
  });

  it("产出卖点、主文案与风格方案", () => {
    expect(plan.sellingPoint).toContain("防晒霜");
    // 写死短语库已移除：只有标题输入时，主文案候选就是标题本身
    expect(plan.headlineOptions.length).toBeGreaterThanOrEqual(1);
    expect(plan.headlineOptions).toContain("平价防晒怎么选");
    expect(plan.styles.length).toBeGreaterThanOrEqual(2);
    // 主文案不超过 12 字
    expect(plan.headlineOptions.every((h) => [...h].length <= 12)).toBe(true);
  });

  it("不同目标推荐不同风格", () => {
    const avoid = generateCoverPlan({ title: "防晒避坑", goal: "避坑", track: "美妆个护" });
    expect(avoid.styles[0].name).not.toBe(plan.styles[0].name);
  });

  it("已有封面文案被保留为首个候选", () => {
    const p = generateCoverPlan({ title: "主题", goal: "种草", track: "美妆个护", coverText: "自拟封面" });
    expect(p.headlineOptions[0]).toBe("自拟封面");
  });

  it("normalize：LLM 风格字段校验与回退", () => {
    const merged = normalizeCoverPlan(
      {
        sellingPoint: "模型卖点",
        styles: [{ name: "模型风格", bgColors: ["bad-color", "#FFF1E8"] }],
      },
      { title: "主题", goal: "种草", track: "美妆个护" },
    );
    expect(merged.sellingPoint).toBe("模型卖点");
    expect(merged.styles[0].name).toBe("模型风格");
    expect(merged.styles[0].bgColors).toEqual(["#FFF1E8"]);
    expect(normalizeCoverPlan(null, { title: "t", goal: "种草", track: "x" }).styles.length).toBeGreaterThan(0);
  });
});

describe("xhs-html layout", () => {
  const body = [
    "先说结论：这款防晒值得入。",
    "· 优点一：肤感清爽不闷痘",
    "· 优点二：成膜快不搓泥",
    "· 优点三：防水防汗能撑住夏天",
    "· 缺点：价格略高于同类",
    "· 适合人群：日常通勤党",
    "· 不适合：户外暴晒场景",
    "使用手法：出门前 15 分钟涂够一元硬币大小",
    "补涂建议：随身带喷雾款，两小时补一次",
    "总结：按需求选，别盲目跟风。",
  ].join("\n");

  const plan = generateLayoutPlan({ title: "平价防晒实测", bodyText: body, tags: ["防晒"], goal: "测评" });

  it("首页是封面、末页是互动，比例 3:4", () => {
    expect(plan.ratio).toBe("3:4");
    expect(plan.pages[0].role).toBe("封面");
    expect(plan.pages[plan.pages.length - 1].role).toBe("互动");
  });

  it("内容充足时包含目录页且页码连续", () => {
    expect(plan.pages.some((p) => p.role === "目录")).toBe(true);
    expect(plan.totalPages).toBe(plan.pages.length);
    plan.pages.forEach((p, i) => expect(p.pageNo).toBe(i + 1));
  });

  it("正文要点被完整拆分到页面", () => {
    const contentPages = plan.pages.filter((p) => p.role === "正文");
    expect(contentPages.length).toBeGreaterThanOrEqual(2);
    expect(contentPages.every((p) => p.body.length > 0)).toBe(true);
  });

  it("空正文也能产出最小方案", () => {
    const minimal = generateLayoutPlan({ title: "标题", bodyText: "", tags: [], goal: "种草" });
    expect(minimal.pages.length).toBeGreaterThanOrEqual(2);
  });

  it("normalize：非法页结构回退本地", () => {
    expect(normalizeLayoutPlan({ pages: [] }, { title: "t", bodyText: "b", tags: [], goal: "种草" }).totalPages)
      .toBe(generateLayoutPlan({ title: "t", bodyText: "b", tags: [], goal: "种草" }).totalPages);
    const merged = normalizeLayoutPlan(
      { pages: [{ role: "封面", headline: "模型封面", body: ["要点"], visual: "", bgColor: "#123456" }] },
      { title: "t", bodyText: "b", tags: [], goal: "种草" },
    );
    expect(merged.pages[0].headline).toBe("模型封面");
    expect(merged.pages[0].bgColor).toBe("#123456");
  });
});

describe("xhs-image imaging", () => {
  const plan = generateImagePlan({
    topic: "平价防晒实测",
    goal: "教程",
    track: "美妆个护",
    pageCount: 4,
  });

  it("首页为封面主图，提示词非空", () => {
    expect(plan.assets[0].type).toBe("封面主图");
    expect(plan.assets.every((a) => a.prompt.length > 10)).toBe(true);
    expect(plan.assets.every((a) => a.negativePrompt.length > 0)).toBe(true);
  });

  it("教程类前几页为步骤图", () => {
    expect(plan.assets[1].type).toBe("步骤图");
  });

  it("页数限制在 1-10", () => {
    const over = generateImagePlan({ topic: "t", goal: "种草", track: "x", pageCount: 99 });
    expect(over.assets.length).toBe(10);
  });

  it("赛道风格映射存在差异", () => {
    const travel = generateImagePlan({ topic: "t", goal: "探店", track: "旅行探店" });
    expect(travel.styleName).not.toBe(plan.styleName);
  });

  it("normalize：非法资产被过滤，合法资产保留", () => {
    const merged = normalizeImagePlan(
      {
        styleName: "模型风",
        assets: [
          { pageNo: 1, type: "封面主图", prompt: "有效提示词" },
          { pageNo: 2, type: "未知类型", prompt: "" },
        ],
      },
      { topic: "t", goal: "种草", track: "x" },
    );
    expect(merged.styleName).toBe("模型风");
    expect(merged.assets.length).toBe(1);
    expect(normalizeImagePlan(null, { topic: "t", goal: "种草", track: "x" }).assets.length).toBeGreaterThan(0);
  });
});
