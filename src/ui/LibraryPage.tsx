/**
 * 内容库：内容资产管理。
 * 逻辑主线：列表（资产总览）→ 编辑（改文字 + 做封面 + 做排版，一站式）→ 生成发布包（在此决定图文/文字发布形态）→ 发布包（发布中心）。
 * 缩略图为降质存档；高清原图以渲染时下载的文件为准。
 */
import { useEffect, useMemo, useState } from "react";
import {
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
import { useStore } from "../store/store";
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
import { QualityGateCard } from "./PublishExtras";

const FILTERS: Array<{ value: "all" | ContentStatus; label: string }> = [
  { value: "all", label: "全部" },
  { value: "draft", label: "草稿" },
  { value: "ready", label: "待发布" },
  { value: "published", label: "已发布" },
  { value: "archived", label: "已归档" },
];

/** 编辑弹窗页签：正文编辑 / 封面制作 / 图文排版 */
type EditTab = "content" | "cover" | "layout";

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
  const { notes, packages } = state;

  const [filter, setFilter] = useState<"all" | ContentStatus>("all");
  const [labelFilter, setLabelFilter] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"updated" | "created">("updated");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ title: string; body: string; labels: string }>({ title: "", body: "", labels: "" });
  const [editTab, setEditTab] = useState<EditTab>("content");
  const [modelSource, setModelSource] = useState<"official" | "custom">("official");
  const [model, setModel] = useState("");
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

  /** 离开「正文」页时先静默保存，封面/排版面板以保存后的笔记为预填。 */
  function switchEditTab(tab: EditTab) {
    if (tab === editTab) return;
    if (editTab === "content") {
      if (!saveEdit()) return;
      notify(tab === "cover" ? "正文已保存，开始做封面" : "正文已保存，开始做排版");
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

      <div className="list mt16">
        {filtered.length === 0 ? (
          <div className="card">
            <div className="empty">
              <FileText size={24} className="empty-icon" aria-hidden />
              <div className="strong">{notes.length === 0 ? "还没有内容" : "没有匹配的内容"}</div>
              <div className="mt8 muted">
                {notes.length === 0 ? "从 AI 工作台生成第一篇笔记" : "换个筛选条件试试"}
              </div>
              {notes.length === 0 && (
                <button className="btn btn-primary mt12" onClick={() => onNavigate("generate")}>
                  去生成
                </button>
              )}
            </div>
          </div>
        ) : (
          filtered.map((n) => {
            const pkg = packages[n.id];
            const gate = runQualityGate(n);
            const gateBadge =
              gate.level === "fail"
                ? { cls: "badge-red", text: "门禁不通过" }
                : gate.level === "warn"
                  ? { cls: "badge-amber", text: "门禁有建议" }
                  : { cls: "badge-green", text: "门禁通过" };
            return (
              <div className="card card-pad mb16" key={n.id}>
                <div style={{ display: "flex", gap: 14 }}>
                  <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                    {n.coverThumb ? (
                      <img
                        src={n.coverThumb}
                        alt="封面"
                        style={{ width: 60, height: 80, objectFit: "cover", borderRadius: 6 }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 60,
                          height: 80,
                          borderRadius: 6,
                          border: "1px dashed var(--border-strong)",
                          display: "grid",
                          placeItems: "center",
                          color: "var(--text-3)",
                        }}
                        aria-label="暂无封面"
                      >
                        <ImageIcon size={18} aria-hidden />
                      </div>
                    )}
                    {(n.layoutThumbs?.length ?? 0) > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        {n.layoutThumbs!.slice(0, 2).map((t, i) => (
                          <img
                            key={i}
                            src={t}
                            alt={`排版页 ${i + 1}`}
                            style={{ width: 34, height: 45, objectFit: "cover", borderRadius: 4 }}
                          />
                        ))}
                        <span className="muted" style={{ fontSize: 10, textAlign: "center" }}>
                          {n.layoutThumbs!.length}页
                        </span>
                      </div>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                    <div className="row wrap" style={{ gap: 6 }}>
                      <span className={`badge ${n.status === "published" ? "badge-green" : n.status === "ready" ? "badge-red" : ""}`}>
                        {STATUS_LABELS[n.status]}
                      </span>
                      {(n.labels ?? []).map((l) => (
                        <span key={l} className="badge badge-amber">{l}</span>
                      ))}
                      <span className="badge">{n.track}</span>
                      <span className={`badge ${gateBadge.cls}`} title={gate.summary}>
                        {gateBadge.text}
                      </span>
                      <span className="muted" style={{ fontSize: 12 }}>
                        编辑于 {formatTime(n.updatedAt)}
                      </span>
                    </div>

                    <div className="strong" style={{ fontSize: 15 }}>{n.selectedTitle || n.topicTitle}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {n.bodyText.replace(/\n/g, " ").slice(0, 60)}
                      {n.bodyText.length > 60 ? "…" : ""}
                    </div>

                    {pkg?.scheduledAt && (
                      <span className="badge badge-red" style={{ alignSelf: "flex-start" }}>
                        排期 {pkg.scheduledAt.slice(5, 16).replace("T", " ")}
                      </span>
                    )}

                    <div className="row wrap" style={{ gap: 6, marginTop: 2 }}>
                      <button className="btn btn-sm btn-primary" onClick={() => openEdit(n)}>
                        编辑
                      </button>
                      {n.status !== "published" &&
                        (pkg ? (
                          <button className="btn btn-sm btn-primary" onClick={() => onNavigate("publish")}>
                            <PackageCheck size={14} aria-hidden />
                            打开发布包
                          </button>
                        ) : (
                          <button
                            className="btn btn-sm btn-primary"
                            onClick={() => setPkgNote(n)}
                          >
                            <Send size={14} aria-hidden />
                            生成发布包
                          </button>
                        ))}
                      {n.status === "published" && (
                        <button className="btn btn-sm" onClick={() => onNavigate("review")}>
                          去复盘
                        </button>
                      )}
                      {canShare && (
                        <button className="btn btn-sm" onClick={() => openShare(n)}>
                          <Share2 size={14} aria-hidden />
                          分享
                        </button>
                      )}
                      <button className="btn btn-sm btn-danger" onClick={() => setConfirmDelete(n.id)}>
                        <Trash2 size={14} aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {editing && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="编辑内容">
          <div className="modal-shell" style={{ maxWidth: 880 }}>
            <button className="modal-close" onClick={() => setEditingId(null)} aria-label="关闭">
              <X size={18} aria-hidden />
            </button>
            <div className="modal">
              <div className="modal-head">
                <h2 className="modal-title">编辑内容</h2>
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

            {editTab !== "content" && (
              <>
                <div className="row wrap" style={{ gap: 10, marginBottom: 12 }}>
                  <div className="pill-group">
                    <button
                      type="button"
                      className={`pill ${modelSource === "official" ? "active" : ""}`}
                      onClick={() => setModelSource("official")}
                    >
                      官方模型
                    </button>
                    <button
                      type="button"
                      className={`pill ${modelSource === "custom" ? "active" : ""}`}
                      onClick={() => setModelSource("custom")}
                    >
                      自定义模型
                    </button>
                  </div>
                  {modelSource === "official" && state.canChooseModel && state.models.length > 0 ? (
                    <select
                      aria-label="选择官方模型"
                      className="select"
                      style={{ maxWidth: 240 }}
                      value={model || state.defaultModel}
                      onChange={(e) => setModel(e.target.value)}
                    >
                      {state.models.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="hint">
                      {modelSource === "custom"
                        ? "自定义模型在账号设置中配置，不消耗平台额度。"
                        : state.canChooseModel
                          ? "后台暂未开放模型"
                          : "当前套餐使用后台默认模型。"}
                    </span>
                  )}
                </div>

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
                    official={modelSource === "official"}
                    model={model}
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
                    official={modelSource === "official"}
                    model={model}
                  />
                )}
              </>
            )}
          </div>
          </div>
        </div>
      )}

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
