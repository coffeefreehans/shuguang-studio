import { useState } from "react";
import { ArrowLeft } from "lucide-react";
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

type ModelSource = "official" | "custom";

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
  const [modelSource, setModelSource] = useState<ModelSource>("official");
  const [model, setModel] = useState("");

  const official = modelSource === "official";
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
          <h1 className="page-title">AI 工作台</h1>
          <p className="page-desc">
            {activeTool
              ? `${getToolMeta(activeTool).name} —— ${getToolMeta(activeTool).tagline}`
              : `账号「${profile.accountName}」· 赛道「${profile.contentTrack}」—— 十一个运营工具覆盖定位到复盘的完整工作流。`}
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {official && !isFree && <span className="badge">剩余额度 {remaining}/{quota}</span>}
          {official && isFree && <span className="badge badge-red">官方模型为付费套餐专享 · 切换自定义模型可免费体验</span>}
          {!official && <span className="badge badge-green">自定义模型 · 免额度</span>}
        </div>
      </div>

      {/* 模型来源（所有工具共用） */}
      <div className="card card-pad studio-toolbar">
        <div className="row wrap" style={{ gap: 12 }}>
          <div className="pill-group">
            <button
              type="button"
              className={`pill ${official ? "active" : ""}`}
              onClick={() => setModelSource("official")}
            >
              官方模型{isFree ? " · 套餐专享" : ""}
            </button>
            <button
              type="button"
              className={`pill ${!official ? "active" : ""}`}
              onClick={() => setModelSource("custom")}
            >
              自定义模型
            </button>
          </div>
          {official && state.canChooseModel && state.models.length > 0 ? (
            <select
              aria-label="选择官方模型"
              className="select"
              style={{ maxWidth: 260 }}
              value={model || state.defaultModel}
              onChange={(e) => setModel(e.target.value)}
            >
              {state.models.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          ) : (
            <span className="hint">
              {!official
                ? "自定义模型在账号设置中配置，工具执行不消耗平台额度。"
                : state.canChooseModel
                  ? "后台暂未开放模型"
                  : "当前套餐使用后台默认模型。"}
            </span>
          )}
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
        {TOOL_STAGE_ORDER.map((stage) => {
          const stageTools = TOOLS.filter((t) => t.stage === stage);
          if (stageTools.length === 0) return null;
          return (
            <div key={stage} className="mt16">
              <div className="row" style={{ gap: 8 }}>
                <h2 className="card-title mb0">{stage}</h2>
                <span className="muted" style={{ fontSize: 13 }}>
                  {STAGE_HINT[stage]}
                </span>
              </div>
              <div className="grid grid-3 mt8 tool-grid">
                {stageTools.map((t) => (
                  <button key={t.id} className="tool-card" onClick={() => openTool(t.id)} style={{ position: "relative" }}>
                    {t.id === "buddy" && state.notes.length === 0 && (
                      <span
                        className="badge badge-red"
                        style={{ position: "absolute", top: 10, right: 10 }}
                      >
                        从这里开始
                      </span>
                    )}
                    <span className="strong">{t.name}</span>
                    <span className="muted mt4" style={{ fontSize: 13 }}>{t.tagline}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        </>
      ) : (
        <>
          <div className="row wrap mt16">
            <button className="btn btn-sm" onClick={() => setActiveTool(null)}>
              <ArrowLeft size={14} aria-hidden />
              返回工具列表
            </button>
            {TOOLS.filter((t) => t.id !== activeTool).map((t) => (
              <button
                key={t.id}
                className={`btn btn-sm ${t.id === activeTool ? "btn-primary" : ""}`}
                onClick={() => openTool(t.id)}
              >
                {t.name}
              </button>
            ))}
          </div>

          <FadeUp className="mt12">
            {activeTool === "buddy" && <BuddyPanel env={env} official={official} model={model} />}
            {activeTool === "positioning" && <PositioningPanel env={env} official={official} model={model} />}
            {activeTool === "hotspot" && <HotspotPanel env={env} official={official} model={model} />}
            {activeTool === "keywords" && <KeywordsPanel env={env} official={official} model={model} />}
            {activeTool === "titles" && <TitlesPanel env={env} official={official} model={model} />}
            {activeTool === "writer" && (
              <WriterPanel env={env} official={official} model={model} />
            )}
            {activeTool === "cover" && <CoverPanel env={env} official={official} model={model} />}
            {activeTool === "layout" && <LayoutPanel env={env} official={official} model={model} />}
            {activeTool === "imaging" && <ImagingPanel env={env} official={official} model={model} />}
            {activeTool === "audit" && <AuditPanel env={env} official={official} model={model} />}
            {activeTool === "analytics" && <AnalyticsPanel env={env} official={official} model={model} />}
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
