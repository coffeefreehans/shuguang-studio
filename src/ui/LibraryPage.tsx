/**
 * 内容库：内容资产管理。
 * 逻辑主线：列表（资产总览）→ 编辑（改文字 + 做封面 + 做排版，一站式）→ 生成发布包（在此决定图文/文字发布形态）→ 发布包（发布中心）。
 * 缩略图为降质存档；高清原图以渲染时下载的文件为准。
 */
import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  ChevronRight,
  Download,
  FileText,
  ImageIcon,
  Images,
  PackageCheck,
  Search,
  Send,
  Share2,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { getActiveProfile, useStore } from "../store/store";
import {
  apiListTeams,
  apiShareNoteToTeam,
  type TeamRow,
} from "../api/client";
import { hasCapability } from "../domain/entitlements";
import { runQualityGate } from "../domain/xhs/qualityGate";
import { STATUS_LABELS, buildPublishChecklist } from "../domain/types";
import type { ContentStatus, Note, PublishMode } from "../domain/types";
import type { Page } from "./ui";
import { formatTime } from "./ui";
import { CoverPanel } from "./studio/CoverPanel";
import { LayoutPanel } from "./studio/LayoutPanel";
import { NoteSeoOptimizer } from "./studio/shared";
import { QualityGateCard } from "./PublishExtras";

const FILTERS: Array<{ value: "all" | ContentStatus; label: string }> = [
  { value: "all", label: "全部" },
  { value: "draft", label: "草稿" },
  { value: "ready", label: "待发布" },
  { value: "published", label: "已发布" },
  { value: "archived", label: "已归档" },
];

/** 编辑弹窗页签：正文编辑 / 搜索埋词 / 封面制作 / 图文排版 */
type EditTab = "content" | "keywords" | "cover" | "layout";

