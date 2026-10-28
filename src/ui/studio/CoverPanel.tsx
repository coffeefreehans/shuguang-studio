import { useEffect, useState } from "react";
import { Download, Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { GOALS, type ContentGoal } from "../../domain/types";
import { apiSavePublishAssets } from "../../api/client";
import type { CoverPlan } from "../../domain/xhs/registry";
import { StepHint } from "../StepHint";
import { composeCoverRenderPlan } from "./renderPlan";
import {
  RunError,
  useRender,
  useToolRun,
  type PanelEnv,
} from "./shared";

export function CoverPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state, dispatch } = useStore();
  const profile = getActiveProfile(state);
  const [title, setTitle] = useState((env.preset?.title as string) ?? "");
  const [goal, setGoal] = useState<ContentGoal>((env.preset?.goal as ContentGoal) ?? "种草");
  const [coverText, setCoverText] = useState((env.preset?.coverText as string) ?? "");
  const [styleIdx, setStyleIdx] = useState(0);
  /** 选中的主文案下标（-1 = 正在手动编辑，不对应任何候选项） */
  const [headlineIdx, setHeadlineIdx] = useState(0);
  /** 生效的主/副文案：候选点选快速填入，输入框可自由修改，成图以这里为准 */
  const [headlineEdit, setHeadlineEdit] = useState("");
  const [subEdit, setSubEdit] = useState("");

  const { loading, error, result, run } = useToolRun<CoverPlan>("cover", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });
  const { rendering, renderError, images, render } = useRender();
  const [saveTarget, setSaveTarget] = useState("");
  /** 封面候选画廊：每次渲染按风格累积，点选后保存选中的那张 */
  const [candidates, setCandidates] = useState<Array<{ dataUrl: string; label: string }>>([]);
  const [selectedCover, setSelectedCover] = useState(0);

  // 渲染完成后：预选保存目标（noteId 贯穿优先，标题匹配兜底）；不自动保存，等用户确认
  useEffect(() => {
    if (!images || images.length === 0) return;
    const boundId = (env.preset?.noteId as string) ?? "";
    const hit =
      state.notes.find((n) => n.id === boundId) ??
      state.notes.find((n) => n.selectedTitle.trim() === title.trim());
    setSaveTarget(hit?.id ?? "");
  }, [images]);

  // 新方案生成：主/副文案输入框回到首个候选
  useEffect(() => {
    if (!result) return;
    setHeadlineEdit(result.headlineOptions[0] ?? "");
    setSubEdit(result.subheadlines[0] ?? "");
  }, [result]);

  function saveThumbToNote(noteId: string) {
    const pick = candidates[selectedCover];
    if (!pick) return;
    const note = state.notes.find((n) => n.id === noteId);
    if (!note) return;
    // 选中的高清原图同步到服务端（自动发布用）；失败不影响本地缩略图保存
    apiSavePublishAssets(state.auth?.token ?? "", noteId, [pick.dataUrl])
      .catch(() => undefined);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 270;
      canvas.height = 360;
      canvas.getContext("2d")?.drawImage(img, 0, 0, 270, 360);
      dispatch({
        type: "updateNote",
        note: { ...note, coverThumb: canvas.toDataURL("image/jpeg", 0.8), updatedAt: Date.now() },
      });
      env.notify("封面已保存到「" + note.selectedTitle + "」");
    };
    img.src = pick.dataUrl;
  }

  // 只渲染出图，不写笔记：结果累积进候选画廊，点选后保存；主/副文案以输入框为准
  async function renderCover() {
    if (!result || !selected) return;
    const imgs = await render({
      kind: "cover",
      title,
      plan: composeCoverRenderPlan(result, selected, headlineEdit, subEdit, title),
    });
    if (!imgs || imgs.length === 0) return;
    const label = selected.name;
    const item = { dataUrl: imgs[0].dataUrl, label };
    const idx = candidates.findIndex((c) => c.label === label);
    const next = [...candidates];
    if (idx >= 0) next[idx] = item;
    else next.push(item);
    setCandidates(next);
    setSelectedCover(idx >= 0 ? idx : next.length - 1);
  }

  async function handleRun() {
    if (!title.trim()) {
      env.notify("请先输入笔记标题或主题");
      return;
    }
    setStyleIdx(0);
    setHeadlineIdx(0);
    await run({ title, goal, track: profile.contentTrack, coverText, productName: profile.productName });
  }

  const selected = result?.styles[Math.min(styleIdx, result.styles.length - 1)];

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">封面制作</h2>
        <p className="muted" style={{ fontSize: 13, margin: "6px 0 0" }}>
          生成新封面并保存后，会替换这篇笔记的当前封面。
        </p>
        {(() => {
          const boundId = (env.preset?.noteId as string) ?? "";
          const bound = boundId ? state.notes.find((n) => n.id === boundId) : null;
          if (!bound?.coverThumb) return null;
          return (
            <div className="mt8" style={{ background: "var(--surface-sunken, #f6f6f7)", borderRadius: 6, padding: "8px 12px", fontSize: 13 }}>
              ✓ 这篇笔记已有封面，不重新生成则保留现有封面。
            </div>
          );
        })()}
        <div className="field mt8">
          <label htmlFor="cv-title">封面主文案</label>
          <input id="cv-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`默认带入笔记标题「${(env.preset?.title as string) ?? ""}」`} />
        </div>
        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="cv-goal">内容目标</label>
            <select id="cv-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as ContentGoal)}>
              {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cv-text">补充文案（可选）</label>
            <input id="cv-text" className="input" value={coverText} onChange={(e) => setCoverText(e.target.value)} placeholder="想强调的卖点或补充信息" />
          </div>
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Sparkles size={16} aria-hidden />
            {loading ? "生成中…" : `生成封面方案 (${official ? "10 积分" : "免扣积分"})`}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {official ? "单次扣除 10 积分" : "自建 Key 直连"}
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && selected && (
        <>
          {/* ① 主文案：点选快速填入，也可直接改输入框 */}
          <div className="card card-pad mt16">
            <h2 className="card-title">封面主文案（点选或自己输入，成图用它）</h2>
            <div className="row wrap mt4">
              {result.headlineOptions.map((h, i) => (
                <span
                  key={h}
                  className="headline-chip"
                  style={{
                    outline: i === headlineIdx ? "2px solid var(--accent)" : "none",
                    outlineOffset: 2,
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    setHeadlineIdx(i);
                    setHeadlineEdit(h);
                  }}
                  role="radio"
                  aria-checked={i === headlineIdx}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    setHeadlineIdx(i);
                    setHeadlineEdit(h);
                  }}
                >
                  {i === headlineIdx && <span style={{ color: "var(--accent)" }}>✓ </span>}
                  {h}
                </span>
              ))}
            </div>
            <div className="grid grid-2 mt12">
              <div className="field">
                <label htmlFor="cv-headline">主文案（可编辑）</label>
                <input
                  id="cv-headline"
                  className="input"
                  value={headlineEdit}
                  onChange={(e) => {
                    setHeadlineEdit(e.target.value);
                    setHeadlineIdx(-1);
                  }}
                  placeholder="成图用的大字标题"
                />
              </div>
              <div className="field">
                <label htmlFor="cv-sub">副文案（可编辑，留空则图上不显示）</label>
                <input
                  id="cv-sub"
                  className="input"
                  value={subEdit}
                  onChange={(e) => setSubEdit(e.target.value)}
                  placeholder="主标题下方的补充小字"
                />
              </div>
            </div>
          </div>

          {/* ② 风格选择（单选卡片） */}
          <div className="card card-pad mt16">
            <h2 className="card-title">选一个封面风格</h2>
            <div className="grid grid-2 mt8">
              {result.styles.map((s, i) => (
                <button
                  key={s.name}
                  type="button"
                  className="cover-style-card"
                  style={{
                    width: "100%",
                    textAlign: "left",
                    cursor: "pointer",
                    outline: i === styleIdx ? "2px solid var(--accent)" : "none",
                    outlineOffset: 2,
                  }}
                  onClick={() => setStyleIdx(i)}
                  aria-pressed={i === styleIdx}
                >
                  <div className="row-between">
                    <span className="strong">
                      {i === styleIdx && <span style={{ color: "var(--accent)" }}>✓ </span>}
                      {s.name}
                    </span>
                  </div>
                  <div className="muted mt4" style={{ fontSize: 13 }}>{s.fit}</div>
                  <div className="row wrap mt4" style={{ gap: 4 }}>
                    {s.bgColors.map((c) => (
                      <span key={c} className="color-swatch" style={{ background: c }} title={c} />
                    ))}
                    <span className="color-swatch color-swatch-ring" style={{ background: s.textColor }} title={`文字色 ${s.textColor}`} />
                  </div>
                </button>
              ))}
            </div>

            <div className="mt16">
              <button
                className="btn btn-primary"
                disabled={rendering}
                onClick={renderCover}
              >
                <Download size={16} aria-hidden />
                {rendering
                  ? "渲染中…"
                  : `渲染这张封面图（${selected?.name ?? ""} · 3:4）`}
              </button>
              <RunError error={renderError} />

              {candidates.length > 0 && (
                <div className="mt12">
                  <div className="row-between">
                    <span className="strong" style={{ fontSize: 13 }}>
                      封面候选（点选一张，保存用它）
                    </span>
                    <span className="muted" style={{ fontSize: 12 }}>
                      已累积 {candidates.length} 张 · 换风格再渲染会在这里追加
                    </span>
                  </div>
                  <div className="row wrap mt8" style={{ gap: 10 }}>
                    {candidates.map((c, i) => (
                      <div
                        key={c.label}
                        role="radio"
                        aria-checked={i === selectedCover}
                        tabIndex={0}
                        onClick={() => setSelectedCover(i)}
                        onKeyDown={(e) => e.key === "Enter" && setSelectedCover(i)}
                        style={{
                          cursor: "pointer",
                          textAlign: "center",
                          padding: 6,
                          borderRadius: 10,
                          outline: i === selectedCover ? "2px solid var(--accent)" : "1px solid var(--border)",
                          outlineOffset: 2,
                        }}
                      >
                        <img
                          src={c.dataUrl}
                          alt={c.label}
                          style={{ width: 108, height: 144, objectFit: "cover", borderRadius: 6, display: "block" }}
                        />
                        <div className="row-between" style={{ gap: 6, marginTop: 4 }}>
                          <span className="muted" style={{ fontSize: 11 }}>{c.label}</span>
                          <a
                            href={c.dataUrl}
                            download={`封面-${c.label}.png`}
                            onClick={(e) => e.stopPropagation()}
                            className="muted"
                            style={{ fontSize: 11 }}
                          >
                            下载
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {candidates.length > 0 && (
              <div
                className="mt12"
                style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              >
                <span className="muted" style={{ fontSize: 12 }}>
                  不会自动保存，确认效果后点右侧按钮写入笔记：
                </span>
                <select
                  className="select"
                  style={{ maxWidth: 280 }}
                  value={saveTarget}
                  onChange={(e) => setSaveTarget(e.target.value)}
                  aria-label="选择要保存到的笔记"
                >
                  <option value="">选择要保存到的笔记…</option>
                  {state.notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.selectedTitle || n.topicTitle}
                    </option>
                  ))}
                </select>
                <button
                  className="btn btn-primary"
                  disabled={!saveTarget}
                  title="保存当前点选的封面"
                  onClick={() => saveThumbToNote(saveTarget)}
                >
                  <Download size={16} aria-hidden />
                  保存封面到这篇笔记
                </button>
              </div>
            )}

          </div>

          {images && images.length > 0 && (
            <StepHint id="cover-exported">
              封面已渲染完成，点「保存封面到这篇笔记」后内容库 / 发布包才会显示。需要高清原图时点图片下方「下载」。
            </StepHint>
          )}
        </>
      )}
    </div>
  );
}
