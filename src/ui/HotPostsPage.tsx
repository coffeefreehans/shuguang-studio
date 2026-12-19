import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Bot,
  Clock3,
  ExternalLink,
  Flame,
  Heart,
  ImageOff,
  LoaderCircle,
  MessageCircle,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { apiExtractCase, apiHotPosts, getProxyImageUrl } from "../api/client";
import { useStore } from "../store/store";
import { useCreditConfirm } from "./CreditConfirmModal";
import { MonitorPanel } from "./MonitorPanel";
import { StaggerGroup, StaggerItem } from "./motion";
import { CommentsModal } from "./CommentsModal";
import { apiXhsComments, type CommentAnalysisResp } from "../api/client";
import {
  extractCaseLocal,
  extractUrlFromText,
  getCaseSourceUrl,
  type CaseTemplate,
} from "../domain/case";
import {
  RANKING_PERIOD_LABELS,
  type HotPost,
  type HotPostRanking,
  type RankingPeriod,
} from "../domain/hotposts";
import type { Page } from "./ui";

/** 排行榜页面回调属性。 */
interface HotPostsPageProps {
  /** 全局消息提示方法。 */
  notify: (message: string) => void;
  onNavigate: (page: Page) => void;
  onSelectCaseForGenerate?: (caseId: string, topic?: string) => void;
  focusPost?: { noteId: string; category?: string; nonce: number } | null;
  onConsumeFocus?: () => void;
}

/** 稳定显示平台互动数。 */
function formatCount(count: number): string {
  if (count >= 100_000_000) return `${(count / 100_000_000).toFixed(1)}亿`;
  if (count >= 10_000) return `${(count / 10_000).toFixed(1)}万`;
  return count.toLocaleString("zh-CN");
}

