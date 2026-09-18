import { useState } from "react";
import { ArrowLeft, Bot, Check, Clock, Copy, FileDown, Image as ImageIcon, Pencil, Send } from "lucide-react";
import { useStore } from "../store/store";
import { PUBLISH_MODE_LABELS, mergePublishChecklist } from "../domain/types";
import type { PublishMode } from "../domain/types";
import { apiAutoPublish } from "../api/client";
import { formatTime } from "./ui";
import { CalendarCard, QualityGateCard } from "./PublishExtras";

export function PublishPage({
  notify,
  onNavigateReview,
  onOpenInLibrary,
}: {
  notify: (msg: string) => void;
  /** 跳到复盘页并预选该笔记 */
  onNavigateReview: (noteId: string) => void;
  /** 跳到内容库并打开该笔记的编辑弹窗（用于补图/下载高清图） */
  onOpenInLibrary: (noteId: string, tab: "cover" | "layout") => void;
}) {
  const { state, dispatch } = useStore();
  const { notes, packages } = state;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [link, setLink] = useState("");


  const publishable = notes
    .filter((n) => packages[n.id] && packages[n.id].status === "pending")
    .sort((a, b) => {
      const sa = packages[a.id].scheduledAt ?? "";
      const sb = packages[b.id].scheduledAt ?? "";
      if (sa && sb) return sa.localeCompare(sb);
      if (sa) return -1;
      if (sb) return 1;
      return 0;
    });
  const published = notes.filter(
    (n) => packages[n.id] && packages[n.id].status === "published",
  );

  const activeNote = notes.find((n) => n.id === selectedId) ?? null;
  const activePkg = activeNote ? packages[activeNote.id] : null;
  /** 旧发布包没有形态字段，按文字发布处理 */
  const activeMode: PublishMode = activePkg?.mode ?? "text";
  const [autoState, setAutoState] = useState<{ phase: "idle" | "running" | "done" | "error"; message: string }>({
    phase: "idle",
    message: "",
  });

  function copyText(text: string, label: string) {
    void navigator.clipboard.writeText(text).then(() => {
      notify(`${label}已复制`);
    });
  }

  /** 自动发布：服务端浏览器驱动创作者中心（publish=直接发布，draft=填入草稿箱） */
  async function runAutoPublish(noteId: string, mode: "publish" | "draft") {
    const note = notes.find((n) => n.id === noteId);
    if (!note) return;
    if (mode === "publish" && !note.coverThumb && !(note.layoutThumbs?.length ?? 0)) {
      notify("自动发布需要图片，请先在编辑里制作封面 / 排版");
      return;
    }
    setAutoState({ phase: "running", message: "" });
    try {
      const result = await apiAutoPublish(state.auth?.token ?? "", {
        noteId,
        mode,
        title: note.selectedTitle,
        body: note.bodyText,
        tags: note.tags,
      });
      if (mode === "publish" && result.noteUrl) setLink(result.noteUrl);
      setAutoState({ phase: "done", message: result.message });
      notify(mode === "publish" ? "自动发布完成" : "已填入草稿箱");
    } catch (e) {
      setAutoState({
        phase: "error",
        message: e instanceof Error ? e.message : "自动发布失败，请稍后重试",
      });
    }
  }

  /** 切换发布形态：更新形态标记（清单字段仅作旧数据兼容，界面已不展示） */
  function switchMode(noteId: string, mode: PublishMode) {
    const pkg = packages[noteId];
    if (!pkg || pkg.mode === mode) return;
    dispatch({
      type: "setPackage",
      pkg: { ...pkg, mode, checklist: mergePublishChecklist(mode, pkg.checklist) },
    });
    notify(`已切换为${PUBLISH_MODE_LABELS[mode]}`);
  }

  function markPublished(noteId: string) {
    const pkg = packages[noteId];
    if (!pkg) return;
    dispatch({
      type: "setPackage",
      pkg: {
        ...pkg,
        status: "published",
        publishedAt: Date.now(),
        publishLink: link.trim(),
      },
    });
    dispatch({ type: "setNoteStatus", id: noteId, status: "published" });
    setSelectedId(null);
    setLink("");
    notify("已标记为已发布");
  }

  return (
    <div>
      {/* 打开发布包详情时隐藏日历，聚焦发布操作 */}
      {!activeNote && <CalendarCard />}
      <div className="page-head">
        <div>
          <h1 className="page-title">发布中心</h1>
          <p className="page-desc">
            半自动发布：整理发布包、复制素材，由你在小红书内完成最终发布。
          </p>
        </div>
      </div>

      {publishable.length === 0 && published.length === 0 ? (
        <div className="card">
          <div className="empty">
            <div className="empty-icon">
              <Send size={24} aria-hidden />
            </div>
            <div className="strong">还没有发布包</div>
            <div className="mt8 muted">在内容库中为笔记「生成发布包」后，在这里复制发布。</div>
          </div>
        </div>
      ) : (
        <div className={activeNote && activePkg ? "" : "grid grid-2"}>
          <div style={{ display: activeNote && activePkg ? "none" : undefined }}>
            <h2 className="card-title">待发布（{publishable.length}）</h2>
            <div className="list">
              {[...publishable]
                .sort((a, b) => (packages[a.id].scheduledAt ?? "9999").localeCompare(packages[b.id].scheduledAt ?? "9999"))
                .map((n) => {
                const scheduled = packages[n.id].scheduledAt;
                const dueSoon = scheduled && new Date(scheduled).getTime() - Date.now() < 24 * 3600 * 1000;
                return (
                  <div
                    className={`publish-queue-item ${selectedId === n.id ? "active" : ""}`}
                    key={n.id}
                  >
                    <div className="row" style={{ gap: 12, alignItems: "flex-start", width: "100%" }}>
                      {n.coverThumb ? (
                        <img
                          src={n.coverThumb}
                          alt="封面"
                          style={{
                            width: 48,
                            height: 64,
                            objectFit: "cover",
                            borderRadius: "var(--radius-sm)",
                            flexShrink: 0,
                            border: "1px solid var(--border)",
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 48,
                            height: 64,
                            borderRadius: "var(--radius-sm)",
                            background: "var(--surface-2)",
                            border: "1px solid var(--border)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                            color: "var(--text-3)",
                          }}
                        >
                          <ImageIcon size={20} />
                        </div>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="list-item-title" style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
                          {n.selectedTitle}
                        </div>
                        <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
                          <span className="badge">{n.track}</span>
                          <span className="badge">{n.goal}</span>
                          <span className={`badge ${(packages[n.id].mode ?? "text") === "images" ? "badge-red" : "badge-indigo"}`}>
                            {PUBLISH_MODE_LABELS[packages[n.id].mode ?? "text"]}
                          </span>
                          {scheduled && (
                            <span className={`badge ${dueSoon ? "badge-red" : "badge-amber"}`}>
                              <Clock size={11} aria-hidden style={{ verticalAlign: -1, marginRight: 3 }} />
                              {dueSoon ? "即将发布 " : "排期 "}
                              {scheduled.slice(5, 16).replace("T", " ")}
                            </span>
                          )}
                        </div>
                        <div className="row wrap" style={{ gap: 6 }}>
                          <button className="btn btn-sm btn-primary" onClick={() => setSelectedId(n.id)}>
                            打开发布包
                          </button>
                          <button
                            className="btn btn-sm"
                            onClick={() => copyText(n.selectedTitle, "标题")}
                          >
                            复制标题
                          </button>
                          {scheduled && (
                            <button
                              className="btn btn-sm"
                              onClick={() => {
                                const pkg = packages[n.id];
                                dispatch({ type: "setPackage", pkg: { ...pkg, scheduledAt: null } });
                                notify("已取消排期，可在日历重新排");
                              }}
                            >
                              取消排期
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {published.length > 0 && (
              <>
                <h2 className="card-title mt16">已发布（{published.length}）</h2>
                <div className="list">
                  {published.map((n) => (
                    <div className="list-item" key={n.id} style={{ padding: "12px 14px" }}>
                      <div className="list-item-main">
                        <div className="list-item-title" style={{ fontSize: 14 }}>{n.selectedTitle}</div>
                        <div className="list-item-meta">
                          {packages[n.id].publishedAt
                            ? `发布于 ${formatTime(packages[n.id].publishedAt as number)}`
                            : ""}
                        </div>
                      </div>
                      <button
                        className="btn btn-sm"
                        onClick={() => onNavigateReview(n.id)}
                      >
                        复盘
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div>
            {activeNote && activePkg ? (
              <div style={{ maxWidth: 1100, margin: "0 auto" }}>
                {/* 头部：标题 + 返回 + 发布形态 */}
                <div className="card card-pad" style={{ marginBottom: 16 }}>
                  <div className="row-between wrap" style={{ gap: 12 }}>
                    <div>
                      <button
                        className="btn btn-sm mb8"
                        onClick={() => {
                          setSelectedId(null);
                          setLink("");
                        }}
                      >
                        <ArrowLeft size={14} aria-hidden />
                        返回列表
                      </button>
                      <h2 className="card-title mb0" style={{ fontSize: 18 }}>{activeNote.selectedTitle}</h2>
                    </div>
                    <div className="pill-group" role="group" aria-label="发布形态">
                      <button
                        type="button"
                        className={`pill ${activeMode === "images" ? "active" : ""}`}
                        onClick={() => switchMode(activeNote.id, "images")}
                      >
                        图文发布（排版图为主）
                      </button>
                      <button
                        type="button"
                        className={`pill ${activeMode === "text" ? "active" : ""}`}
                        onClick={() => switchMode(activeNote.id, "text")}
                      >
                        文字发布（正文为主）
                      </button>
                    </div>
                  </div>
                </div>

                <div className="publish-grid">
                  {/* 左栏：发布内容素材 */}
                  <div className="card card-pad">
                    <QualityGateCard note={activeNote} />

                    <h2 className="card-title mt16">发布内容素材</h2>

                    {activeMode === "images" && (
                      <div className="field">
                        <span className="hint">图片素材（上传到小红书的内容）</span>
                        {activeNote.coverThumb || (activeNote.layoutThumbs?.length ?? 0) > 0 ? (
                          <>
                            <div className="row wrap mt8" style={{ gap: 8 }}>
                              {activeNote.coverThumb && (
                                <div style={{ textAlign: "center" }}>
                                  <img
                                    src={activeNote.coverThumb}
                                    alt="封面"
                                    style={{
                                      width: 84,
                                      height: 112,
                                      objectFit: "cover",
                                      borderRadius: "var(--radius-sm)",
                                      border: "1px solid var(--border)",
                                      boxShadow: "var(--shadow-xs)",
                                    }}
                                  />
                                  <div className="muted mt4" style={{ fontSize: 11 }}>封面</div>
                                </div>
                              )}
                              {(activeNote.layoutThumbs ?? []).map((t, i) => (
                                <div key={i} style={{ textAlign: "center" }}>
                                  <img
                                    src={t}
                                    alt={`第 ${i + 1} 页`}
                                    style={{
                                      width: 84,
                                      height: 112,
                                      objectFit: "cover",
                                      borderRadius: "var(--radius-sm)",
                                      border: "1px solid var(--border)",
                                      boxShadow: "var(--shadow-xs)",
                                    }}
                                  />
                                  <div className="muted mt4" style={{ fontSize: 11 }}>P{i + 1}</div>
                                </div>
                              ))}
                            </div>
                            <p className="hint mt8">
                              以上为存档缩略图。高清原图（1080×1440）请在编辑弹窗的「封面 / 排版」页签重新渲染后下载。
                            </p>
                          </>
                        ) : (
                          <p className="hint mt8" style={{ color: "var(--warning)" }}>
                            ⚠ 这篇笔记还没有封面 / 排版图，图文发布前需先制作。
                          </p>
                        )}
                        <button
                          className="btn btn-sm mt8"
                          onClick={() => onOpenInLibrary(activeNote.id, activeNote.coverThumb ? "layout" : "cover")}
                        >
                          <Pencil size={14} aria-hidden />
                          去编辑{activeNote.coverThumb || (activeNote.layoutThumbs?.length ?? 0) > 0 ? "重做 / 下载图片" : "制作图片"}
                        </button>
                      </div>
                    )}

                    <div className="field">
                      <span className="hint">标题</span>
                      <div className="row-between" style={{ gap: 8 }}>
                        <div className="strong" style={{ fontSize: 15 }}>{activeNote.selectedTitle}</div>
                        <button
                          className="btn btn-sm"
                          style={{ flexShrink: 0 }}
                          onClick={() => copyText(activeNote.selectedTitle, "标题")}
                        >
                          <Copy size={14} aria-hidden />
                          复制
                        </button>
                      </div>
                    </div>

                    <div className="field">
                      <span className="hint">
                        {activeMode === "images" ? "笔记描述（建议精简粘贴，完整内容已在图片里）" : "正文"}
                      </span>
                      <div className="copy-block" style={{ whiteSpace: "pre-wrap" }}>{activeNote.bodyText}</div>
                      <button
                        className="btn btn-sm mt8"
                        onClick={() => copyText(activeNote.bodyText, activeMode === "images" ? "描述" : "正文")}
                      >
                        <Copy size={14} aria-hidden />
                        复制{activeMode === "images" ? "描述文字" : "正文"}
                      </button>
                    </div>

                    <div className="field">
                      <span className="hint">话题标签</span>
                      <div className="row-between" style={{ gap: 8 }}>
                        <div className="strong" style={{ color: "var(--accent)" }}>
                          {activeNote.tags.map((t) => `#${t}`).join(" ")}
                        </div>
                        <button
                          className="btn btn-sm"
                          style={{ flexShrink: 0 }}
                          onClick={() =>
                            copyText(activeNote.tags.map((t) => `#${t}`).join(" "), "标签")
                          }
                        >
                          <Copy size={14} aria-hidden />
                          复制
                        </button>
                      </div>
                    </div>

                    <div className="field">
                      <span className="hint">封面文案</span>
                      <div className="strong">{activeNote.coverText || "未设置"}</div>
                    </div>

                    <div className="field">
                      <span className="hint">评论引导</span>
                      <div className="strong">{activeNote.commentGuide || "未设置"}</div>
                    </div>
                  </div>

                  {/* 右栏：发布安排与操作 */}
                  <div>
                    <div className="card card-pad">
                      <h2 className="card-title">快速发布操作</h2>
                      <div style={{ marginBottom: 14 }}>
                        <button
                          type="button"
                          className="publish-hero-action"
                          style={{ width: "100%" }}
                          onClick={() =>
                            copyText(
                              `${activeNote.selectedTitle}\n\n${activeNote.bodyText}\n\n${activeNote.tags.map((t) => `#${t}`).join(" ")}`,
                              "完整发布包",
                            )
                          }
                        >
                          <Copy size={16} aria-hidden />
                          复制完整发布包
                        </button>
                      </div>

                      <h2 className="card-title mt16">发布安排</h2>

                      <div className="field">
                        <span className="hint">排期时间（显示在内容日历；建议晚间 19-22 点流量高峰）</span>
                        <div className="row" style={{ gap: 6 }}>
                          <input
                            className="input"
                            type="datetime-local"
                            value={activePkg.scheduledAt ?? ""}
                            onChange={(e) =>
                              dispatch({
                                type: "setPackage",
                                pkg: {
                                  ...activePkg,
                                  scheduledAt: e.target.value || null,
                                },
                              })
                            }
                            aria-label="排期时间"
                          />
                          {activePkg.scheduledAt && (
                            <button
                              className="btn btn-sm"
                              onClick={() =>
                                dispatch({
                                  type: "setPackage",
                                  pkg: { ...activePkg, scheduledAt: null },
                                })
                              }
                            >
                              清除
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="field">
                        <label htmlFor="publish-link">发布链接（发布后回填）</label>
                        <input
                          id="publish-link"
                          className="input"
                          value={link}
                          onChange={(e) => setLink(e.target.value)}
                          placeholder="https://www.xiaohongshu.com/..."
                        />
                      </div>

                      <div className="row wrap mt12" style={{ gap: 8 }}>
                        <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => markPublished(activeNote.id)}>
                          <Check size={16} aria-hidden />
                          标记已发布
                        </button>
                      </div>
                    </div>

                    <div className="card card-pad mt16" style={{ border: "1px dashed var(--accent)" }}>
                      <div className="row" style={{ gap: 8, marginBottom: 8, alignItems: "center" }}>
                        <Bot size={16} style={{ color: "var(--accent)" }} />
                        <span className="strong" style={{ fontSize: 13, color: "var(--accent)" }}>自动发布（实验性）</span>
                      </div>
                      <p className="hint" style={{ marginBottom: 12 }}>
                        连接小红书号后（账号设置 → 数据自动同步），由服务端浏览器代你在创作者中心完成操作。存在平台风控风险，建议优先「存入草稿箱」人工确认。
                      </p>
                      <div className="row wrap" style={{ gap: 8 }}>
                        <button
                          className="btn btn-primary"
                          disabled={autoState.phase === "running"}
                          onClick={() => void runAutoPublish(activeNote.id, "draft")}
                        >
                          <FileDown size={15} aria-hidden />
                          填入草稿箱（人工确认发布）
                        </button>
                        <button
                          className="btn"
                          disabled={autoState.phase === "running"}
                          onClick={() => void runAutoPublish(activeNote.id, "publish")}
                        >
                          <Send size={15} aria-hidden />
                          直接发布并回填链接
                        </button>
                      </div>
                      {autoState.phase === "running" && (
                        <p className="muted mt8" style={{ fontSize: 13 }}>
                          正在通过创作者中心操作，最长可能需要 1-2 分钟，请勿关闭页面…
                        </p>
                      )}
                      {autoState.phase === "done" && (
                        <p className="mt8" style={{ fontSize: 13, color: "var(--success)" }}>
                          ✓ {autoState.message}
                        </p>
                      )}
                      {autoState.phase === "error" && (
                        <p className="mt8 strong" style={{ fontSize: 13, color: "var(--danger)" }} role="alert">
                          {autoState.message}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