export function LibraryPage({
  onNavigate,
  onUpgrade,
  notify,
  focusNote,
  onConsumeFocus,
}: {
  onNavigate: (p: Page) => void;
  onUpgrade: () => void;
  notify: (msg: string) => void;
  /** 从发布中心跳转：自动打开该笔记的编辑弹窗（可指定页签） */
  focusNote?: { id: string; tab: EditTab; nonce: number } | null;
  /** focus 消费后回调清空，避免切页返回时弹窗再次自动打开 */
  onConsumeFocus?: () => void;
}) {
  const { state, dispatch } = useStore();
  const profile = getActiveProfile(state);
  const { notes, packages } = state;

  const [filter, setFilter] = useState<"all" | ContentStatus>("all");
  const [labelFilter, setLabelFilter] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"updated" | "created">("updated");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    title: string;
    body: string;
    labels: string;
    tags: string[];
    commentGuide: string;
  }>({ title: "", body: "", labels: "", tags: [], commentGuide: "" });
  const [editTab, setEditTab] = useState<EditTab>("content");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [pkgNote, setPkgNote] = useState<Note | null>(null);
  const [shareNote, setShareNote] = useState<Note | null>(null);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [shareTeamId, setShareTeamId] = useState(0);

  const canShare = Boolean(state.auth) && hasCapability(state.plan, "team.workspace");

  const allLabels = useMemo(
    () => [...new Set(notes.flatMap((n) => n.labels ?? []))].sort(),
    [notes],
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (filter !== "all" && n.status !== filter) return false;
        if (labelFilter && !(n.labels ?? []).includes(labelFilter)) return false;
        if (term) {
          const hay = `${n.selectedTitle} ${n.topicTitle} ${n.tags.join(" ")} ${(n.labels ?? []).join(" ")} ${n.track}`.toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        sort === "updated" ? b.updatedAt - a.updatedAt : b.createdAt - a.createdAt,
      );
  }, [notes, filter, labelFilter, q, sort]);

  const editing = notes.find((n) => n.id === editingId) ?? null;

  function openEdit(n: Note, tab: EditTab = "content") {
    setDraft({
      title: n.selectedTitle,
      body: n.bodyText,
      labels: (n.labels ?? []).join(", "),
      tags: n.tags,
      commentGuide: n.commentGuide,
    });
    setEditTab(tab);
    setEditingId(n.id);
  }

  // 发布中心跳转：自动打开指定笔记的编辑弹窗（nonce 变化可重复触发）；
  // 消费后立即清空上游状态，防止切页返回时组件重挂载导致弹窗再次打开
  useEffect(() => {
    if (!focusNote) return;
    const n = notes.find((x) => x.id === focusNote.id);
    if (n) openEdit(n, focusNote.tab);
    onConsumeFocus?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNote]);

  function saveEdit(): Note | null {
    if (!editing) return null;
    if (!draft.title.trim()) {
      notify("标题不能为空");
      return null;
    }
    const note: Note = {
      ...editing,
      selectedTitle: draft.title.trim(),
      bodyText: draft.body,
      labels: draft.labels.split(/[,，]/).map((x) => x.trim()).filter(Boolean),
      tags: draft.tags.map((t) => t.replace(/^#/, "").trim()).filter(Boolean),
      commentGuide: draft.commentGuide,
      updatedAt: Date.now(),
    };
    dispatch({ type: "updateNote", note });
    return note;
  }

  function saveAndClose(msg: string) {
    const saved = saveEdit();
    if (!saved) return null;
    setEditingId(null);
    notify(msg);
    return saved;
  }

  /** 离开「正文」或「搜索埋词」页时先静默保存，切换页签不丢修改。 */
  function switchEditTab(tab: EditTab) {
    if (tab === editTab) return;
    if (editTab === "content" || editTab === "keywords") {
      if (!saveEdit()) return;
      if (tab === "cover") notify("内容已保存，开始做封面");
      else if (tab === "layout") notify("内容已保存，开始做排版");
    }
    setEditTab(tab);
  }

  function makePackage(note: Note, mode: PublishMode) {
    dispatch({
      type: "setPackage",
      pkg: {
        noteId: note.id,
        status: "pending",
        mode,
        scheduledAt: null,
        publishedAt: null,
        publishLink: "",
        checklist: buildPublishChecklist(mode),
      },
    });
    dispatch({ type: "setNoteStatus", id: note.id, status: "ready" });
  }

  function createPackage(mode: PublishMode) {
    if (!pkgNote) return;
    makePackage(pkgNote, mode);
    notify(mode === "images" ? "发布包已生成（图文发布），内容转为待发布" : "发布包已生成（文字发布），内容转为待发布");
    setPkgNote(null);
    onNavigate("publish");
  }

  function exportCsv() {
    const header = ["标题", "状态", "话题", "自定义标签", "赛道", "创建时间", "正文摘要"];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = filtered.map((n) =>
      [
        n.selectedTitle || n.topicTitle,
        n.status,
        n.tags.join(" "),
        (n.labels ?? []).join(" "),
        n.track,
        new Date(n.createdAt).toLocaleString("zh-CN"),
        n.bodyText.replace(/\n/g, " ").slice(0, 200),
      ]
        .map(esc)
        .join(","),
    );
    const csv = "\uFEFF" + [header.map(esc).join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `shuguang-content-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    notify(`已导出 ${filtered.length} 篇内容`);
  }

  function openShare(n: Note) {
    setShareNote(n);
    if (state.auth) {
      apiListTeams(state.auth.token)
        .then((r) => {
          setTeams(r.teams);
          setShareTeamId(r.teams[0]?.id ?? 0);
        })
        .catch(() => notify("团队列表加载失败"));
    }
  }

  function shareToTeam() {
    if (!shareNote || !shareTeamId || !state.auth) return;
    apiShareNoteToTeam(state.auth.token, shareTeamId, {
      title: shareNote.selectedTitle,
      body: shareNote.bodyText,
      tags: shareNote.tags,
      track: shareNote.track,
      goal: shareNote.goal,
      coverText: shareNote.coverText,
    })
      .then(() => {
        notify("已分享到团队");
        setShareNote(null);
      })
      .catch((e) => notify(e instanceof Error ? e.message : "分享失败"));
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">内容库</h1>
          <p className="page-desc">管理你的全部内容资产：草稿、待发布、已发布。</p>
        </div>
        <button className="btn btn-primary" onClick={() => onNavigate("generate")}>
          新建内容
        </button>
      </div>

      <div className="card card-pad">
        <div className="row wrap" style={{ gap: 10 }}>
          <div className="row" style={{ flex: 1, minWidth: 220 }}>
            <Search size={16} style={{ color: "var(--text-3)" }} aria-hidden />
            <input
              className="input"
              style={{ maxWidth: 260 }}
              placeholder="搜索标题、标签、赛道"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="搜索内容"
            />
          </div>
          <div className="pill-group">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                className={`pill ${filter === f.value ? "active" : ""}`}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <select
            className="select"
            style={{ maxWidth: 130 }}
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            aria-label="排序"
          >
            <option value="updated">最近编辑</option>
            <option value="created">创建时间</option>
          </select>
          <button className="btn btn-sm" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download size={14} aria-hidden />
            导出 CSV
          </button>
        </div>

        {allLabels.length > 0 && (
          <div className="row wrap mt8" style={{ gap: 6 }}>
            <button
              className={`badge ${labelFilter === "" ? "badge-red" : ""}`}
              style={{ cursor: "pointer", border: "none" }}
              onClick={() => setLabelFilter("")}
            >
              全部标签
            </button>
            {allLabels.map((label) => (
              <button
                key={label}
                className={`badge ${labelFilter === label ? "badge-red" : ""}`}
                style={{ cursor: "pointer", border: "none" }}
                onClick={() => setLabelFilter(labelFilter === label ? "" : label)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt16">
        {filtered.length === 0 ? (
          <div className="card">
            <div className="empty">
              <FileText size={24} className="empty-icon" aria-hidden />
              <div className="strong">{notes.length === 0 ? "还没有内容" : "没有匹配的内容"}</div>
              <div className="mt8 muted">
                {notes.length === 0 ? "从工作台生成第一篇笔记" : "换个筛选条件试试"}
              </div>
              {notes.length === 0 && (
                <button className="btn btn-primary mt12" onClick={() => onNavigate("generate")}>
                  去生成
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="compact-list">
            {filtered.map((n) => {
              const pkg = packages[n.id];
              const gate = runQualityGate(n);
              const gateInfo =
                gate.level === "fail"
                  ? { dot: "dot-fail", text: "门禁不通过" }
                  : gate.level === "warn"
                    ? { dot: "dot-warn", text: "门禁有建议" }
                    : { dot: "dot-ok", text: "门禁通过" };
              const titleText = n.selectedTitle || n.topicTitle || "未命名笔记";
              const labels = n.labels ?? [];
              return (
                <div
                  className="compact-row"
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openEdit(n)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openEdit(n);
                    }
                  }}
                >
                  <div className="compact-row-thumb">
                    {n.coverThumb ? (
                      <img src={n.coverThumb} alt="" className="compact-row-thumb-img" />
                    ) : (
                      <ImageIcon size={16} aria-hidden />
                    )}
                  </div>

                  <div className="compact-row-main">
                    <div className="compact-row-title-line">
                      <span className="compact-row-title">{titleText}</span>
                      <span
                        className={`badge ${
                          n.status === "published"
                            ? "badge-green"
                            : n.status === "ready"
                              ? "badge-red"
                              : ""
                        }`}
                      >
                        {STATUS_LABELS[n.status]}
                      </span>
                      {pkg?.scheduledAt && (
                        <span className="badge badge-red">
                          排期 {pkg.scheduledAt.slice(5, 16).replace("T", " ")}
                        </span>
                      )}
                    </div>
                    <div className="compact-row-sub">
                      <span>{n.track || "未设赛道"}</span>
                      <span className="compact-dot" aria-hidden>·</span>
                      <span className="compact-gate-inline" title={gate.summary}>
                        <span className={`compact-gate-dot ${gateInfo.dot}`} aria-hidden />
                        {gateInfo.text}
                      </span>
                      {labels.length > 0 && (
                        <>
                          <span className="compact-dot" aria-hidden>·</span>
                          <span className="compact-row-tags">
                            {labels.slice(0, 2).join(" / ")}
                            {labels.length > 2 ? ` +${labels.length - 2}` : ""}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="compact-row-right">
                    <span className="compact-row-time" title={`编辑于 ${formatTime(n.updatedAt)}`}>
                      {formatTime(n.updatedAt).slice(5)}
                    </span>
                    {n.status !== "published" ? (
                      pkg ? (
                        <button
                          type="button"
                          className="btn btn-sm compact-row-quick-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate("publish");
                          }}
                        >
                          <PackageCheck size={13} aria-hidden />
                          发布包
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm compact-row-quick-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPkgNote(n);
                          }}
                        >
                          <Send size={13} aria-hidden />
                          打包
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm compact-row-quick-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate("review");
                        }}
                      >
                        <BarChart3 size={13} aria-hidden />
                        复盘
                      </button>
                    )}
                    <ChevronRight size={16} className="compact-row-chevron" aria-hidden />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {editing && (() => {
        const editingPkg = packages[editing.id];
        const editingGate = runQualityGate(editing);
        const editingGateCls =
          editingGate.level === "fail"
            ? "badge-red"
            : editingGate.level === "warn"
              ? "badge-amber"
              : "badge-green";
        const editingGateText =
          editingGate.level === "fail"
            ? "门禁不通过"
            : editingGate.level === "warn"
              ? "门禁有建议"
              : "门禁通过";
        return (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="笔记详情与编辑"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingId(null);
          }}
        >
          <div className="modal-shell" style={{ maxWidth: 880 }}>
            <button className="modal-close" onClick={() => setEditingId(null)} aria-label="关闭">
              <X size={18} aria-hidden />
            </button>
            <div className="modal">
              <div className="modal-head" style={{ paddingRight: 40, marginBottom: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <h2 className="modal-title" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {editing.selectedTitle || editing.topicTitle || "编辑内容"}
                  </h2>
                  <div className="row wrap mt4" style={{ gap: 6 }}>
                    <span className={`badge ${editing.status === "published" ? "badge-green" : editing.status === "ready" ? "badge-red" : ""}`}>
                      {STATUS_LABELS[editing.status]}
                    </span>
                    <span className="badge">{editing.track || "未设赛道"}</span>
                    <span className={`badge ${editingGateCls}`} title={editingGate.summary}>
                      {editingGateText}
                    </span>
                    <span className="muted" style={{ fontSize: 12 }}>
                      编辑于 {formatTime(editing.updatedAt)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="library-modal-toolbar">
                {editing.status !== "published" &&
                  (editingPkg ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setEditingId(null);
                        onNavigate("publish");
                      }}
                    >
                      <PackageCheck size={14} aria-hidden />
                      打开发布包
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setPkgNote(editing)}
                    >
                      <Send size={14} aria-hidden />
                      生成发布包
                    </button>
                  ))}
                {editing.status === "published" && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setEditingId(null);
                      onNavigate("review");
                    }}
                  >
                    <BarChart3 size={14} aria-hidden />
                    去复盘
                  </button>
                )}
                {canShare && (
                  <button type="button" className="btn btn-sm" onClick={() => openShare(editing)}>
                    <Share2 size={14} aria-hidden />
                    分享到团队
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-ghost btn-danger"
                  style={{ marginLeft: "auto" }}
                  onClick={() => setConfirmDelete(editing.id)}
                >
                  <Trash2 size={14} aria-hidden />
                  删除笔记
                </button>
              </div>

            <div className="row wrap" style={{ gap: 10, marginBottom: 12 }}>
              {editing.coverThumb && (
                <div style={{ textAlign: "center" }}>
                  <img src={editing.coverThumb} alt="封面" style={{ width: 54, height: 72, objectFit: "cover", borderRadius: 6 }} />
                  <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>封面</div>
                </div>
              )}
              {(editing.layoutThumbs ?? []).map((t, i) => (
                <div key={i} style={{ textAlign: "center" }}>
                  <img src={t} alt={`第 ${i + 1} 页`} style={{ width: 54, height: 72, objectFit: "cover", borderRadius: 6 }} />
                  <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>P{i + 1}</div>
                </div>
              ))}
              {!editing.coverThumb && (editing.layoutThumbs?.length ?? 0) === 0 && (
                <span className="muted" style={{ fontSize: 13, alignSelf: "center" }}>
                  还没有封面和排版图，切到「封面 / 排版」页签即可制作。
                </span>
              )}
            </div>

            <div className="pill-group" style={{ marginBottom: 14 }} role="tablist" aria-label="编辑区">
              <button
                role="tab"
                aria-selected={editTab === "content"}
                className={`pill ${editTab === "content" ? "active" : ""}`}
                onClick={() => switchEditTab("content")}
              >
                正文
              </button>
              <button
                role="tab"
                aria-selected={editTab === "keywords"}
                className={`pill ${editTab === "keywords" ? "active" : ""}`}
                onClick={() => switchEditTab("keywords")}
              >
                搜索埋词
              </button>
              <button
                role="tab"
                aria-selected={editTab === "cover"}
                className={`pill ${editTab === "cover" ? "active" : ""}`}
                onClick={() => switchEditTab("cover")}
              >
                封面{editing.coverThumb ? "（已有）" : ""}
              </button>
              <button
                role="tab"
                aria-selected={editTab === "layout"}
                className={`pill ${editTab === "layout" ? "active" : ""}`}
                onClick={() => switchEditTab("layout")}
              >
                排版{editing.layoutThumbs?.length ? `（${editing.layoutThumbs.length}页）` : ""}
              </button>
            </div>

            {editTab === "content" && (
              <>
                <div className="field">
                  <label htmlFor="edit-title">标题</label>
                  <input
                    id="edit-title"
                    className="input"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-body">正文</label>
                  <textarea
                    id="edit-body"
                    className="textarea"
                    rows={10}
                    value={draft.body}
                    onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="edit-labels">自定义标签（逗号分隔）</label>
                  <input
                    id="edit-labels"
                    className="input"
                    value={draft.labels}
                    onChange={(e) => setDraft({ ...draft, labels: e.target.value })}
                  />
                </div>
                <QualityGateCard
                  note={{
                    ...editing,
                    selectedTitle: draft.title,
                    bodyText: draft.body,
                  }}
                />
                <div className="row wrap mt16">
                  <button className="btn btn-primary" onClick={() => saveAndClose("已保存")}>
                    保存
                  </button>
                  <button className="btn" onClick={() => setEditingId(null)}>
                    取消
                  </button>
                </div>
              </>
            )}


            {editTab === "keywords" && (
              <NoteSeoOptimizer
                key={editing.id}
                value={{
                  title: draft.title,
                  body: draft.body,
                  tags: draft.tags,
                  commentGuide: draft.commentGuide,
                }}
                goal={editing.goal}
                track={editing.track || profile.contentTrack}
                audience={profile.targetAudience}
                product={profile.productName}
                onChange={(next) =>
                  setDraft({
                    ...draft,
                    title: next.title,
                    body: next.body,
                    tags: next.tags,
                    commentGuide: next.commentGuide,
                  })
                }
                onSave={() => saveAndClose("搜索优化已保存")}
                saveLabel="保存优化并关闭"
                notify={notify}
                official={true}
                model=""
                onUpgrade={onUpgrade}
              />
            )}

            {editTab === "cover" && (
                  <CoverPanel
                    key={editing.id}
                    env={{
                      onOpenTool: () => {},
                      onUpgrade,
                      notify,
                      preset: {
                        noteId: editing.id,
                        title: editing.selectedTitle,
                        goal: editing.goal,
                        bodyText: editing.bodyText,
                        coverText: editing.coverText,
                      },
                    }}
                    official={true}
                    model=""
                  />
                )}
                {editTab === "layout" && (
                  <LayoutPanel
                    key={editing.id}
                    env={{
                      onOpenTool: () => {},
                      onUpgrade,
                      notify,
                      preset: {
                        noteId: editing.id,
                        title: editing.selectedTitle,
                        bodyText: editing.bodyText,
                        tags: editing.tags,
                        goal: editing.goal,
                      },
                    }}
                    official={true}
                    model=""
                  />
                )}
          </div>
          </div>
        </div>
        );
      })()}

      {pkgNote && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择发布形态">
          <div className="modal" style={{ maxWidth: 520 }}>
            <div className="modal-head">
              <h2 className="modal-title">选择发布形态</h2>
              <button className="modal-close" onClick={() => setPkgNote(null)} aria-label="关闭">
                <X size={18} aria-hidden />
              </button>
            </div>
            <p className="muted" style={{ fontSize: 13, marginTop: -6 }}>
              「{pkgNote.selectedTitle || pkgNote.topicTitle}」以哪种形态发到小红书？
              发布中心会按形态给出对应的素材与检查清单，后续也可在发布包里切换。
            </p>
            <div className="grid grid-2 mt12">
              <button
                type="button"
                className="tool-card"
                style={{ textAlign: "left" }}
                onClick={() => createPackage("images")}
              >
                <span className="strong row" style={{ gap: 6 }}>
                  <Images size={16} aria-hidden />
                  图文排版发布
                  {(pkgNote.layoutThumbs?.length ?? 0) > 0 && (
                    <span className="badge badge-red">推荐</span>
                  )}
                </span>
                <span className="muted mt4" style={{ fontSize: 13 }}>
                  封面 + 排版页作为图片上传，正文只作精简描述。完读率高，适合教程、清单类内容。
                </span>
                {(pkgNote.layoutThumbs?.length ?? 0) === 0 && (
                  <span className="mt4" style={{ fontSize: 12, color: "var(--warning)" }}>
                    还没有排版图，选此项需先在编辑里做封面 / 排版
                  </span>
                )}
              </button>
              <button
                type="button"
                className="tool-card"
                style={{ textAlign: "left" }}
                onClick={() => createPackage("text")}
              >
                <span className="strong row" style={{ gap: 6 }}>
                  <Type size={16} aria-hidden />
                  正文文字发布
                  {(pkgNote.layoutThumbs?.length ?? 0) === 0 && (
                    <span className="badge badge-red">推荐</span>
                  )}
                </span>
                <span className="muted mt4" style={{ fontSize: 13 }}>
                  正文全文直接粘贴为笔记正文，图片可选。适合经验分享、故事类内容。
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {shareNote && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="分享到团队">
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-head">
              <h2 className="modal-title">分享到团队</h2>
              <button className="modal-close" onClick={() => setShareNote(null)} aria-label="关闭">
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="field">
              <label htmlFor="share-team">选择团队</label>
              <select id="share-team" className="select" value={shareTeamId} onChange={(e) => setShareTeamId(Number(e.target.value))}>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary btn-block" onClick={shareToTeam} disabled={!shareTeamId}>
              分享「{shareNote.selectedTitle}」
            </button>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="确认删除">
          <div className="modal" style={{ maxWidth: 400 }}>
            <h2 className="modal-title">确认删除？</h2>
            <p className="muted mt8">删除后不可恢复。</p>
            <div className="row mt16">
              <button
                className="btn btn-danger"
                onClick={() => {
                  dispatch({ type: "removeNote", id: confirmDelete });
                  if (editingId === confirmDelete) setEditingId(null);
                  setConfirmDelete(null);
                  notify("已删除");
                }}
              >
                删除
              </button>
              <button className="btn" onClick={() => setConfirmDelete(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
