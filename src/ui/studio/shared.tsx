/**
 * AI 工作台共享件：工具执行 hook + 通用展示组件。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Download, ImageDown, Plus, Save, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useStore } from "../../store/store";
import { useCreditConfirm } from "../CreditConfirmModal";
import { apiRender, apiRunTool, type RenderedImage } from "../../api/client";
import { getProvider } from "../../providers";
import { getFeatureCreditAmount } from "../../domain/credits";
import type { ContentGoal } from "../../domain/types";
import { generateKeywordPlan, type KeywordPlan } from "../../domain/xhs/keywords";
import type { ToolCall, ToolId } from "../../domain/xhs/registry";

export interface PanelEnv {
  /** 跨工具跳转（可携带预填输入） */
  onOpenTool: (toolId: ToolId, preset?: Record<string, unknown>) => void;
  onUpgrade: () => void;
  notify: (msg: string) => void;
  preset?: Record<string, unknown>;
}

export interface ToolRunState<T> {
  loading: boolean;
  error: string;
  result: T | null;
  setResult: (r: T | null) => void;
  run: (input: unknown) => Promise<T | null>;
}

/** 统一工具执行：官方模型走服务端（扣额度），自定义模型本地直连（免额度）。 */
export function useToolRun<T>(
  toolId: ToolId,
  opts: { official: boolean; model: string; onUpgrade: () => void },
): ToolRunState<T> {
  const { state, dispatch } = useStore();
  const confirmCredits = useCreditConfirm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<T | null>(null);

  const run = useCallback(
    async (input: unknown): Promise<T | null> => {
      setError("");
      if (opts.official) {
        const cost = getFeatureCreditAmount(toolId);
        if (cost > 0) {
          const ok = await confirmCredits({
            featureId: toolId,
            cost,
            onUpgrade: opts.onUpgrade,
          });
          if (!ok) return null;
        }
      }
      setLoading(true);
      try {
        if (!opts.official) {
          const provider = getProvider(state.llmConfig);
          const r = await provider.runTool({ tool: toolId, input } as ToolCall);
          setResult(r as T);
          return r as T;
        }
        const resp = await apiRunTool<T>(
          state.auth?.token ?? "",
          toolId,
          input,
          opts.model || undefined,
        );
        dispatch({
          type: "setGenerate",
          count: resp.usage.generateCount,
          quotaOverride: resp.usage.quotaOverride ?? null,
        });
        setResult(resp.result);
        return resp.result;
      } catch (e) {
        if (
          typeof e === "object" &&
          e !== null &&
          (e as { status?: number }).status === 402
        ) {
          opts.onUpgrade();
        } else {
          setError(e instanceof Error ? e.message : "执行失败，请重试");
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toolId, opts.official, opts.model, state.llmConfig, state.auth?.token, dispatch, opts.onUpgrade, confirmCredits],
  );

  return { loading, error, result, setResult, run };
}

/** 账号全量上下文（总控/体检类工具输入）。 */
export function useAccountContext() {
  const { state } = useStore();
  const profile =
    state.profiles.find((p) => p.id === state.activeProfileId) ?? state.profiles[0];
  return {
    profile,
    notes: state.notes,
    records: state.records,
    packages: state.packages,
  };
}

export function ScoreBar({
  label,
  value,
  max = 100,
  color = "var(--accent)",
  hint,
}: {
  label: string;
  value: number;
  max?: number;
  color?: string;
  hint?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="row-between" style={{ fontSize: 13 }}>
        <span>{label}</span>
        <span className="strong">{hint ?? value}</span>
      </div>
      <div className="scorebar-track">
        <div className="scorebar-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export function CopyBtn({
  text,
  notify,
  label = "复制",
}: {
  text: string;
  notify: (msg: string) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        notify("已复制");
      }}
    >
      <Copy size={14} aria-hidden />
      {label}
    </button>
  );
}

export function SeverityBadge({ severity }: { severity: "critical" | "warning" | "info" }) {
  const map = {
    critical: { label: "严重", cls: "badge-red" },
    warning: { label: "预警", cls: "badge-amber" },
    info: { label: "提示", cls: "" },
  } as const;
  const m = map[severity];
  return <span className={`badge ${m.cls}`}>{m.label}</span>;
}

