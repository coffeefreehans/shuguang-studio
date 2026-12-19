import { useEffect, useState } from "react";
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
  const [presetSeq, setPresetSeq] = useState(0);

  useEffect(() => {
    if (!preset) return;
    setActiveTool(preset.tool ?? null);
    setToolPreset(preset.input);
    setPresetSeq((n) => n + 1);
  }, [preset]);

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
            第一次用？先确认好 <b>账号定位</b> 和 <b>热点选题</b>，再到 <b>笔记写作</b> 写第一篇稿子；写完后顺手做 <b>搜索埋词</b> 和 <b>封面排版</b> 即可发布。
            <button className="btn btn-sm btn-primary" style={{ marginLeft: 10 }} onClick={() => openTool("writer")}>
              直接去写第一篇
            </button>
          </StepHint>
        )}
        {STUDIO_GROUPS.map((group, idx) => {
          const stageTools = group.ids.map((id) => TOOLS.find((t) => t.id === id)!).filter(Boolean);
          if (stageTools.length === 0) return null;
          return (
            <div key={group.title} className="mt20">
              <div className="tool-stage-header">
                <span className="tool-stage-badge">0{idx + 1}</span>
                <h2 className="card-title mb0" style={{ fontSize: 15.5 }}>{group.title}</h2>
                <span className="muted" style={{ fontSize: 13 }}>
                  {group.hint}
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
                        {isFree && (
                          <span className="badge badge-green">免费</span>
                        )}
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

          <FadeUp className="mt12" key={`${activeTool}-${presetSeq}`}>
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

const STUDIO_GROUPS: Array<{ title: string; hint: string; ids: ToolId[] }> = [
  {
    title: "选题与定位",
    hint: "定好账号方向，再选定今天写什么",
    ids: ["positioning", "hotspot", "buddy"],
  },
  {
    title: "写笔记 & 搜索优化",
    hint: "先写好笔记内容，再补齐标题与搜索词",
    ids: ["writer", "keywords"],
  },
  {
    title: "封面与排版出图",
    hint: "把写好的笔记做成 3:4 成品图",
    ids: ["cover", "layout"],
  },
];
