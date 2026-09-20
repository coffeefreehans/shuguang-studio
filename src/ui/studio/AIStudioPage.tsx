import { useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Compass,
  FileText,
  Flame,
  Layers,
  Layout,
  Palette,
  PenTool,
  Search,
  ShieldCheck,
  User,
} from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { getQuota, quotaRemaining } from "../../domain/entitlements";
import {
  TOOLS,
  TOOL_STAGE_ORDER,
  getToolMeta,
  type ToolId,
} from "../../domain/xhs/registry";
import { FadeUp } from "../motion";
import { StepHint } from "../StepHint";
import { BuddyPanel } from "./BuddyPanel";
import { PositioningPanel } from "./PositioningPanel";
import { HotspotPanel } from "./HotspotPanel";
import { KeywordsPanel } from "./KeywordsPanel";
import { TitlesPanel } from "./TitlesPanel";
import { WriterPanel } from "./WriterPanel";
import { CoverPanel } from "./CoverPanel";
import { LayoutPanel } from "./LayoutPanel";
import { ImagingPanel } from "./ImagingPanel";
import { AuditPanel } from "./AuditPanel";
import { AnalyticsPanel } from "./AnalyticsPanel";

const TOOL_ICONS: Record<ToolId, typeof Compass> = {
  buddy: Compass,
  positioning: User,
  hotspot: Flame,
  keywords: Search,
  titles: PenTool,
  writer: FileText,
  cover: Layout,
  layout: Layers,
  imaging: Palette,
  audit: ShieldCheck,
  analytics: BarChart3,
};

export interface StudioPreset {
  tool?: ToolId;
  input?: Record<string, unknown>;
}

