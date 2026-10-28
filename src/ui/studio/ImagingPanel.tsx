import { useState } from "react";
import { Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { GOALS, type ContentGoal } from "../../domain/types";
import type { ImageAssetPlan } from "../../domain/xhs/registry";
import { CopyBtn, RunError, useToolRun, type PanelEnv } from "./shared";

export function ImagingPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state } = useStore();
  const profile = getActiveProfile(state);
  const [topic, setTopic] = useState((env.preset?.topic as string) ?? "");
  const [goal, setGoal] = useState<ContentGoal>((env.preset?.goal as ContentGoal) ?? "种草");
  const [styleHint, setStyleHint] = useState("");
  const [pageCount, setPageCount] = useState(Number(env.preset?.pageCount) || 4);

  const { loading, error, result, run } = useToolRun<ImageAssetPlan>("imaging", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });

  async function handleRun() {
    if (!topic.trim()) {
      env.notify("请先输入主题");
      return;
    }
    await run({ topic, goal, track: profile.contentTrack, styleHint, pageCount });
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">AI 配图</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          生成笔记插图、信息图与系列视觉素材方案，提示词可直接粘贴到任意 AI 绘图工具。
        </p>
        <div className="field mt8">
          <label htmlFor="im-topic">主题 / 笔记标题</label>
          <input id="im-topic" className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="如：平价防晒实测" />
        </div>
        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="im-goal">内容目标</label>
            <select id="im-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as ContentGoal)}>
              {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="im-count">配图页数</label>
            <select id="im-count" className="select" value={pageCount} onChange={(e) => setPageCount(Number(e.target.value))}>
              {[2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n} 页</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="im-style">风格偏好（可选）</label>
            <input id="im-style" className="input" value={styleHint} onChange={(e) => setStyleHint(e.target.value)} placeholder={`默认按「${profile.contentTrack}」赛道推荐`} />
          </div>
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Sparkles size={16} aria-hidden />
            {loading ? "生成中…" : `生成配图方案 (${official ? "15 积分" : "免扣积分"})`}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {official ? "单次扣除 15 积分" : "自建 Key 直连"}
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && (
        <>
          <div className="card card-pad mt16">
            <h2 className="card-title">系列风格 · {result.styleName}</h2>
            <p style={{ fontSize: 14 }}>{result.styleGuide}</p>
            <div className="row wrap mt4" style={{ gap: 4 }}>
              {result.palette.map((c) => (
                <span key={c} className="color-swatch color-swatch-lg" style={{ background: c }} title={c} />
              ))}
              <span className="muted ml4" style={{ fontSize: 12 }}>{result.palette.join(" ")}</span>
            </div>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">配图清单（{result.assets.length}）</h2>
            <div className="stack-12 mt8">
              {result.assets.map((a) => (
                <div key={`${a.pageNo}-${a.type}`} className="image-asset-card">
                  <div className="row-between">
                    <span className="strong">
                      P{a.pageNo} · {a.type}
                      <span className="badge" style={{ marginLeft: 8 }}>{a.ratio}</span>
                    </span>
                    <CopyBtn text={a.prompt} notify={env.notify} label="复制提示词" />
                  </div>
                  <div className="prompt-block mt4">{a.prompt}</div>
                  <div className="muted mt4" style={{ fontSize: 12 }}>负向：{a.negativePrompt}</div>
                  {a.textOverlay && (
                    <div className="mt4" style={{ fontSize: 13 }}>图上文字：{a.textOverlay}</div>
                  )}
                  {a.notes && <div className="list-item-meta mt4">{a.notes}</div>}
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">系列一致性技巧</h2>
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
              {result.consistencyTips.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
