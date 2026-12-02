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
import { getFeatureCredit } from "../../domain/credits";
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
  const profile = getActiveProfile(state);
  const [activeTool, setActiveTool] = useState<ToolId | null>(preset?.tool ?? null);
  const [toolPreset, setToolPreset] = useState<Record<string, unknown> | undefined>(preset?.input);

  // 统一由平台官方 AI 引擎驱动
  const official = true;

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

  const activeMeta = activeTool ? getToolMeta(activeTool) : null;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">{activeMeta ? activeMeta.name : "工坊矩阵"}</h1>
          <p className="page-desc">
            {activeMeta
              ? activeMeta.tagline
              : `${profile.accountName} · ${profile.contentTrack}`}
          </p>
        </div>
      </div>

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
                          {isFree && (
                            <span className="badge badge-green">免费</span>
                          )}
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
