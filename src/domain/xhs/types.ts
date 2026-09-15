/**
 * xhs-* 工具族共享类型。
 * 每个工具 = 一个运营能力：输入 → 报告/方案，本地确定性引擎与 LLM 双通道产出同一结构。
 */
import type { AccountProfile, Note, PerformanceRecord, PublishPackage } from "../types";

/** 工具稳定标识（与服务端路由、测试一一对应） */
export type ToolId =
  | "buddy"
  | "positioning"
  | "hotspot"
  | "keywords"
  | "titles"
  | "writer"
  | "cover"
  | "layout"
  | "imaging"
  | "audit"
  | "analytics";

export type ToolStage = "总控" | "策划" | "创作" | "制作" | "增长";

export interface ToolMeta {
  id: ToolId;
  name: string;
  tagline: string;
  stage: ToolStage;
  /** 引擎定位：free = 规则引擎全程免费；ai = 必须大模型（免费不可用）；free+ai = 免费规则版可用、套餐走 AI 增强 */
  engine: "free" | "ai" | "free+ai";
}

export const TOOL_STAGE_ORDER: ToolStage[] = ["总控", "策划", "创作", "制作", "增长"];

export interface ToolMetaWithStage extends ToolMeta {
  stage: ToolStage;
}

/** 工作台公共输入：账号上下文（总控与体检类工具使用） */
export interface AccountContextInput {
  profile: AccountProfile;
  notes: Note[];
  records: PerformanceRecord[];
  packages: Record<string, PublishPackage>;
}

export type Severity = "critical" | "warning" | "info";

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: "严重",
  warning: "预警",
  info: "提示",
};

export function clampScore(n: number, max = 100): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.round(n)));
}