/** 格式化最近采集时间。 */
function formatUpdatedAt(timestamp: number | null): string {
  if (!timestamp) return "暂无更新";
  return new Date(timestamp).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** 显示真实封面，通过后端代理彻底避免防盗链 403 碎图。 */
function HotPostCover({ post }: { post: HotPost }) {
  const [failed, setFailed] = useState(false);
  const proxyUrl = getProxyImageUrl(post.coverUrl);
  if (!proxyUrl || failed) {
    return (
      <div className="hot-post-cover hot-post-cover-empty" aria-label="封面暂不可用">
        <ImageOff size={22} aria-hidden />
      </div>
    );
  }
  return (
    <img
      className="hot-post-cover"
      src={proxyUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

/** 真实采集生成的热门笔记排行榜 + AI 案例拆解抽屉。 */
export function HotPostsPage({
  notify,
  onNavigate,
  onSelectCaseForGenerate,
  focusPost,
  onConsumeFocus,
}: HotPostsPageProps) {
  const { state, dispatch } = useStore();
  const confirmCredits = useCreditConfirm();
  const token = state.auth?.token ?? "";

  const [view, setView] = useState<"ranking" | "monitor">("ranking");
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(null);

  // 分类栏鼠标拖拽滚动
  const categoryBarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = categoryBarRef.current;
    if (!bar) return;
    let down = false;
    let startX = 0;
    let startScroll = 0;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      down = true;
      startX = e.clientX;
      startScroll = bar.scrollLeft;
      bar.classList.add("dragging");
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      bar.scrollLeft = startScroll - (e.clientX - startX);
    };
    const onUp = () => {
      down = false;
      bar.classList.remove("dragging");
    };
    bar.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      bar.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);
  const [commentsState, setCommentsState] = useState<
    | { phase: "loading"; noteId: string }
    | { phase: "error"; noteId: string; message: string }
    | { phase: "done"; noteId: string; analysis: CommentAnalysisResp }
    | null
  >(null);
  const [category, setCategory] = useState("all");
  const [period, setPeriod] = useState<RankingPeriod>("total");
  const [ranking, setRanking] = useState<HotPostRanking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 自定义快速拆解输入框
  const [customInput, setCustomInput] = useState("");
  const [customCategory, setCustomCategory] = useState("美妆个护");

  // 正在拆解中的状态
  const [extracting, setExtracting] = useState(false);
  const [extractedModal, setExtractedModal] = useState<CaseTemplate | null>(null);

  async function openComments(noteId: string) {
    setCommentsState({ phase: "loading", noteId });
    try {
      const resp = await apiXhsComments(token, noteId);
      setCommentsState({ phase: "done", noteId, analysis: resp.analysis });
    } catch (e) {
      setCommentsState({
        phase: "error",
        noteId,
        message: e instanceof Error ? e.message : "评论采集失败",
      });
    }
  }

  const loadRanking = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiHotPosts(category, period);
      setRanking(result);
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "排行榜加载失败";
      setError(message);
      notify(message);
    } finally {
      setLoading(false);
    }
  }, [category, period, notify]);

  useEffect(() => {
    void loadRanking();
  }, [loadRanking]);

  // 支持从对标案例库跳回热榜并定位指定笔记
  useEffect(() => {
    if (!focusPost) return;
    setView("ranking");
    setCategory(focusPost.category || "all");
    setHighlightedNoteId(focusPost.noteId);
  }, [focusPost]);

  useEffect(() => {
    if (!focusPost || loading || !ranking) return;
    const found = ranking.posts.some((p) => p.noteId === focusPost.noteId);
    if (!found && category !== "all") {
      setCategory("all");
      return;
    }
    if (found) {
      const timer = window.setTimeout(() => {
        const el = document.getElementById(`hot-post-${focusPost.noteId}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 80);
      onConsumeFocus?.();
      return () => window.clearTimeout(timer);
    }
    notify("该笔记当前已不在最新热榜中，可直接点原帖链接查看");
    onConsumeFocus?.();
  }, [focusPost, loading, ranking, category, notify, onConsumeFocus]);

  // 从热榜笔记一键 AI 拆解
  async function handleExtractFromPost(post: HotPost) {
    if (token) {
      const ok = await confirmCredits({ featureId: "case_extract" });
      if (!ok) return;
    }
    setExtracting(true);
    try {
      if (token) {
        const res = await apiExtractCase(token, {
          title: post.title,
          categoryLabel: post.categoryLabel,
          sourceUrl: post.sourceUrl,
          authorName: post.authorName,
          heatScore: post.heatScore,
          sourceNoteId: post.noteId,
          sourceCategory: post.category,
        });
        if (res.usage) {
          dispatch({
            type: "setGenerate",
            count: res.usage.generateCount,
            quotaOverride: res.usage.quotaOverride ?? null,
          });
        }
        setExtractedModal(res.caseTemplate);
      } else {
        const localCase = extractCaseLocal({
          title: post.title,
          categoryLabel: post.categoryLabel,
          sourceUrl: post.sourceUrl,
          authorName: post.authorName,
          heatScore: post.heatScore,
          sourceNoteId: post.noteId,
          sourceCategory: post.category,
        });
        setExtractedModal(localCase);
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "AI 拆解失败，请重试");
    } finally {
      setExtracting(false);
    }
  }

  // 从自定义输入文本/链接进行 AI 拆解
  async function handleCustomExtract() {
    const raw = customInput.trim();
    if (!raw) {
      notify("请输入小红书标题或文案");
      return;
    }
    if (token) {
      const ok = await confirmCredits({ featureId: "case_extract" });
      if (!ok) return;
    }
    const parsedUrl = extractUrlFromText(raw);
    const cleanTitle = raw.replace(/https?:\/\/\S+/gi, "").trim().slice(0, 60) || raw.slice(0, 60);
    setExtracting(true);
    try {
      if (token) {
        const res = await apiExtractCase(token, {
          title: cleanTitle,
          content: raw,
          categoryLabel: customCategory,
          sourceUrl: parsedUrl,
          heatScore: 92,
        });
        if (res.usage) {
          dispatch({
            type: "setGenerate",
            count: res.usage.generateCount,
            quotaOverride: res.usage.quotaOverride ?? null,
          });
        }
        setExtractedModal(res.caseTemplate);
      } else {
        const localCase = extractCaseLocal({
          title: cleanTitle,
          body: raw,
          categoryLabel: customCategory,
          sourceUrl: parsedUrl,
          heatScore: 92,
        });
        setExtractedModal(localCase);
      }
      setCustomInput("");
    } catch (e) {
      notify(e instanceof Error ? e.message : "AI 拆解失败，请重试");
    } finally {
      setExtracting(false);
    }
  }

  // 保存提炼出的案例到案例库
  function handleSaveExtractedCase() {
    if (!extractedModal) return;
    dispatch({ type: "addCase", case: extractedModal });
    notify(`已将「${extractedModal.name}」保存至案例库`);
    setExtractedModal(null);
  }

  // 套用此案例直接去生成
  function handleUseAndGenerate() {
    if (!extractedModal) return;
    dispatch({ type: "addCase", case: extractedModal });
    if (onSelectCaseForGenerate) {
      onSelectCaseForGenerate(extractedModal.id, extractedModal.exampleTitle);
    }
    setExtractedModal(null);
    onNavigate("generate");
  }

  return (
    <div>
      <div className="page-head hot-post-page-head">
        <div>
          <h1 className="page-title">热门排行榜</h1>
          <p className="page-desc">
            {ranking?.sourceLabel || "热门公开样本"} · 快速拆解标题与正文骨架
          </p>
        </div>
        <button className="btn" onClick={loadRanking} disabled={loading}>
          <RefreshCw size={16} aria-hidden />
          刷新页面
        </button>
      </div>

      <div className="row-between wrap" style={{ marginBottom: 16 }}>
        <div className="pill-group" role="group" aria-label="视图切换">
          <button
            className={`pill ${view === "ranking" ? "active" : ""}`}
            onClick={() => setView("ranking")}
            aria-pressed={view === "ranking"}
          >
            热榜
          </button>
          <button
            className={`pill ${view === "monitor" ? "active" : ""}`}
            onClick={() => setView("monitor")}
            aria-pressed={view === "monitor"}
          >
            竞品监控
          </button>
        </div>
      </div>

      {view === "monitor" && (
        <MonitorPanel
          ranking={ranking}
          onOpenNote={(url) => window.open(url, "_blank", "noopener")}
        />
      )}

      {view === "ranking" && (
      <>
      {/* 快捷粘贴拆解卡片 */}
      <div
        className="card card-pad"
        style={{
          marginBottom: 16,
          background: "linear-gradient(135deg, var(--surface) 0%, var(--surface-2) 100%)",
          border: "1px solid var(--border-strong)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        <div className="row-between wrap" style={{ gap: 8 }}>
          <h2 className="card-title mb0" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: "var(--radius-sm)",
                background: "var(--accent-soft)",
                color: "var(--accent)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Sparkles size={16} aria-hidden />
            </span>
            粘贴笔记链接或文案，一键拆解
          </h2>
        </div>
        <p className="muted" style={{ fontSize: 13, margin: "6px 0 0" }}>
          自动提炼开头钩子、段落骨架并保存到对标库。
        </p>
        <div className="row wrap mt12" style={{ gap: 8 }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 260 }}
            placeholder="粘贴小红书爆款标题或文案..."
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
          />
          <select
            className="select"
            style={{ maxWidth: 140 }}
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
          >
            {(ranking?.categories.length ? ranking.categories.map((c) => c.label) : ["美妆个护", "穿搭", "美食"]).map(
              (label) => (
                <option key={label} value={label}>{label}</option>
              ),
            )}
          </select>
          <button
            className="btn btn-primary"
            onClick={handleCustomExtract}
            disabled={extracting}
          >
            <Bot size={16} aria-hidden />
            {extracting ? "正在深度拆解..." : "AI 拆解为案例"}
          </button>
        </div>
      </div>

      <div className="ranking-toolbar" aria-label="排行榜筛选">
        <div className="ranking-periods" role="group" aria-label="统计周期">
          {(Object.keys(RANKING_PERIOD_LABELS) as RankingPeriod[]).map((item) => (
            <button
              key={item}
              className={`ranking-period ${period === item ? "active" : ""}`}
              onClick={() => setPeriod(item)}
              aria-pressed={period === item}
            >
              {RANKING_PERIOD_LABELS[item]}
            </button>
          ))}
        </div>
        <div className="ranking-update muted">
          <Clock3 size={14} aria-hidden />
          更新于 {formatUpdatedAt(ranking?.updatedAt ?? null)}
        </div>
      </div>

      <div className="ranking-categories" ref={categoryBarRef} role="tablist" aria-label="内容分类">
        <button
          className={`ranking-category ${category === "all" ? "active" : ""}`}
          onClick={() => setCategory("all")}
          role="tab"
          aria-selected={category === "all"}
        >
          全部
        </button>
        {ranking?.categories.map((item) => (
          <button
            key={item.id}
            className={`ranking-category ${category === item.id ? "active" : ""}`}
            onClick={() => setCategory(item.id)}
            role="tab"
            aria-selected={category === item.id}
          >
            {item.label}
            <span>{item.count}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="empty" role="status">
          <LoaderCircle size={28} className="empty-icon ranking-spinner" aria-hidden />
          <div className="strong">正在读取排行榜</div>
        </div>
      ) : error ? (
        <div className="empty" role="alert">
          <Flame size={28} className="empty-icon" aria-hidden />
          <div className="strong">排行榜加载失败</div>
          <div className="mt8">{error}</div>
        </div>
      ) : !ranking || ranking.posts.length === 0 ? (
        <div className="empty">
          <Flame size={28} className="empty-icon" aria-hidden />
          <div className="strong">热榜数据准备中</div>
          <div className="mt8">本站热榜按小时自动更新，上线后即可看到各赛道实时笔记。</div>
          <button
            className="btn btn-sm mt12"
            onClick={() => onNavigate("generate")}
          >
            先去热点选题找灵感
          </button>
        </div>
      ) : (
        <StaggerGroup className="hot-post-list">
          {ranking.posts.map((post) => (
            <StaggerItem key={`${post.category}:${post.noteId}`}>
            <article
              id={`hot-post-${post.noteId}`}
              className={`hot-post-row ${highlightedNoteId === post.noteId ? "hot-post-row-highlight" : ""}`}
            >
              <div className={`hot-post-rank rank-${post.rank}`}>{post.rank}</div>
              <HotPostCover post={post} />
              <div className="hot-post-main">
                <div className="hot-post-category">{post.categoryLabel}</div>
                <h2 className="hot-post-title">{post.title}</h2>
                <div className="hot-post-author">
                  {post.authorAvatar ? (
                    <img
                      src={getProxyImageUrl(post.authorAvatar)}
                      alt=""
                      loading="lazy"
                    />
                  ) : null}
                  <span>{post.authorName || "小红书用户"}</span>
                </div>
                <div className="hot-post-metrics" aria-label="互动数据">
                  <span title="点赞">
                    <Heart size={14} aria-hidden /> {formatCount(post.likeCount)}
                  </span>
                  <span title="收藏">
                    <Bookmark size={14} aria-hidden /> {formatCount(post.favoriteCount)}
                  </span>
                  <span title="评论">
                    <MessageCircle size={14} aria-hidden /> {formatCount(post.commentCount)}
                  </span>
                  <span title={period === "total" ? "综合热度" : "周期新增热度"}>
                    <Flame size={14} aria-hidden /> {formatCount(post.periodScore)}
                  </span>
                </div>
                <div className="row wrap mt12">
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => handleExtractFromPost(post)}
                    disabled={extracting}
                  >
                    <Bot size={14} aria-hidden />
                    AI 拆解为案例
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      if (onSelectCaseForGenerate) {
                        onSelectCaseForGenerate("", post.title);
                      }
                      onNavigate("generate");
                    }}
                  >
                    <Sparkles size={14} aria-hidden />
                    以此选题生成
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => openComments(post.noteId)}
                  >
                    <MessageCircle size={14} aria-hidden />
                    评论分析
                  </button>
                  <a
                    className="btn btn-sm hot-post-link"
                    href={post.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={14} aria-hidden />
                    查看原文
                  </a>
                </div>
              </div>
            </article>
            </StaggerItem>
          ))}
        </StaggerGroup>
      )}

      </>
      )}

      {commentsState && (
        <CommentsModal
          state={commentsState}
          onClose={() => setCommentsState(null)}
          onUseTopic={(topic) => onSelectCaseForGenerate?.("", topic)}
        />
      )}

      {/* AI 拆解结果抽屉/弹窗 */}
      {extractedModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="AI 案例拆解结果">
          <div className="modal" style={{ maxWidth: 640 }}>
            <div className="modal-head">
              <div>
                <h2 className="modal-title">AI 爆款案例提炼完成</h2>
                <div className="muted mt4 row wrap" style={{ fontSize: 12, gap: 8 }}>
                  <span>
                    来源：{extractedModal.sourceTitle} · 预估热度分 {extractedModal.heat}
                  </span>
                  {getCaseSourceUrl(extractedModal) && (
                    <a
                      href={getCaseSourceUrl(extractedModal)}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="case-source-link"
                    >
                      查看原笔记 <ExternalLink size={12} aria-hidden />
                    </a>
                  )}
                </div>
              </div>
              <button
                className="modal-close"
                onClick={() => setExtractedModal(null)}
                aria-label="关闭"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            <div className="field">
              <label className="strong">案例名称</label>
              <div className="strong" style={{ fontSize: 15, color: "var(--accent)" }}>
                {extractedModal.name}
              </div>
              <div className="muted mt4" style={{ fontSize: 13 }}>
                {extractedModal.description}
              </div>
            </div>

            <div className="field">
              <label className="strong">黄金 3 秒开头钩子（Hook）</label>
              <div
                className="copy-block"
                style={{ background: "var(--surface-2)", padding: "8px 12px", borderRadius: 6 }}
              >
                {extractedModal.hook}
              </div>
            </div>

            <div className="field">
              <label className="strong">正文段落骨架（Outline）</label>
              <div
                style={{
                  background: "var(--surface-2)",
                  padding: "8px 12px",
                  borderRadius: 6,
                  fontSize: 13,
                  lineHeight: 1.6,
                }}
              >
                {extractedModal.outline.map((step, idx) => (
                  <div key={idx} style={{ color: "var(--text)" }}>
                    {step}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-2">
              <div className="field">
                <label className="strong">为什么能爆</label>
                <div className="muted" style={{ fontSize: 13 }}>
                  {extractedModal.why}
                </div>
              </div>
              <div className="field">
                <label className="strong">写作要点</label>
                <div className="muted" style={{ fontSize: 13 }}>
                  {extractedModal.writingTips}
                </div>
              </div>
            </div>

            <div className="row wrap mt16">
              <button className="btn btn-primary" onClick={handleSaveExtractedCase}>
                <Plus size={16} aria-hidden />
                保存到我的案例库
              </button>
              <button className="btn" onClick={handleUseAndGenerate}>
                <Sparkles size={16} aria-hidden />
                保存并立即套用生成
              </button>
              <button className="btn" onClick={() => setExtractedModal(null)}>
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
