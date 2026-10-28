import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { GOALS, type ContentGoal, type Note } from "../../domain/types";
import { apiSavePublishAssets } from "../../api/client";
import type { LayoutPlan } from "../../domain/xhs/registry";
import {
  RenderButton,
  RenderGallery,
  RunError,
  useRender,
  useToolRun,
  type PanelEnv,
} from "./shared";
import { applyPageSelection } from "./renderPlan";

export function LayoutPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state } = useStore();
  const profile = getActiveProfile(state);
  const [title, setTitle] = useState((env.preset?.title as string) ?? "");
  const [bodyText, setBodyText] = useState((env.preset?.bodyText as string) ?? "");
  const [goal, setGoal] = useState<ContentGoal>((env.preset?.goal as ContentGoal) ?? "种草");
  const [tags, setTags] = useState<string[]>((env.preset?.tags as string[]) ?? []);
  const [selectedNoteId, setSelectedNoteId] = useState("");

  const { loading, error, result, run } = useToolRun<LayoutPlan>("layout", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });
  const { rendering, renderError, images, render } = useRender();
  const { dispatch } = useStore();
  /** 从内容库/编辑弹窗绑定具体笔记时，无需再手选 */
  const boundNoteId = (env.preset?.noteId as string) ?? "";
  const [saveTarget, setSaveTarget] = useState("");
  /** 参与渲染的页（页码集合）：点卡片可取消不需要的页 */
  const [selectedPages, setSelectedPages] = useState<number[]>([]);

  // 新方案生成：默认全选
  useEffect(() => {
    if (!result) return;
    setSelectedPages(result.pages.map((p) => p.pageNo));
  }, [result]);

  function togglePage(pageNo: number) {
    setSelectedPages((prev) =>
      prev.includes(pageNo) ? prev.filter((x) => x !== pageNo) : [...prev, pageNo],
    );
  }

  // 渲染完成后：预选保存目标（noteId 贯穿优先，标题匹配兜底）；不自动保存，等用户确认
  useEffect(() => {
    if (!images || images.length === 0) return;
    const hit =
      state.notes.find((n) => n.id === boundNoteId) ??
      state.notes.find((n) => n.selectedTitle.trim() === title.trim());
    setSaveTarget(hit?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images]);

  // 只渲染出图，不写笔记：仅渲染选中的页（applyPageSelection 同步页码分母）
  async function renderAll() {
    if (!result) return;
    const plan = applyPageSelection(result, selectedPages);
    if (!plan) {
      env.notify("请至少选择一页再渲染");
      return;
    }
    await render({ kind: "layout", title, plan });
  }

  // 显式保存：逐页降质缩略图写入所选笔记
  async function saveThumbsToNote(noteId: string) {
    if (!images || images.length === 0) return;
    const note = state.notes.find((n) => n.id === noteId);
    if (!note) return;
    const thumbs: string[] = [];
    for (const item of images) {
      const thumb = await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = 135;
          canvas.height = 180;
          canvas.getContext("2d")?.drawImage(img, 0, 0, 135, 180);
          resolve(canvas.toDataURL("image/jpeg", 0.8));
        };
        img.onerror = () => resolve("");
        img.src = item.dataUrl;
      });
      if (thumb) thumbs.push(thumb);
    }
    if (thumbs.length > 0) {
      // 高清原图同步到服务端（自动发布用）；失败不影响本地缩略图保存
      apiSavePublishAssets(
        state.auth?.token ?? "",
        note.id,
        images.map((item) => item.dataUrl),
      ).catch(() => undefined);
      dispatch({
        type: "updateNote",
        note: { ...note, layoutThumbs: thumbs, updatedAt: Date.now() },
      });
      env.notify(`排版已保存到「${note.selectedTitle}」（${thumbs.length} 页）`);
    }
  }

  // 从内容库带入笔记
  useEffect(() => {
    if (!selectedNoteId) return;
    const n: Note | undefined = state.notes.find((x) => x.id === selectedNoteId);
    if (n) {
      setTitle(n.selectedTitle);
      setBodyText(n.bodyText);
      setGoal(n.goal);
      setTags(n.tags);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNoteId]);

  async function handleRun() {
    if (!title.trim() || !bodyText.trim()) {
      env.notify("请填写标题与正文（可从内容库带入）");
      return;
    }
    await run({ title, bodyText, tags, goal });
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">图文排版</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          把一篇笔记拆成多页 3:4 图文方案：每页角色、大字标题、要点与视觉建议。
        </p>
        {!boundNoteId && (
          <div className="field mt8">
            <label htmlFor="ly-note">从内容库带入（可选）</label>
            <select id="ly-note" className="select" value={selectedNoteId} onChange={(e) => setSelectedNoteId(e.target.value)}>
              <option value="">选择一篇笔记…</option>
              {state.notes.slice(0, 50).map((n) => (
                <option key={n.id} value={n.id}>
                  {n.selectedTitle || n.topicTitle}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="ly-title">笔记标题</label>
          <input id="ly-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="ly-body">正文</label>
          <textarea id="ly-body" className="textarea" rows={8} value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
        </div>
        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="ly-goal">内容目标</label>
            <select id="ly-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as ContentGoal)}>
              {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="field">
            <label>话题标签</label>
            <div className="row wrap">
              {tags.length === 0 && <span className="muted" style={{ fontSize: 13 }}>无（可从内容库带入）</span>}
              {tags.map((t) => <span key={t} className="badge">#{t}</span>)}
            </div>
          </div>
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Sparkles size={16} aria-hidden />
            {loading ? "拆页中…" : `生成排版方案 (${official ? "10 积分" : "免扣积分"})`}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {official ? "单次扣除 10 积分" : "自建 Key 直连"}
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && (
        <>
          <div className="card card-pad mt16">
            <div className="row-between">
              <h2 className="card-title mb0">页面结构（{result.totalPages} 页 · {result.ratio}）</h2>
              <span className="badge badge-red">{profile.contentTrack}</span>
            </div>
            <div className="layout-pages mt12">
              {result.pages.map((p) => {
                const on = selectedPages.includes(p.pageNo);
                return (
                  <div
                    key={p.pageNo}
                    className="layout-page-card"
                    role="checkbox"
                    aria-checked={on}
                    aria-label={`第 ${p.pageNo} 页 ${p.role}`}
                    tabIndex={0}
                    onClick={() => togglePage(p.pageNo)}
                    onKeyDown={(e) => e.key === "Enter" && togglePage(p.pageNo)}
                    title={on ? "点击取消这一页（不参与渲染）" : "点击选中这一页"}
                    style={{
                      cursor: "pointer",
                      borderRadius: "var(--radius)",
                      outline: on ? "2px solid var(--accent)" : "2px solid transparent",
                      outlineOffset: 2,
                      opacity: on ? 1 : 0.45,
                    }}
                  >
                    <div
                      className="layout-page-preview"
                      style={{ background: p.bgColor }}
                    >
                      <span className="layout-page-no">{on ? `✓ ${p.pageNo}` : p.pageNo}</span>
                      <span className="layout-page-role">{p.role}</span>
                      <div className="layout-page-headline">{p.headline}</div>
                      <ul className="layout-page-body">
                        {p.body.slice(0, 4).map((b, i) => (
                          <li key={`${b}-${i}`}>{b.length > 16 ? `${b.slice(0, 16)}…` : b}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card card-pad mt16">
            <div className="row-between">
              <h2 className="card-title mb0">导出图片（3:4 · 1080×1440）</h2>
              <RenderButton
                rendering={rendering}
                label={`渲染选中页面（${selectedPages.length} 页）`}
                onClick={renderAll}
              />
            </div>
            <RunError error={renderError} />
            <RenderGallery images={images} notify={env.notify} />

            {images && images.length > 0 && (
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
                  onClick={() => saveThumbsToNote(saveTarget)}
                >
                  保存排版到这篇笔记
                </button>
              </div>
            )}
          </div>

        </>
      )}
    </div>
  );
}