export function ResultCard({
  title,
  children,
  right,
}: {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="card card-pad mt16">
      <div className="row-between">
        <h2 className="card-title mb0">{title}</h2>
        {right}
      </div>
      {children}
    </div>
  );
}

export function RunError({ error }: { error: string }) {
  if (!error) return null;
  return (
    <div className="mt12 strong" style={{ color: "var(--danger)" }} role="alert">
      {error}
    </div>
  );
}

/** 服务端渲染 hook：把方案画成 3:4 PNG。 */
export function useRender() {
  const { state } = useStore();
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState("");
  const [images, setImages] = useState<RenderedImage[] | null>(null);

  const render = useCallback(
    async (payload: { kind: "cover" | "layout"; title: string; plan: unknown }) => {
      setRenderError("");
      setRendering(true);
      try {
        const resp = await apiRender(state.auth?.token ?? "", payload);
        setImages(resp.images);
        return resp.images;
      } catch (e) {
        setRenderError(e instanceof Error ? e.message : "渲染失败，请重试");
        return null;
      } finally {
        setRendering(false);
      }
    },
    [state.auth?.token],
  );

  return { rendering, renderError, images, render, setImages };
}

function downloadImage(img: RenderedImage, index: number) {
  const a = document.createElement("a");
  a.href = img.dataUrl;
  a.download = `rednote-${String(index + 1).padStart(2, "0")}-${img.label || "page"}.png`;
  a.click();
}

