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
  Zap,
} from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { getQuota, quotaRemaining } from "../../domain/entitlements";
import { getFeatureCredit } from "../../domain/credits";
import {
  TOOLS,
  TOOL_STAGE_ORDER,
  getToolMeta,
  type ToolId,
} from "../../domain/xhs/registry";
import { FadeUp } from "../motion";
import { StepHint } from "../StepHint";
import { CreditsRuleModal } from "../CreditsRuleModal";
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
  const profile = getActiveProfile(state);
  const [activeTool, setActiveTool] = useState<ToolId | null>(preset?.tool ?? null);
  const [toolPreset, setToolPreset] = useState<Record<string, unknown> | undefined>(preset?.input);
  const [showCreditsModal, setShowCreditsModal] = useState(false);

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
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          {official && (
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => setShowCreditsModal(true)}
              title="点击查看积分明细与消耗说明"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                borderColor: "rgba(245, 158, 11, 0.4)",
                background: "rgba(245, 158, 11, 0.08)",
                color: "#d97706",
                fontWeight: 600,
              }}
            >
              <Zap size={14} />
              <span>算力积分：{remaining} / {quota}</span>
              <span style={{ fontSize: 11, opacity: 0.8 }}>(消耗规则)</span>
            </button>
          )}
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
                  const creditRule = getFeatureCredit(t.id);
                  const isFree = creditRule?.isFree ?? t.engine === "free";
                  const costBadge = isFree
                    ? "免费 · 0 积分"
                    : !official
                      ? "自建Key免扣"
                      : `${creditRule?.credits ?? 10} 积分`;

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
                          className={`badge ${isFree ? "badge-green" : "badge-blue"}`}
                          title={`预计单次消耗：${costBadge}。点击进入工坊即可体验。`}
                        >
                          {costBadge}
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
          <div className="row-between mt16" style={{ alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <button className="btn btn-sm" onClick={() => setActiveTool(null)}>
              <ArrowLeft size={14} aria-hidden />
              返回工坊矩阵
            </button>
            <div className="row" style={{ alignItems: "center", gap: 8 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>
                {official ? (
                  <>当前可用算力：<strong style={{ color: "var(--accent)" }}>{remaining}</strong> / {quota} 积分</>
                ) : (
                  <span style={{ color: "var(--success)" }}>已配置自建 Key · 免扣平台积分</span>
                )}
              </span>
              <button
                className="btn btn-xs btn-ghost"
                onClick={() => setShowCreditsModal(true)}
                style={{ fontSize: 12, padding: "2px 8px" }}
              >
                消耗规则说明
              </button>
            </div>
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

      {showCreditsModal && (
        <CreditsRuleModal
          onClose={() => setShowCreditsModal(false)}
          onUpgrade={onUpgrade}
        />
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
