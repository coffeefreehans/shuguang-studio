import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  ExternalLink,
  Flame,
  Hash,
  Heart,
  LoaderCircle,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  apiGetInspirations,
  apiMyNotesQr,
  apiMyNotesStatus,
  apiRefreshHotInspirations,
  apiSyncInspirations,
} from "../../api/client";
import {
  BUILTIN_INSPIRATIONS,
  type InspirationTopic,
} from "../../domain/inspiration";
import { useStore } from "../../store/store";

export type { InspirationTopic };

interface InspirationPageProps {
  notify: (msg: string) => void;
  onSelectInspirationForGenerate: (topic: InspirationTopic, selectedTitle: string) => void;
}

function formatSyncTime(ts: number | null): string {
  if (!ts) return "";
  return new Date(ts).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatLikes(n: number): string {
  if (n >= 10_000) return `${(n / 10_000).toFixed(1)}万`;
  return n.toLocaleString("zh-CN");
}

export function InspirationPage({ notify, onSelectInspirationForGenerate }: InspirationPageProps) {
  const { state } = useStore();
  const token = state.auth?.token ?? "";

  const [topics, setTopics] = useState<InspirationTopic[]>(BUILTIN_INSPIRATIONS);
  const [dataSource, setDataSource] = useState<"creator" | "shared" | "hotposts" | "builtin">("builtin");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [syncPhase, setSyncPhase] = useState<"idle" | "loadingQr" | "qr" | "syncing" | "refreshingHot">("idle");
  const [qrCode, setQrCode] = useState("");
  const [syncError, setSyncError] = useState("");
  const autoRefreshedRef = useRef(false);

  const [selectedCat, setSelectedCat] = useState("全部");
  const [searchKw, setSearchKw] = useState("");
  const [detailTopicId, setDetailTopicId] = useState<string | null>(null);

  const runSync = useCallback(
    async (silent = false) => {
      if (!token) {
        if (!silent) notify("请先登录账号后再连接小红书创作者中心");
        return;
      }
      setSyncPhase("syncing");
      setSyncError("");
      try {
        const res = await apiSyncInspirations(token);
        if (!res.connected) {
          setConnected(false);
          setSyncPhase("loadingQr");
          const qr = await apiMyNotesQr(token);
          if (qr.connected) {
            setConnected(true);
            const retry = await apiSyncInspirations(token);
            if (retry.items.length > 0) {
              setTopics(retry.items);
              setDataSource(retry.source);
              setUpdatedAt(retry.updatedAt);
              setSyncPhase("idle");
              if (!silent) notify(`已同步 ${retry.items.length} 条官方热门话题与活动`);
              return;
            }
          }
          if (qr.qrCode) {
            setQrCode(qr.qrCode);
            setSyncPhase("qr");
          } else {
            setSyncPhase("idle");
            setSyncError("未能获取创作者中心登录二维码，请稍后重试");
          }
          return;
        }
        setConnected(true);
        if (res.items.length > 0) {
          setTopics(res.items);
          setDataSource(res.source);
          setUpdatedAt(res.updatedAt);
          if (!silent) notify(`已更新 ${res.items.length} 条官方热门话题与活动`);
        } else if (!silent) {
          notify("暂未获取到新的官方话题");
        }
        setSyncPhase("idle");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "官方话题同步失败";
        setSyncPhase("idle");
        setSyncError(msg);
        if (!silent) notify(msg);
      }
    },
    [token, notify],
  );

  const startQrConnect = useCallback(async () => {
    if (!token) {
      notify("请先登录账号后再连接小红书创作者中心");
      return;
    }
    setSyncPhase("loadingQr");
    setSyncError("");
    try {
      const qr = await apiMyNotesQr(token);
      if (qr.connected) {
        setConnected(true);
        await runSync(false);
        return;
      }
      if (!qr.qrCode) {
        setSyncPhase("idle");
        setSyncError("获取登录二维码失败，请稍后重试");
        return;
      }
      setQrCode(qr.qrCode);
      setSyncPhase("qr");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "获取登录二维码失败";
      setSyncPhase("idle");
      setSyncError(msg);
    }
  }, [token, notify, runSync]);

  const refreshHotTopics = useCallback(
    async (silent = false) => {
      setSyncPhase("refreshingHot");
      setSyncError("");
      try {
        const res = await apiRefreshHotInspirations(token || undefined);
        if (res.items.length > 0) {
          setTopics(res.items);
          setDataSource(res.source);
          setUpdatedAt(res.updatedAt);
          if (!silent) notify(`已从全站热榜更新 ${res.items.length} 条热门话题`);
        } else if (!silent) {
          notify("当前暂无新的热榜话题，请稍后重试");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "刷新热门话题失败";
        if (!silent) {
          setSyncError(msg);
          notify(msg);
        }
      } finally {
        setSyncPhase("idle");
      }
    },
    [token, notify],
  );

  // 初次加载：读取已缓存的官方/热榜话题；未连接且无热榜数据时自动静默拉取一次热榜话题（免扫码）
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiGetInspirations(token || undefined)
      .then((res) => {
        if (cancelled) return;
        setConnected(res.connected);
        if (res.items.length > 0) {
          setTopics(res.items);
          setDataSource(res.source);
          setUpdatedAt(res.updatedAt);
        } else {
          setTopics(BUILTIN_INSPIRATIONS);
          setDataSource("builtin");
          setUpdatedAt(null);
          if (res.connected && token) {
            void runSync(true);
          } else if (!autoRefreshedRef.current) {
            autoRefreshedRef.current = true;
            void refreshHotTopics(true);
          }
        }
      })
      .catch(() => {
        // 读取失败时保留内置示例
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // 扫码连接轮询（不刷新登录页，连接成功后自动拉取官方热门话题）
  useEffect(() => {
    if (syncPhase !== "qr" || !token) return undefined;
    const timer = window.setInterval(async () => {
      const statusRes = await apiMyNotesStatus(token).catch(() => null);
      if (statusRes?.connected) {
        window.clearInterval(timer);
        setConnected(true);
        setQrCode("");
        notify("创作者中心连接成功，正在同步官方热门话题…");
        await runSync(false);
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [syncPhase, token, notify, runSync]);

  const categories = useMemo(
    () => ["全部", ...Array.from(new Set(topics.map((t) => t.category)))],
    [topics],
  );

  useEffect(() => {
    if (!categories.includes(selectedCat)) {
      setSelectedCat("全部");
    }
  }, [categories, selectedCat]);

  const filtered = topics.filter((item) => {
    if (selectedCat !== "全部" && item.category !== selectedCat) return false;
    if (searchKw.trim()) {
      const kw = searchKw.toLowerCase();
      const matchTag = item.officialTag.toLowerCase().includes(kw);
      const matchCat = item.category.toLowerCase().includes(kw);
      const matchAngle = item.angle.toLowerCase().includes(kw);
      const matchBuff = item.buff.toLowerCase().includes(kw);
      const matchTitle = item.titleCandidates.some((t) => t.toLowerCase().includes(kw));
      if (!matchTag && !matchCat && !matchAngle && !matchBuff && !matchTitle) return false;
    }
    return true;
  });

  const detailTopic = detailTopicId
    ? topics.find((item) => item.id === detailTopicId) ?? null
    : null;

  function pickTitle(item: InspirationTopic, title: string) {
    setDetailTopicId(null);
    notify(`已选中灵感标题：「${title}」，正在带入工坊矩阵...`);
    onSelectInspirationForGenerate(item, title);
  }

  const busy = syncPhase === "syncing" || syncPhase === "loadingQr" || syncPhase === "refreshingHot";

  return (
    <div className="inspiration-page">
      <div className="page-head">
        <div>
          <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
            <h1 className="page-title mb0">笔记灵感</h1>
            {dataSource === "builtin" ? (
              <span className="badge">示例选题</span>
            ) : dataSource === "hotposts" ? (
              <span className="badge badge-green">
                全站热榜提炼 · {topics.length} 条
                {updatedAt ? `（${formatSyncTime(updatedAt)}）` : ""}
              </span>
            ) : (
              <span className="badge badge-green">
                已同步创作者中心 · {topics.length} 条
                {updatedAt ? `（${formatSyncTime(updatedAt)}）` : ""}
              </span>
            )}
          </div>
          <p className="page-desc">
            {dataSource === "builtin"
              ? "当前展示内置示例，点击「刷新热门话题」即可免扫码获取各赛道实时热榜主题；也可连接创作者中心同步官方活动。"
              : dataSource === "hotposts"
                ? "已基于全站 10 大赛道实时热榜自动提炼热门话题与高赞标题（免扫码）；如需官方活动激励，也可连接创作者中心。"
                : "已接入小红书创作者中心官方「笔记灵感」经典话题与「活动中心」扶持活动，点击查看参考笔记与标题，一键带入工坊成稿。"}
          </p>
        </div>

        <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
          {connected ? (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => void runSync(false)}
              disabled={busy || loading}
            >
              {syncPhase === "syncing" ? (
                <>
                  <LoaderCircle size={14} className="ranking-spinner" aria-hidden />
                  同步官方话题中…
                </>
              ) : (
                <>
                  <RefreshCw size={14} aria-hidden />
                  同步官方话题
                </>
              )}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => void refreshHotTopics(false)}
                disabled={busy || loading}
              >
                {syncPhase === "refreshingHot" ? (
                  <>
                    <LoaderCircle size={14} className="ranking-spinner" aria-hidden />
                    拉取热门话题中…
                  </>
                ) : (
                  <>
                    <RefreshCw size={14} aria-hidden />
                    刷新热门话题
                  </>
                )}
              </button>
              {token && (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => void startQrConnect()}
                  disabled={busy || syncPhase === "qr"}
                >
                  {syncPhase === "loadingQr" ? (
                    <>
                      <LoaderCircle size={14} className="ranking-spinner" aria-hidden />
                      获取二维码…
                    </>
                  ) : syncPhase === "qr" ? (
                    "等待扫码…"
                  ) : (
                    <>
                      <QrCode size={14} aria-hidden />
                      连接创作者中心
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {syncPhase === "qr" && qrCode && (
        <div className="card card-pad mb16">
          <div className="xhs-login-panel">
            <img
              src={qrCode}
              alt="小红书创作者中心登录二维码"
              style={{
                width: 160,
                height: 160,
                objectFit: "contain",
                background: "#fff",
                padding: 6,
                borderRadius: 10,
                border: "1px solid var(--border)",
              }}
            />
            <div>
              <div className="strong">请使用小红书 App「扫一扫」连接创作者中心</div>
              <div className="muted mt8" style={{ fontSize: 12, lineHeight: 1.6 }}>
                连接后将自动抓取官方「笔记灵感」热门话题与「活动中心」流量扶持活动；会话会持久保存，后续可直接一键刷新。
              </div>
              <div className="row mt10" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-xs btn-secondary"
                  onClick={() => void startQrConnect()}
                >
                  <RefreshCw size={12} aria-hidden />
                  刷新二维码
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  onClick={() => {
                    setSyncPhase("idle");
                    setQrCode("");
                  }}
                >
                  暂不连接
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {syncError && (
        <div className="alert-banner mb16" role="status">
          <span>{syncError}</span>
        </div>
      )}

      {/* 赛道与关键词检索行 */}
      <div className="row-between mb16" style={{ flexWrap: "wrap", gap: 12 }}>
        <div className="pill-group">
          {categories.map((cat) => (
            <button
              key={cat}
              className={`pill ${selectedCat === cat ? "active" : ""}`}
              onClick={() => setSelectedCat(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="search-wrap" style={{ minWidth: 240, position: "relative" }}>
          <Search
            size={14}
            style={{
              position: "absolute",
              left: 12,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--text-3)",
            }}
            aria-hidden
          />
          <input
            className="input"
            style={{ paddingLeft: 34, height: 36, fontSize: 13 }}
            placeholder="搜索官方话题 / 选题关键词..."
            value={searchKw}
            onChange={(e) => setSearchKw(e.target.value)}
            aria-label="搜索灵感选题"
          />
        </div>
      </div>

      {/* 简约列表 */}
      {filtered.length === 0 ? (
        <div className="card">
          <div className="empty">
            <Sparkles size={24} className="empty-icon" aria-hidden />
            <div className="strong">没有匹配的灵感选题</div>
            <div className="mt8 muted">换个赛道分类或搜索关键词试试</div>
          </div>
        </div>
      ) : (
        <div className="compact-list">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="compact-row"
              role="button"
              tabIndex={0}
              onClick={() => setDetailTopicId(item.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setDetailTopicId(item.id);
                }
              }}
            >
              <div className="compact-row-main">
                <div className="compact-row-title-line">
                  <span className="insp-tag-pill">
                    <Hash size={12} aria-hidden />
                    {item.officialTag.replace("#", "")}
                  </span>
                  <span className="compact-row-title">{item.titleCandidates[0]}</span>
                  <span className="badge case-row-track">{item.category}</span>
                </div>
                <div className="compact-row-sub">
                  <span className="compact-row-ellipsis">{item.buff}</span>
                </div>
              </div>

              <div className="compact-row-right">
                <span className="badge case-row-goal">{item.goal}</span>
                <span className="case-row-heat" title="话题综合热度指数">
                  <Flame size={13} className="case-heat-icon" aria-hidden />
                  {item.heatIndex}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-primary compact-row-quick-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    notify(`已选中「${item.officialTag}」，正在带入 AI 工坊生成...`);
                    onSelectInspirationForGenerate(item, item.titleCandidates[0]);
                  }}
                >
                  <Sparkles size={13} aria-hidden />
                  创作
                </button>
                <ChevronRight size={16} className="compact-row-chevron" aria-hidden />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 二级弹窗：灵感选题详情与黄金标题候选 */}
      {detailTopic && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={detailTopic.officialTag}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailTopicId(null);
          }}
        >
          <div className="modal-shell" style={{ maxWidth: 680 }}>
            <button
              className="modal-close"
              onClick={() => setDetailTopicId(null)}
              aria-label="关闭"
            >
              <X size={18} aria-hidden />
            </button>
            <div className="modal">
              <div className="modal-head" style={{ paddingRight: 40, marginBottom: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
                    <span className="insp-tag-pill insp-tag-pill-lg">
                      <Hash size={13} aria-hidden />
                      {detailTopic.officialTag.replace("#", "")}
                    </span>
                    <span className="badge">{detailTopic.category}</span>
                    <span className="badge">{detailTopic.goal}</span>
                    <span className="case-card-heat-pill">
                      <Flame size={12} className="case-heat-icon" aria-hidden />
                      <span className="case-heat-val">{detailTopic.heatIndex}</span>
                      <span className="case-heat-label">热度</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="insp-buff-bar">
                <Zap size={14} aria-hidden style={{ flexShrink: 0 }} />
                <span>{detailTopic.buff}</span>
              </div>

              <div className="case-detail-section">
                <div className="case-drawer-title">爆款切入角度</div>
                <div className="case-drawer-body">{detailTopic.angle}</div>
              </div>

              <div className="case-detail-section">
                <div className="case-drawer-title">为什么火（平台归因）</div>
                <div className="case-drawer-body">{detailTopic.whyHot}</div>
              </div>

              <div className="case-detail-section">
                <div className="case-drawer-title">推荐黄金标题候选（点击直接采用生成）</div>
                <div className="insp-titles-list">
                  {detailTopic.titleCandidates.map((title, i) => (
                    <button
                      key={i}
                      type="button"
                      className="insp-title-option"
                      onClick={() => pickTitle(detailTopic, title)}
                    >
                      <span className="insp-title-idx">{i + 1}</span>
                      <span className="insp-title-text">{title}</span>
                      <ArrowRight size={14} className="insp-title-arrow" aria-hidden />
                    </button>
                  ))}
                </div>
              </div>

              {detailTopic.sampleNotes && detailTopic.sampleNotes.length > 0 && (
                <div className="case-detail-section">
                  <div className="case-drawer-title">官方高赞示例笔记</div>
                  <div className="insp-titles-list">
                    {detailTopic.sampleNotes.map((note, idx) => (
                      <div key={note.noteId || idx} className="insp-title-option" style={{ cursor: "default" }}>
                        <span className="insp-title-idx">{idx + 1}</span>
                        <span className="insp-title-text">{note.title}</span>
                        <span className="muted" style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
                          <Heart size={12} aria-hidden />
                          {formatLikes(note.likes)}
                        </span>
                        {note.sourceUrl && (
                          <a
                            href={note.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-xs btn-ghost"
                            onClick={(e) => e.stopPropagation()}
                          >
                            原文 <ExternalLink size={11} aria-hidden />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
                {detailTopic.recommendedTags.map((t, idx) => (
                  <span key={idx} className="badge">{t}</span>
                ))}
              </div>

              <div className="case-detail-modal-footer">
                <div className="row" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setDetailTopicId(null)}
                  >
                    关闭
                  </button>
                  {detailTopic.sourceUrl && (
                    <a
                      href={detailTopic.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm btn-secondary"
                    >
                      打开官方话题/活动 <ExternalLink size={13} aria-hidden />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-primary case-cta-btn"
                  onClick={() => pickTitle(detailTopic, detailTopic.titleCandidates[0])}
                >
                  <Sparkles size={14} aria-hidden />
                  以此灵感一键创作
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
