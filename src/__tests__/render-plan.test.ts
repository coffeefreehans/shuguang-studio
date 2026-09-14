/**
 * 渲染 plan 组装纯函数测试：封面主/副文案解析与排版页选择。
 * 对应 UI：CoverPanel 的主/副文案输入框、LayoutPanel 的页面点选。
 */
import { describe, expect, it } from "vitest";
import {
  applyPageSelection,
  composeCoverRenderPlan,
} from "../ui/studio/renderPlan";
import type { CoverPlan, LayoutPlan } from "../domain/xhs/registry";

const coverResult = {
  topic: "美妆个护",
  headlineOptions: ["美妆个护超全攻略", "真的值得入", "用了一个月"],
  subheadlines: ["亲测美妆个护 | 真实体验"],
  sellingPoint: "优缺点全说",
  styles: [
    {
      name: "产品实拍大字报",
      fit: "单品种草",
      bgColors: ["#FFF1E8"],
      textColor: "#B4552D",
      elements: [],
    },
    {
      name: "前后对比拼图",
      fit: "效果类",
      bgColors: ["#F5F5F5"],
      textColor: "#333333",
      elements: [],
    },
  ],
} as unknown as CoverPlan;

const layoutPlan = {
  ratio: "3:4",
  totalPages: 4,
  pages: [
    { pageNo: 1, role: "封面", headline: "h1", body: ["b1"], visual: "v1", bgColor: "#FFF" },
    { pageNo: 2, role: "正文", headline: "h2", body: ["b2"], visual: "v2", bgColor: "#FFF" },
    { pageNo: 3, role: "正文", headline: "h3", body: ["b3"], visual: "v3", bgColor: "#FFF" },
    { pageNo: 4, role: "互动", headline: "h4", body: ["b4"], visual: "v4", bgColor: "#FFF" },
  ],
  typography: {
    titleSize: "t",
    bodySize: "b",
    fontSuggestion: "f",
  },
  tips: [],
} as unknown as LayoutPlan;

describe("composeCoverRenderPlan", () => {
  const style = coverResult.styles[0];

  it("自定义主文案生效并提到候选首位（去重）", () => {
    const plan = composeCoverRenderPlan(coverResult, style, " 我的手写标题 ", "副文案");
    expect(plan.headlineOptions[0]).toBe("我的手写标题");
    expect(plan.headlineOptions).toEqual([
      "我的手写标题",
      "美妆个护超全攻略",
      "真的值得入",
      "用了一个月",
    ]);
  });

  it("主文案留空回退首个候选；候选为空再回退笔记标题", () => {
    const plan = composeCoverRenderPlan(coverResult, style, "  ", "x", "笔记标题");
    expect(plan.headlineOptions[0]).toBe("美妆个护超全攻略");

    const empty = { ...coverResult, headlineOptions: [] };
    const plan2 = composeCoverRenderPlan(empty, style, "", "x", "笔记标题");
    expect(plan2.headlineOptions[0]).toBe("笔记标题");
  });

  it("副文案 trim 生效；留空传空串（渲染端据此不绘制）", () => {
    const plan = composeCoverRenderPlan(coverResult, style, "主", "  副文案  ");
    expect(plan.subheadlines).toEqual(["副文案"]);

    const noSub = composeCoverRenderPlan(coverResult, style, "主", "   ");
    expect(noSub.subheadlines).toEqual([""]);
  });

  it("只保留指定风格（单风格渲染）", () => {
    const plan = composeCoverRenderPlan(coverResult, coverResult.styles[1], "主", "副");
    expect(plan.styles).toEqual([coverResult.styles[1]]);
  });
});

describe("applyPageSelection", () => {
  it("按选中页码过滤页面并同步 totalPages", () => {
    const plan = applyPageSelection(layoutPlan, [1, 3]);
    expect(plan?.pages.map((p) => p.pageNo)).toEqual([1, 3]);
    expect(plan?.totalPages).toBe(2);
  });

  it("保持原页面顺序（选择顺序无关）", () => {
    const plan = applyPageSelection(layoutPlan, [3, 1]);
    expect(plan?.pages.map((p) => p.pageNo)).toEqual([1, 3]);
  });

  it("一页未选返回 null；全选等价于原页面集", () => {
    expect(applyPageSelection(layoutPlan, [])).toBeNull();
    expect(applyPageSelection(layoutPlan, [9])).toBeNull();

    const all = applyPageSelection(
      layoutPlan,
      layoutPlan.pages.map((p) => p.pageNo),
    );
    expect(all?.pages).toHaveLength(4);
    expect(all?.totalPages).toBe(4);
  });
});
