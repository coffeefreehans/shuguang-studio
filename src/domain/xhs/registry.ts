/**
 * xhs-* 工具注册表：元数据 + 输入/输出类型映射。
 * UI 据此渲染工作台卡片，provider 层据此分发执行。
 */
import type { BuddyInput, BuddyReport } from "./buddy";
import type { PositioningInput, PositioningPlan } from "./positioning";
import type { HotspotIdeas, HotspotInput } from "./hotspot";
import type { KeywordInput, KeywordPlan } from "./keywords";
import type { TitleBatch, TitleInput } from "./titles";
import type { WriterInput, WriterResult } from "./writer";
import type { CoverInput, CoverPlan } from "./cover";
import type { LayoutInput, LayoutPlan } from "./layout";
import type { ImageAssetPlan, ImagingInput } from "./imaging";
import type { AuditInput, AuditReport } from "./audit";
import type { AnalyticsInput, NoteDiagnosis } from "./analytics";
import type { ToolId, ToolMeta } from "./types";

export type {
  ToolId,
  ToolStage,
  AccountContextInput,
} from "./types";
export { TOOL_STAGE_ORDER } from "./types";
export type { BuddyInput, BuddyReport } from "./buddy";
export type { PositioningInput, PositioningPlan } from "./positioning";
export type { HotspotIdeas, HotspotInput } from "./hotspot";
export type { KeywordInput, KeywordPlan, KeywordItem, KeywordType, KeywordPlacement } from "./keywords";
export type { TitleBatch, TitleCandidate, TitleInput } from "./titles";
export type { WriterInput, WriterResult } from "./writer";
export type { CoverInput, CoverPlan } from "./cover";
export type { LayoutInput, LayoutPlan } from "./layout";
export type { ImageAssetPlan, ImagingInput } from "./imaging";
export type { AuditInput, AuditReport } from "./audit";
export type { AnalyticsInput, NoteDiagnosis } from "./analytics";

/** 工具调用判别联合：provider.runTool 的入参 */
export type ToolCall =
  | { tool: "buddy"; input: BuddyInput }
  | { tool: "positioning"; input: PositioningInput }
  | { tool: "hotspot"; input: HotspotInput }
  | { tool: "keywords"; input: KeywordInput }
  | { tool: "titles"; input: TitleInput }
  | { tool: "writer"; input: WriterInput }
  | { tool: "cover"; input: CoverInput }
  | { tool: "layout"; input: LayoutInput }
  | { tool: "imaging"; input: ImagingInput }
  | { tool: "audit"; input: AuditInput }
  | { tool: "analytics"; input: AnalyticsInput };

/** 工具 id → 结果类型映射 */
export interface ToolResultMap {
  buddy: BuddyReport;
  positioning: PositioningPlan;
  hotspot: HotspotIdeas;
  keywords: KeywordPlan;
  titles: TitleBatch;
  writer: WriterResult;
  cover: CoverPlan;
  layout: LayoutPlan;
  imaging: ImageAssetPlan;
  audit: AuditReport;
  analytics: NoteDiagnosis;
}

export const TOOL_IDS: ToolId[] = [
  "buddy",
  "positioning",
  "hotspot",
  "keywords",
  "titles",
  "writer",
  "cover",
  "layout",
  "imaging",
  "audit",
  "analytics",
];

export const TOOLS: ToolMeta[] = [
  { engine: "free", id: "buddy", name: "账号诊断", tagline: "结合档案与内容数据，判断当前阶段与卡点", stage: "策划" },
  { engine: "free+ai", id: "positioning", name: "账号定位", tagline: "设定赛道、受众与风格，直接驱动选题、写作与体检", stage: "策划" },
  { engine: "free+ai", id: "hotspot", name: "热点选题", tagline: "记下灵感或生成选题，选定后直接去写笔记", stage: "策划" },
  { engine: "free+ai", id: "writer", name: "笔记写作", tagline: "手写或 AI 成稿，写完直接做标题与搜索优化", stage: "创作" },
  { engine: "free+ai", id: "keywords", name: "搜索埋词", tagline: "先写好笔记，再检查并补齐标题/正文/标签搜索词", stage: "创作" },
  { engine: "free", id: "audit", name: "账号体检", tagline: "六维打分，定位增长卡点", stage: "策划" },
  { engine: "free", id: "analytics", name: "笔记复盘", tagline: "拆解单篇数据，沉淀优化规律", stage: "策划" },
  { engine: "ai", id: "titles", name: "爆款标题", tagline: "批量出候选，评分筛选点击钩子", stage: "创作" },
  { engine: "free+ai", id: "cover", name: "封面制作", tagline: "提炼卖点，推荐视觉风格导出 3:4 封面", stage: "制作" },
  { engine: "free+ai", id: "layout", name: "图文排版", tagline: "拆多页结构，导出 3:4 图文卡片", stage: "制作" },
  { engine: "ai", id: "imaging", name: "AI 配图", tagline: "插图/信息图提示词，系列视觉统一", stage: "制作" },
];

export function getToolMeta(id: ToolId): ToolMeta {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

/** 校验工具 id 是否合法（服务端路由用）。 */
export function isToolId(v: string): v is ToolId {
  return (TOOL_IDS as string[]).includes(v);
}