export function AIStudioPage({
  onUpgrade,
  notify,
  preset,
}: {
  onUpgrade: () => void;
    notify: (msg: string) => void;
  preset?: StudioPreset | null;
}) {
  const { state } = useStore();
  const isFree = state.plan === "free";
  const profile = getActiveProfile(state);
  const [activeTool, setActiveTool] = useState<ToolId | null>(preset?.tool ?? null);
  const [toolPreset, setToolPreset] = useState<Record<string, unknown> | undefined>(preset?.input);

  // 模型来源由「账号设置 → 模型设置」全局决定：official = 套餐官方模型；openai = 自定义
  const official = state.llmConfig.provider !== "openai";
  const remaining = quotaRemaining(state.plan, "content.generate", state.generateCount);
  const quota = getQuota(state.plan, "content.generate");

  function openTool(toolId: ToolId, input?: Record<string, unknown>) {
    setToolPreset(input);
    setActiveTool(toolId);
  }

  const env = {
    onOpenTool: openTool,
    onUpgrade,
    notify,
    preset: toolPreset,
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">运营工坊</h1>
          <p className="page-desc">
            {activeTool
              ? `${getToolMeta(activeTool).name} —— ${getToolMeta(activeTool).tagline}`
              : `账号「${profile.accountName}」· 赛道「${profile.contentTrack}」—— AI 智作引擎赋能，11 大专用模型工坊覆盖从定位到复盘完整闭环。`}
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {official && !isFree && <span className="badge badge-blue">官方大模型 · 剩余 {remaining}/{quota} 积分</span>}
          {official && isFree && <span className="badge badge-amber">官方模型专享 · 当前为基础引擎执行</span>}
          {!official && <span className="badge badge-green">自定义模型 · 免扣积分直连</span>}
        </div>
      </div>

      {/* 模型来源提示：在账号设置 → 模型设置里切换 */}

      {activeTool === null ? (
        <>
        {state.notes.length === 0 && (
          <StepHint id="studio-start" >
            第一次用？从 <b>起号总控</b> 开始：它根据你的档案和内容判断当前卡点，直接告诉你下一步做什么。
            <button className="btn btn-sm btn-primary" style={{ marginLeft: 10 }} onClick={() => openTool("buddy")}>
              一键诊断
            </button>
          </StepHint>
        )}
        {TOOL_STAGE_ORDER.map((stage, idx) => {
          const stageTools = TOOLS.filter((t) => t.stage === stage);
          if (stageTools.length === 0) return null;
          return (
            <div key={stage} className="mt20">
              <div className="tool-stage-header">
                <span className="tool-stage-badge">0{idx + 1}</span>
                <h2 className="card-title mb0" style={{ fontSize: 15.5 }}>{stage}</h2>
                <span className="muted" style={{ fontSize: 13 }}>
                  {STAGE_HINT[stage]}
                </span>
              </div>
              <div className="grid grid-3 mt8 tool-grid">
                {stageTools.map((t) => {
                  const Icon = TOOL_ICONS[t.id];
                  return (
                    <button key={t.id} className="tool-card" onClick={() => openTool(t.id)}>
                      <div className="row-between" style={{ width: "100%", alignItems: "center" }}>
                        <div className="row" style={{ alignItems: "center", gap: 9 }}>
                          {Icon && (
                            <div className="tool-card-icon" aria-hidden="true">
                              <Icon size={16} />
                            </div>
                          )}
                          <span className="strong" style={{ fontSize: 15 }}>{t.name}</span>
                        </div>
                        <div className="row" style={{ gap: 5 }}>
                          {t.id === "buddy" && state.notes.length === 0 && (
                            <span className="badge badge-blue">官方推荐</span>
                          )}
                        <span
                          className={`badge ${t.engine === "ai" ? "badge-blue" : t.engine === "free+ai" ? "badge-green" : ""}`}
                          title={
                            t.engine === "free"
                              ? "免费：规则与模板直接执行，无需消耗 AI 额度"
                              : t.engine === "free+ai"
                                ? "免费 + AI：提供基础免费模板生成，开通 AI 模型效果更佳"
                                : "AI：需要调用 AI 模型智能生成"
                          }
                        >
                          {t.engine === "free" ? "免费" : t.engine === "free+ai" ? "免费 + AI" : "AI"}
                        </span>
                      </div>
                    </div>
                    <span className="muted mt4" style={{ fontSize: 12.5, lineHeight: 1.5 }}>{t.tagline}</span>
                  </button>
                );
              })}
              </div>
            </div>
          );
        })}
        </>
      ) : (
        <>
          <div className="row wrap mt16" style={{ alignItems: "center", gap: 8 }}>
            <button className="btn btn-sm" onClick={() => setActiveTool(null)}>
              <ArrowLeft size={14} aria-hidden />
              返回工坊矩阵
            </button>
            {TOOLS.filter((t) => t.id !== activeTool).map((t) => {
              const Icon = TOOL_ICONS[t.id];
              return (
                <button
                  key={t.id}
                  className={`btn btn-sm ${t.id === activeTool ? "btn-primary" : ""}`}
                  onClick={() => openTool(t.id)}
                >
                  {Icon && <Icon size={13} style={{ marginRight: 5, verticalAlign: -1 }} />}
                  {t.name}
                </button>
              );
            })}
          </div>

          <FadeUp className="mt12">
            {activeTool === "buddy" && <BuddyPanel env={env} official={official} model="" />}
            {activeTool === "positioning" && <PositioningPanel env={env} official={official} model="" />}
            {activeTool === "hotspot" && <HotspotPanel env={env} official={official} model="" />}
            {activeTool === "keywords" && <KeywordsPanel env={env} official={official} model="" />}
            {activeTool === "titles" && <TitlesPanel env={env} official={official} model="" />}
            {activeTool === "writer" && (
              <WriterPanel env={env} official={official} model="" />
            )}
            {activeTool === "cover" && <CoverPanel env={env} official={official} model="" />}
            {activeTool === "layout" && <LayoutPanel env={env} official={official} model="" />}
            {activeTool === "imaging" && <ImagingPanel env={env} official={official} model="" />}
            {activeTool === "audit" && <AuditPanel env={env} official={official} model="" />}
            {activeTool === "analytics" && <AnalyticsPanel env={env} official={official} model="" />}
          </FadeUp>
        </>
      )}

    </div>
  );
}

const STAGE_HINT: Record<string, string> = {
  总控: "从这里开始：判断卡点、路由行动",
  策划: "想清楚再动手",
  创作: "把选题变成内容",
  制作: "让内容更有点击与完读",
};