/** 渲染结果画廊：3:4 图预览 + 单张/全部下载。 */
export function RenderGallery({ images, notify }: {
  images: RenderedImage[] | null;
  notify: (msg: string) => void;
}) {
  if (!images || images.length === 0) return null;
  return (
    <div className="mt12">
      <div className="row-between">
        <span className="muted" style={{ fontSize: 13 }}>
          {images.length === 1 ? "封面图 1080×1440" : `共 ${images.length} 页 · 1080×1440`}
        </span>
        {images.length > 1 && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              images.forEach((img, i) => setTimeout(() => downloadImage(img, i), i * 300));
              notify(`开始下载 ${images.length} 张图片`);
            }}
          >
            <Download size={14} aria-hidden />
            打包下载全部
          </button>
        )}
      </div>
      <div className="render-grid mt8">
        {images.map((img, i) => (
          <div key={`${img.pageNo}-${i}`} className="render-card">
            <img src={img.dataUrl} alt={`${img.pageNo} ${img.label}`} />
            <div className="row-between mt8">
              <span className="strong" style={{ fontSize: 13 }}>
                {img.pageNo}. {img.label}
              </span>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => downloadImage(img, i)}>
                <Download size={14} aria-hidden />
                下载
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 「渲染成图」按钮行（封面/排版面板共用）。 */
export function RenderButton({ rendering, onClick, label }: {
  rendering: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button type="button" className="btn" onClick={onClick} disabled={rendering}>
      <ImageDown size={16} aria-hidden />
      {rendering ? "渲染中…" : label}
    </button>
  );
}

function draftStorageKey(profileId: string, toolId: ToolId): string {
  return `rednote-studio-draft:${profileId || "default"}:${toolId}`;
}

function readStudioDraft<T>(profileId: string, toolId: ToolId): T | null {
  try {
    const raw = localStorage.getItem(draftStorageKey(profileId, toolId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** 按账号档案持久化可编辑草稿（本地生成、AI 生成与手动编辑统一落地到这里）。 */
export function useStudioDraft<T>(profileId: string, toolId: ToolId) {
  const [draft, setDraftState] = useState<T | null>(() => readStudioDraft<T>(profileId, toolId));

  useEffect(() => {
    setDraftState(readStudioDraft<T>(profileId, toolId));
  }, [profileId, toolId]);

  const setDraft = useCallback(
    (next: T | null | ((prev: T | null) => T | null)) => {
      setDraftState((prev) => {
        const value = typeof next === "function"
          ? (next as (p: T | null) => T | null)(prev)
          : next;
        try {
          const key = draftStorageKey(profileId, toolId);
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, JSON.stringify(value));
        } catch {
          // 存储失败时静默降级
        }
        return value;
      });
    },
    [profileId, toolId],
  );

  return [draft, setDraft] as const;
}

/** 可增删改的字符串列表编辑器（定位/选题/埋词面板共用）。 */
export function EditableStringList({
  items,
  onChange,
  placeholder = "输入内容",
  addLabel = "添加一条",
}: {
  items: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  addLabel?: string;
}) {
  return (
    <div className="stack-12 mt8" style={{ gap: 8 }}>
      {items.map((item, idx) => (
        <div key={idx} className="row" style={{ gap: 6, alignItems: "center" }}>
          <input
            className="input"
            value={item}
            placeholder={placeholder}
            onChange={(e) => {
              const next = [...items];
              next[idx] = e.target.value;
              onChange(next);
            }}
          />
          <button
            type="button"
            className="btn btn-sm"
            aria-label="删除"
            onClick={() => onChange(items.filter((_, i) => i !== idx))}
          >
            <Trash2 size={14} aria-hidden />
          </button>
        </div>
      ))}
      <div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onChange([...items, ""])}
        >
          <Plus size={14} aria-hidden />
          {addLabel}
        </button>
      </div>
    </div>
  );
}

/** 可增删的标签词编辑条（用于调性标签/搜索标签/评论区截流词）。 */
export function EditableChipList({
  items,
  onChange,
  placeholder = "输入后回车或点添加",
  prefix = "",
  badgeClass = "headline-chip",
}: {
  items: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  prefix?: string;
  badgeClass?: string;
}) {
  const [draftTag, setDraftTag] = useState("");

  function addTag() {
    const clean = draftTag.trim().replace(/^#/, "");
    if (!clean) return;
    if (!items.includes(clean)) onChange([...items, clean]);
    setDraftTag("");
  }

  return (
    <div className="mt8">
      <div className="row wrap" style={{ gap: 8 }}>
        {items.map((t, idx) => (
          <span key={`${t}-${idx}`} className={badgeClass} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {prefix}{t}
            <button
              type="button"
              aria-label={`移除 ${t}`}
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              style={{
                border: "none",
                background: "transparent",
                color: "inherit",
                cursor: "pointer",
                padding: 0,
                fontSize: 13,
                lineHeight: 1,
                opacity: 0.75,
              }}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="row mt8" style={{ gap: 6, maxWidth: 360 }}>
        <input
          className="input"
          value={draftTag}
          placeholder={placeholder}
          onChange={(e) => setDraftTag(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addTag();
            }
          }}
        />
        <button type="button" className="btn btn-sm" onClick={addTag}>
          <Plus size={14} aria-hidden />
          添加
        </button>
      </div>
    </div>
  );
}

/** 在文本框光标位置插入文本（无选区时追加到末尾）。 */
export function insertTextAtCursor(
  el: HTMLTextAreaElement | HTMLInputElement | null,
  current: string,
  snippet: string,
): string {
  const word = snippet.trim();
  if (!word) return current;
  if (!el) return current ? `${current}\n${word}` : word;
  const start = el.selectionStart ?? current.length;
  const end = el.selectionEnd ?? current.length;
  return `${current.slice(0, start)}${word}${current.slice(end)}`;
}

/** 实时关键词埋入检测条：绿标表示已埋入，点击未埋入的词可直接插入正文。 */
export function KeywordHitBar({
  keywords,
  title,
  body,
  onInsertBody,
}: {
  keywords: string[];
  title: string;
  body: string;
  onInsertBody: (word: string) => void;
}) {
  const unique = [...new Set(keywords.map((k) => k.trim()).filter(Boolean))];
  if (unique.length === 0) return null;
  const hitCount = unique.filter((w) => title.includes(w) || body.includes(w)).length;

  return (
    <div className="hint-block mt8">
      <div className="row-between wrap" style={{ gap: 6 }}>
        <span className="strong" style={{ fontSize: 12.5 }}>
          埋词检查（已埋 {hitCount}/{unique.length} 个 · 点未埋入的词直接插进正文）
        </span>
      </div>
      <div className="row wrap mt8" style={{ gap: 6 }}>
        {unique.map((w) => {
          const hit = title.includes(w) || body.includes(w);
          return hit ? (
            <span key={w} className="badge badge-green">
              ✓ {w}
            </span>
          ) : (
            <button
              key={w}
              type="button"
              className="pill"
              onClick={() => onInsertBody(w)}
              title={`点击将「${w}」插入正文`}
            >
              + {w}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface NoteSeoDraft {
  title: string;
  body: string;
  tags: string[];
  commentGuide: string;
}

/**
 * 写后搜索优化组件：基于已经写好的笔记标题与正文，检查并补齐搜索词、#标签与首评词。
 * 被「笔记写作（成稿后）」「内容库编辑（搜索埋词页签）」「搜索埋词面板」共用。
 */
export function NoteSeoOptimizer({
  value,
  goal,
  track,
  audience,
  product,
  onChange,
  onSave,
  saveLabel = "保存优化结果",
  notify,
  official = true,
  model = "",
  onUpgrade,
}: {
  value: NoteSeoDraft;
  goal: ContentGoal;
  track: string;
  audience?: string;
  product?: string;
  onChange: (next: NoteSeoDraft) => void;
  onSave?: () => void;
  saveLabel?: string;
  notify: (msg: string) => void;
  official?: boolean;
  model?: string;
  onUpgrade?: () => void;
}) {
  const [plan, setPlan] = useState<KeywordPlan | null>(null);
  const [customWord, setCustomWord] = useState("");
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const { loading, error, result, run } = useToolRun<KeywordPlan>("keywords", {
    official,
    model,
    onUpgrade: onUpgrade ?? (() => {}),
  });

  useEffect(() => {
    if (result) setPlan(result);
  }, [result]);

  // 初次进入且有标题时，自动免费生成一版本地搜索词检查（0 积分），不用用户干等
  useEffect(() => {
    if (plan || !value.title.trim()) return;
    setPlan(
      generateKeywordPlan({
        topic: value.title.trim(),
        goal,
        track,
        audience,
        product,
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.title]);

  function handleAnalyzeLocal() {
    const seed = value.title.trim() || track.trim() || "笔记主题";
    setPlan(
      generateKeywordPlan({
        topic: seed,
        goal,
        track,
        audience,
        product,
      }),
    );
    notify("已根据当前笔记内容生成搜索词检查清单");
  }

  async function handleAnalyzeAI() {
    const seed = value.title.trim() || track.trim() || "笔记主题";
    await run({ topic: seed, goal, track, audience, product });
  }

  function addCustomWord() {
    const w = customWord.trim();
    if (!w) return;
    setPlan((prev) => {
      const base =
        prev ??
        generateKeywordPlan({
          topic: value.title.trim() || w,
          goal,
          track,
          audience,
          product,
        });
      if (base.keywords.some((k) => k.word === w)) return base;
      return {
        ...base,
        keywords: [
          {
            word: w,
            type: "长尾词",
            demand: 70,
            competition: 35,
            placement: ["正文", "标签"],
            reason: "手动添加的搜索词",
          },
          ...base.keywords,
        ],
      };
    });
    setCustomWord("");
  }

  const coreWord = plan?.coreWord.trim() ?? "";
  const titleHasCore = Boolean(coreWord && value.title.includes(coreWord));
  const headHasCore = Boolean(coreWord && value.body.slice(0, 25).includes(coreWord));
  const allWords = plan
    ? [plan.coreWord, ...plan.keywords.map((k) => k.word)].filter(
        (w, i, arr) => Boolean(w.trim()) && arr.indexOf(w) === i,
      )
    : [];

  return (
    <div className="stack-12">
      <div className="row-between wrap" style={{ gap: 8 }}>
        <div className="row wrap" style={{ gap: 8 }}>
          <button type="button" className="btn btn-sm btn-primary" onClick={handleAnalyzeLocal}>
            <Wand2 size={14} aria-hidden />
            提取/刷新搜索词
          </button>
          <button type="button" className="btn btn-sm" onClick={handleAnalyzeAI} disabled={loading}>
            <Sparkles size={14} aria-hidden />
            {loading ? "AI 拓词中…" : "AI 智能拓词"}
          </button>
        </div>
        {onSave && (
          <button type="button" className="btn btn-sm btn-primary" onClick={onSave}>
            <Save size={14} aria-hidden />
            {saveLabel}
          </button>
        )}
      </div>

      <RunError error={error} />

      <div className="field">
        <div className="row-between wrap" style={{ gap: 8 }}>
          <label htmlFor="seo-title-input">1. 笔记标题（搜得到的关键）</label>
          {coreWord && (
            titleHasCore ? (
              <span className="badge badge-green">✓ 标题已含核心词「{coreWord}」</span>
            ) : (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  onChange({
                    ...value,
                    title: value.title ? `${coreWord}｜${value.title}` : coreWord,
                  })
                }
              >
                + 把「{coreWord}」放进标题
              </button>
            )
          )}
        </div>
        <input
          id="seo-title-input"
          className="input"
          value={value.title}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
          placeholder="先写好标题，再检查有没有带核心搜索词"
        />
        {plan && plan.titlePatterns.length > 0 && (
          <div className="row wrap mt8" style={{ gap: 6, alignItems: "center" }}>
            <span className="muted" style={{ fontSize: 12 }}>标题改写参考（点一下替换）：</span>
            {plan.titlePatterns.map((tp) => (
              <button
                key={tp}
                type="button"
                className="pill"
                onClick={() => onChange({ ...value, title: tp })}
              >
                {tp}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="field">
        <div className="row-between wrap" style={{ gap: 8 }}>
          <label htmlFor="seo-body-input">2. 正文前 20 字与正文补词</label>
          {coreWord && (
            headHasCore ? (
              <span className="badge badge-green">✓ 前 20 字已含「{coreWord}」</span>
            ) : (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  onChange({
                    ...value,
                    body: `先说${coreWord}：\n${value.body}`,
                  })
                }
              >
                + 加到首句开头
              </button>
            )
          )}
        </div>

        <KeywordHitBar
          keywords={allWords}
          title={value.title}
          body={value.body}
          onInsertBody={(w) =>
            onChange({
              ...value,
              body: insertTextAtCursor(bodyRef.current, value.body, w),
            })
          }
        />

        <div className="row mt8" style={{ gap: 6, maxWidth: 360 }}>
          <input
            className="input"
            value={customWord}
            placeholder="自己加一个想埋的词（回车添加）"
            onChange={(e) => setCustomWord(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomWord();
              }
            }}
          />
          <button type="button" className="btn btn-sm" onClick={addCustomWord}>
            <Plus size={14} aria-hidden />
            加词
          </button>
        </div>

        <textarea
          ref={bodyRef}
          id="seo-body-input"
          className="textarea mt8"
          rows={7}
          value={value.body}
          onChange={(e) => onChange({ ...value, body: e.target.value })}
          placeholder="在此微调正文，点击上方未埋入的词可直接插入到光标位置"
        />
      </div>

      <div className="grid grid-2">
        <div className="field">
          <div className="row-between wrap" style={{ gap: 6 }}>
            <label>3. 文末 #话题标签</label>
            {plan && plan.tagSuggestions.length > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const merged = [
                    ...new Set([
                      ...value.tags,
                      ...plan.tagSuggestions.map((t) => t.replace(/^#/, "").trim()).filter(Boolean),
                    ]),
                  ].slice(0, 10);
                  onChange({ ...value, tags: merged });
                  notify("已补齐推荐 #标签");
                }}
              >
                补齐推荐标签
              </button>
            )}
          </div>
          <EditableChipList
            items={value.tags}
            onChange={(tags) => onChange({ ...value, tags })}
            placeholder="添加 #标签，回车确认"
            prefix="#"
          />
        </div>

        <div className="field">
          <label htmlFor="seo-comment-input">4. 发完抢首评（带搜索词）</label>
          <input
            id="seo-comment-input"
            className="input"
            value={value.commentGuide}
            onChange={(e) => onChange({ ...value, commentGuide: e.target.value })}
            placeholder="发完自己抢首评带入的词或引导语"
          />
          {plan && plan.commentKeywords.length > 0 && (
            <div className="row wrap mt8" style={{ gap: 6 }}>
              {plan.commentKeywords.map((ck) => (
                <button
                  key={ck}
                  type="button"
                  className="pill"
                  onClick={() =>
                    onChange({
                      ...value,
                      commentGuide: value.commentGuide ? `${value.commentGuide} ${ck}` : ck,
                    })
                  }
                >
                  + {ck}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {onSave && (
        <div className="row wrap" style={{ gap: 8 }}>
          <button type="button" className="btn btn-primary" onClick={onSave}>
            <Save size={15} aria-hidden />
            {saveLabel}
          </button>
          <CopyBtn
            text={`${value.title}\n\n${value.body}\n\n${value.tags.map((t) => `#${t}`).join(" ")}`}
            notify={notify}
            label="复制优化后全文"
          />
        </div>
      )}
    </div>
  );
}
