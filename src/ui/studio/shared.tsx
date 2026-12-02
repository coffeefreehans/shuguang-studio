/**
 * AI 工作台共享件：工具执行 hook + 通用展示组件。
 */
import { useCallback, useState } from "react";
import { Copy, Download, ImageDown } from "lucide-react";
import { useStore } from "../../store/store";
import { apiRender, apiRunTool, type RenderedImage } from "../../api/client";
import { getProvider } from "../../providers";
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<T | null>(null);

  const run = useCallback(
    async (input: unknown): Promise<T | null> => {
      setError("");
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
    [toolId, opts.official, opts.model, state.llmConfig, state.auth?.token, dispatch, opts.onUpgrade],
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
