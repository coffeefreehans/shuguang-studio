/**
 * 封面/排版渲染 plan 组装的纯函数：从面板组件中抽出，便于单元测试。
 */

import type { CoverPlan, CoverStyle } from "../../domain/xhs/cover";
import type { LayoutPlan } from "../../domain/xhs/layout";

/**
 * 组装封面渲染 plan：
 * - 主文案以输入框为准（trim 后为空则依次回退首候选、笔记标题），并提到候选首位
 * - 副文案 trim 后原样传递；空串表示图上不绘制副文案
 */
export function composeCoverRenderPlan(
  result: CoverPlan,
  style: CoverStyle,
  headlineInput: string,
  subInput: string,
  fallbackTitle = "",
): CoverPlan {
  const headline =
    headlineInput.trim() || result.headlineOptions[0] || fallbackTitle;
  return {
    ...result,
    styles: [style],
    headlineOptions: [
      headline,
      ...result.headlineOptions.filter((h) => h !== headline),
    ],
    subheadlines: [subInput.trim()],
  };
}

/**
 * 按选中的页码过滤排版 plan，页码分母同步为选中页数；
 * 一页未选时返回 null（调用方应提示而非渲染空集）。
 */
export function applyPageSelection(
  plan: LayoutPlan,
  selectedPageNos: number[],
): LayoutPlan | null {
  const pages = plan.pages.filter((p) => selectedPageNos.includes(p.pageNo));
  if (pages.length === 0) return null;
  return { ...plan, pages, totalPages: pages.length };
}
