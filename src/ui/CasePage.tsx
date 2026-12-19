import { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronRight,
  Copy,
  ExternalLink,
  Flame,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  UserPen,
  X,
} from "lucide-react";
import { useStore } from "../store/store";
import { uid } from "../domain/generator";
import {
  BUILTIN_CASES,
  extractNoteIdFromUrl,
  getCaseCategory,
  getCaseSourceUrl,
  type CaseSourceKind,
  type CaseTemplate,
} from "../domain/case";
import { GOALS, type ContentGoal } from "../domain/types";
import { interactionCount } from "../domain/metrics";
import type { Page } from "./ui";

interface CaseForm {
  name: string;
  description: string;
  exampleTitle: string;
  sourceUrl: string;
  track: string;
  hook: string;
  outline: string;
  writingTips: string;
  why: string;
  goal: ContentGoal;
}

const EMPTY_FORM: CaseForm = {
  name: "",
  description: "",
  exampleTitle: "",
  sourceUrl: "",
  track: "",
  hook: "",
  outline: "",
  writingTips: "",
  why: "",
  goal: "种草",
};

export function CasePage({
  onNavigate,
  notify,
  onSelectCaseForGenerate,
  onOpenHotPost,
}: {
  onNavigate: (p: Page) => void;
  notify: (msg: string) => void;
  onSelectCaseForGenerate?: (caseId: string, topic?: string) => void;
  onOpenHotPost?: (noteId: string, category?: string) => void;
}) {
  const { state, dispatch } = useStore();
  const { cases, notes, records } = state;

  const [q, setQ] = useState("");
  const [goalFilter, setGoalFilter] = useState<"all" | ContentGoal>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | CaseSourceKind>("all");
  const [sortBy, setSortBy] = useState<"heat" | "used" | "interaction">("heat");
  const [detailCaseId, setDetailCaseId] = useState<string | null>(null);
  const [modal, setModal] = useState<{ case: CaseTemplate | null } | null>(null);
  const [form, setForm] = useState<CaseForm>({ ...EMPTY_FORM });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const allCases: CaseTemplate[] = useMemo(
    () => [...BUILTIN_CASES, ...cases],
    [cases],
  );

  // 计算每个案例在自己账号历史复盘中的真实使用次数与平均互动表现
  const caseStats = useMemo(() => {
    const map = new Map<
      string,
      { count: number; totalViews: number; totalInteractions: number }
    >();
    for (const record of records) {
      const note = notes.find((n) => n.id === record.noteId);
      if (!note || !note.caseId) continue;
      const cur = map.get(note.caseId) ?? {
        count: 0,
        totalViews: 0,
        totalInteractions: 0,
      };
      cur.count += 1;
      cur.totalViews += record.viewCount;
      cur.totalInteractions += interactionCount(record);
      map.set(note.caseId, cur);
    }
    return map;
  }, [records, notes]);

  // 动态计算案例综合热度权重：来源热度分 * 0.4 + 自身复盘表现加权 * 0.6
  const rankedCases = useMemo(() => {
    return allCases
      .map((c) => {
        const stat = caseStats.get(c.id);
        let calculatedHeat = c.heat;
        if (stat && stat.count > 0) {
          const avgInteraction = stat.totalInteractions / stat.count;
          const reviewBonus = Math.min(25, Math.round(avgInteraction / 20));
          calculatedHeat = Math.min(
            100,
            Math.round(c.heat * 0.7 + (75 + reviewBonus) * 0.3),
          );
        }
        return {
          ...c,
          sourceKind: getCaseCategory(c),
          dynamicHeat: calculatedHeat,
          usedCount: stat?.count ?? 0,
          avgInteraction:
            stat && stat.count > 0
              ? Math.round(stat.totalInteractions / stat.count)
              : null,
        };
      })
      .sort((a, b) => b.dynamicHeat - a.dynamicHeat);
  }, [allCases, caseStats]);

  // 统计各来源分类总数
  const sourceCounts = useMemo(() => {
    let builtin = 0;
    let hot = 0;
    let custom = 0;
    for (const c of rankedCases) {
      if (c.sourceKind === "builtin") builtin += 1;
      else if (c.sourceKind === "hot") hot += 1;
      else custom += 1;
    }
    return { all: rankedCases.length, builtin, hot, custom };
  }, [rankedCases]);

  // 先按关键词、目标和排序过滤（不含来源，便于分组展示）
  const baseFilteredCases = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = rankedCases.filter((c) => {
      if (goalFilter !== "all" && !c.goals.includes(goalFilter)) return false;
      if (term) {
        const hay = `${c.name} ${c.description} ${c.exampleTitle} ${c.track} ${c.hook} ${c.sourceTitle ?? ""}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
    if (sortBy === "used") {
      return list.sort((a, b) => b.usedCount - a.usedCount || b.dynamicHeat - a.dynamicHeat);
    }
    if (sortBy === "interaction") {
      return list.sort((a, b) => (b.avgInteraction ?? -1) - (a.avgInteraction ?? -1));
    }
    return list;
  }, [rankedCases, goalFilter, q, sortBy]);

  const filteredCases = useMemo(() => {
    if (sourceFilter === "all") return baseFilteredCases;
    return baseFilteredCases.filter((c) => c.sourceKind === sourceFilter);
  }, [baseFilteredCases, sourceFilter]);

  const groupedCases = useMemo(() => {
    return {
      hot: baseFilteredCases.filter((c) => c.sourceKind === "hot"),
      builtin: baseFilteredCases.filter((c) => c.sourceKind === "builtin"),
      custom: baseFilteredCases.filter((c) => c.sourceKind === "custom"),
    };
  }, [baseFilteredCases]);

  // 个人推荐：历史上套用最多且平均互动最好的结构
  const recommended = useMemo(() => {
    const used = rankedCases.filter((c) => c.usedCount > 0);
    if (used.length === 0) return null;
    return used.sort(
      (a, b) => (b.avgInteraction ?? 0) - (a.avgInteraction ?? 0) || b.usedCount - a.usedCount,
    )[0];
  }, [rankedCases]);

  const detailCase = useMemo(
    () => (detailCaseId ? rankedCases.find((c) => c.id === detailCaseId) ?? null : null),
    [detailCaseId, rankedCases],
  );

  function openNew() {
    setForm({ ...EMPTY_FORM });
    setModal({ case: null });
  }

  function openEdit(c: CaseTemplate) {
    setForm({
      name: c.name,
      description: c.description,
      exampleTitle: c.exampleTitle,
      sourceUrl: getCaseSourceUrl(c) ?? "",
      track: c.track,
      hook: c.hook,
      outline: c.outline.join("\n"),
      writingTips: c.writingTips,
      why: c.why,
      goal: c.goals[0] ?? "种草",
    });
    setModal({ case: c });
  }

  function save() {
    if (!form.name.trim() || !form.hook.trim()) {
      notify("名称和开头钩子不能为空");
      return;
    }
    const outline = form.outline
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const existing = modal?.case;
    const trimmedUrl = form.sourceUrl.trim();
    const resolvedNoteId =
      existing?.sourceNoteId || (trimmedUrl ? extractNoteIdFromUrl(trimmedUrl) : undefined);
    const mergedGoals: ContentGoal[] = existing?.goals?.length
      ? [form.goal, ...existing.goals.filter((g) => g !== form.goal)]
      : [form.goal];

    const data: CaseTemplate = {
      id: existing?.id ?? uid(),
      name: form.name.trim(),
      description: form.description.trim(),
      exampleTitle: form.exampleTitle.trim(),
      track: form.track.trim(),
      hook: form.hook.trim(),
      outline: outline.length ? outline : ["· 要点一", "· 要点二"],
      writingTips: form.writingTips.trim(),
      why: form.why.trim() || "（未填写）",
      reusable: existing?.reusable ?? "（未填写）",
      avoid: existing?.avoid ?? "（未填写）",
      goals: mergedGoals,
      heat: existing?.heat ?? 50,
      builtin: false,
      sourceTitle: existing?.sourceTitle ?? (trimmedUrl ? form.exampleTitle.trim() || form.name.trim() : undefined),
      sourceUrl: trimmedUrl || undefined,
      sourceAuthor: existing?.sourceAuthor,
      sourceHeat: existing?.sourceHeat,
      sourceNoteId: resolvedNoteId,
      sourceCategory: existing?.sourceCategory,
    };
    if (existing) {
      dispatch({ type: "updateCase", case: data });
    } else {
      dispatch({ type: "addCase", case: data });
    }
    setModal(null);
    notify("案例已保存");
  }

  function duplicate(c: CaseTemplate) {
    dispatch({
      type: "addCase",
      case: { ...c, id: uid(), name: `${c.name}（副本）`, builtin: false },
    });
    notify("已复制案例");
  }

  function useForGenerate(c: CaseTemplate) {
    if (onSelectCaseForGenerate) {
      onSelectCaseForGenerate(c.id, c.exampleTitle);
    }
    onNavigate("generate");
  }

  function renderCaseRow(c: (typeof rankedCases)[number]) {
    const sourceBadgeCls =
      c.sourceKind === "builtin"
        ? "case-badge case-badge-builtin"
        : c.sourceKind === "hot"
          ? "case-badge case-badge-hot"
          : "case-badge case-badge-custom";
    const sourceLabel =
      c.sourceKind === "builtin"
        ? "默认模板"
        : c.sourceKind === "hot"
          ? "热榜拆解"
          : "自定义";
    const exampleOrSource = (c.exampleTitle || c.sourceTitle || "").trim();
    const subSummary =
      c.sourceKind === "hot" && exampleOrSource && exampleOrSource !== c.name.trim()
        ? `示例：${exampleOrSource}`
        : c.description || exampleOrSource || c.hook;

    return (
      <div
        className="compact-row"
        key={c.id}
        role="button"
        tabIndex={0}
        onClick={() => setDetailCaseId(c.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setDetailCaseId(c.id);
          }
        }}
      >
        <div className="compact-row-main">
          <div className="compact-row-title-line">
            <span className="compact-row-title">{c.name}</span>
            <span className={sourceBadgeCls}>{sourceLabel}</span>
            {c.track && <span className="case-row-track">{c.track}</span>}
          </div>
          <div className="compact-row-sub">
            <span className="compact-row-ellipsis">{subSummary}</span>
          </div>
        </div>

        <div className="compact-row-right">
          {c.goals[0] && <span className="badge case-row-goal">{c.goals[0]}</span>}
          {c.usedCount > 0 && (
            <span className="case-used-hint" title="你在历史复盘中已套用该案例">
              已用 {c.usedCount}
            </span>
          )}
          <span
            className="case-row-heat"
            title="综合热榜来源与你的复盘表现计算"
          >
            <Flame size={13} className="case-heat-icon" aria-hidden />
            {c.dynamicHeat}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-primary compact-row-quick-btn"
            onClick={(e) => {
              e.stopPropagation();
              useForGenerate(c);
            }}
          >
            <Sparkles size={13} aria-hidden />
            套用
          </button>
          <ChevronRight size={16} className="compact-row-chevron" aria-hidden />
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* 顶部标题与主要操作 */}
      <div className="page-head">
        <div>
          <h1 className="page-title">对标案例库</h1>
          <p className="page-desc">
            区分「默认模板」与「热榜拆解」，拆解示例可直达原帖对比，生成时直接套用骨架。
          </p>
        </div>
        <div className="row wrap" style={{ gap: 10, flexShrink: 0 }}>
          <button
            className="btn"
            onClick={() => onNavigate("ranking")}
            style={{ whiteSpace: "nowrap" }}
          >
            <TrendingUp size={15} aria-hidden />
            去热榜 AI 拆解
          </button>
          <button
            className="btn btn-primary"
            onClick={openNew}
            style={{ whiteSpace: "nowrap" }}
          >
            <Plus size={15} aria-hidden />
            新建案例
          </button>
        </div>
      </div>

      {/* 历史爆款推荐横幅 */}
      {recommended && (
        <div className="case-recommended-banner mb16">
          <div className="case-rec-left">
            <div className="case-rec-badge">
              <Sparkles size={13} aria-hidden />
              <span>你的爆款结构</span>
            </div>
            <div className="case-rec-info">
              <span className="case-rec-name">「{recommended.name}」</span>
              <span className="case-rec-meta">
                历史已套用 <strong>{recommended.usedCount}</strong> 篇 · 平均互动量{" "}
                <strong>{recommended.avgInteraction}</strong>
              </span>
            </div>
          </div>
          <button
            className="btn btn-sm btn-primary"
            onClick={() => useForGenerate(recommended)}
            style={{ whiteSpace: "nowrap" }}
          >
            <Sparkles size={13} aria-hidden />
            以此再写一篇
          </button>
        </div>
      )}

      {/* 筛选与搜索工具卡片 */}
      <div className="card case-filter-bar">
        {/* 分类 Tabs：默认模板 vs 热榜拆解 */}
        <div className="case-source-tabs" role="tablist" aria-label="案例来源分类">
          <button
            role="tab"
            aria-selected={sourceFilter === "all"}
            className={`case-source-tab ${sourceFilter === "all" ? "active" : ""}`}
            onClick={() => setSourceFilter("all")}
          >
            <span>全部分类</span>
            <span className="case-tab-count">{sourceCounts.all}</span>
          </button>
          <button
            role="tab"
            aria-selected={sourceFilter === "hot"}
            className={`case-source-tab ${sourceFilter === "hot" ? "active" : ""}`}
            onClick={() => setSourceFilter("hot")}
          >
            <TrendingUp size={14} aria-hidden />
            <span>热榜拆解</span>
            <span className="case-tab-count">{sourceCounts.hot}</span>
          </button>
          <button
            role="tab"
            aria-selected={sourceFilter === "builtin"}
            className={`case-source-tab ${sourceFilter === "builtin" ? "active" : ""}`}
            onClick={() => setSourceFilter("builtin")}
          >
            <Layers size={14} aria-hidden />
            <span>默认模板</span>
            <span className="case-tab-count">{sourceCounts.builtin}</span>
          </button>
          <button
            role="tab"
            aria-selected={sourceFilter === "custom"}
            className={`case-source-tab ${sourceFilter === "custom" ? "active" : ""}`}
            onClick={() => setSourceFilter("custom")}
          >
            <UserPen size={14} aria-hidden />
            <span>我的自定义</span>
            <span className="case-tab-count">{sourceCounts.custom}</span>
          </button>
        </div>

        <div className="row-between wrap mt12" style={{ gap: 12 }}>
          <div className="case-search-box">
            <Search size={16} className="case-search-icon" aria-hidden />
            <input
              className="input case-search-input"
              placeholder="搜索案例名、开头钩子、示例标题、赛道..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="搜索案例"
            />
            {q && (
              <button
                className="case-search-clear"
                onClick={() => setQ("")}
                title="清空搜索"
                aria-label="清空搜索"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="row wrap" style={{ gap: 10 }}>
            <div className="case-filter-select-wrap">
              <span className="case-filter-label">排序:</span>
              <select
                className="select case-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="排序方式"
              >
                <option value="heat">按综合热度</option>
                <option value="used">按使用次数</option>
                <option value="interaction">按复盘互动</option>
              </select>
            </div>
          </div>
        </div>

        <div className="case-goals-bar mt12">
          <div className="pill-group">
            <button
              className={`pill ${goalFilter === "all" ? "active" : ""}`}
              onClick={() => setGoalFilter("all")}
            >
              全部目标
            </button>
            {GOALS.map((g) => (
              <button
                key={g}
                className={`pill ${goalFilter === g ? "active" : ""}`}
                onClick={() => setGoalFilter(g)}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="case-counter muted">
            当前共{" "}
            <span className="strong" style={{ color: "var(--accent)" }}>
              {filteredCases.length}
            </span>{" "}
            个案例骨架
          </div>
        </div>
      </div>

      {/* 分类展示区 */}
      {sourceFilter === "all" ? (
        <div className="case-sections">
          {/* 1. 热榜拆解案例 */}
          <section className="case-section" aria-labelledby="case-sec-hot">
            <div className="case-section-head">
              <div className="case-section-title-wrap">
                <span className="case-section-icon case-section-icon-hot">
                  <TrendingUp size={15} aria-hidden />
                </span>
                <h2 id="case-sec-hot" className="case-section-title">
                  热榜拆解案例
                </h2>
                <span className="case-section-count">{groupedCases.hot.length}</span>
                <span className="case-section-desc">
                  从全网热榜或笔记链接 AI 拆解而来，示例标题可直接跳转原笔记
                </span>
              </div>
              <button
                className="btn btn-sm"
                onClick={() => onNavigate("ranking")}
              >
                <TrendingUp size={13} aria-hidden />
                去热榜拆解
              </button>
            </div>

            {groupedCases.hot.length > 0 ? (
              <div className="compact-list">
                {groupedCases.hot.map((c) => renderCaseRow(c))}
              </div>
            ) : (
              <div className="case-section-empty">
                <div className="strong">
                  {countsHint(sourceCounts.hot, q, goalFilter)}
                </div>
                <p className="muted mt4" style={{ marginBottom: 10, fontSize: 13 }}>
                  在「全网热榜监控」挑一篇高赞笔记点击「AI 拆解为案例」，保存后会归类到这里并保留原帖跳转链接。
                </p>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => onNavigate("ranking")}
                >
                  <TrendingUp size={14} aria-hidden />
                  前往全网热榜挑一篇拆解
                </button>
              </div>
            )}
          </section>

          {/* 2. 默认结构模板 */}
          {groupedCases.builtin.length > 0 && (
            <section className="case-section" aria-labelledby="case-sec-builtin">
              <div className="case-section-head">
                <div className="case-section-title-wrap">
                  <span className="case-section-icon case-section-icon-builtin">
                    <Layers size={15} aria-hidden />
                  </span>
                  <h2 id="case-sec-builtin" className="case-section-title">
                    默认模板（经典骨架）
                  </h2>
                  <span className="case-section-count">
                    {groupedCases.builtin.length}
                  </span>
                  <span className="case-section-desc">
                    系统预置的高频爆款写作骨架，开箱即用
                  </span>
                </div>
              </div>
              <div className="compact-list">
                {groupedCases.builtin.map((c) => renderCaseRow(c))}
              </div>
            </section>
          )}

          {/* 3. 我的自定义案例 */}
          {groupedCases.custom.length > 0 && (
            <section className="case-section" aria-labelledby="case-sec-custom">
              <div className="case-section-head">
                <div className="case-section-title-wrap">
                  <span className="case-section-icon case-section-icon-custom">
                    <UserPen size={15} aria-hidden />
                  </span>
                  <h2 id="case-sec-custom" className="case-section-title">
                    我的自定义案例
                  </h2>
                  <span className="case-section-count">
                    {groupedCases.custom.length}
                  </span>
                  <span className="case-section-desc">
                    手动新建或基于模板复制修改的专属结构
                  </span>
                </div>
              </div>
              <div className="compact-list">
                {groupedCases.custom.map((c) => renderCaseRow(c))}
              </div>
            </section>
          )}

          {filteredCases.length === 0 && sourceCounts.hot > 0 && (
            <div className="empty">
              <BookOpen size={32} className="empty-icon" aria-hidden />
              <div className="strong" style={{ fontSize: 16 }}>
                没有匹配的案例骨架
              </div>
              <div className="mt8 muted">换个关键词或清除目标分类筛选试试</div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt16">
          {filteredCases.length === 0 ? (
            <div className="card">
              <div className="empty">
                <BookOpen size={32} className="empty-icon" aria-hidden />
                <div className="strong" style={{ fontSize: 16 }}>
                  {sourceFilter === "hot" && sourceCounts.hot === 0
                    ? "还没有从热榜拆解过来的案例"
                    : sourceFilter === "custom" && sourceCounts.custom === 0
                      ? "还没有自定义案例"
                      : "没有匹配的案例骨架"}
                </div>
                <div className="mt8 muted">
                  {sourceFilter === "hot" && sourceCounts.hot === 0
                    ? "去「全网热榜监控」选择任意热门笔记点击 AI 拆解，即可保存到这里并附带原帖链接"
                    : "换个关键词或清除目标分类筛选试试"}
                </div>
                {sourceFilter === "hot" && (
                  <button
                    className="btn btn-sm btn-primary mt12"
                    onClick={() => onNavigate("ranking")}
                  >
                    <TrendingUp size={14} aria-hidden />
                    去热榜 AI 拆解
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="compact-list">
              {filteredCases.map((c) => renderCaseRow(c))}
            </div>
          )}
        </div>
      )}

      {detailCase && (() => {
        const sourceUrl = getCaseSourceUrl(detailCase);
        const exampleText = detailCase.exampleTitle || detailCase.sourceTitle || "";
        return (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={detailCase.name}
            onClick={(e) => {
              if (e.target === e.currentTarget) setDetailCaseId(null);
            }}
          >
            <div className="modal-shell" style={{ maxWidth: 720 }}>
              <button
                className="modal-close"
                onClick={() => setDetailCaseId(null)}
                aria-label="关闭"
              >
                <X size={18} aria-hidden />
              </button>
              <div className="modal">
                <div className="modal-head" style={{ paddingRight: 40, marginBottom: 12 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
                      <h2 className="modal-title" style={{ fontSize: 18 }}>
                        {detailCase.name}
                      </h2>
                      {detailCase.sourceKind === "builtin" ? (
                        <span className="case-badge case-badge-builtin">默认模板</span>
                      ) : detailCase.sourceKind === "hot" ? (
                        <span className="case-badge case-badge-hot">热榜拆解</span>
                      ) : (
                        <span className="case-badge case-badge-custom">自定义</span>
                      )}
                      <span
                        className="case-card-heat-pill"
                        title="综合热榜来源与你的复盘表现计算"
                      >
                        <Flame size={12} className="case-heat-icon" aria-hidden />
                        <span className="case-heat-val">{detailCase.dynamicHeat}</span>
                        <span className="case-heat-label">热度</span>
                      </span>
                    </div>
                    {detailCase.description && (
                      <div className="muted mt4" style={{ fontSize: 13 }}>
                        {detailCase.description}
                      </div>
                    )}
                    <div className="row wrap mt8" style={{ gap: 6 }}>
                      {detailCase.goals.map((g) => (
                        <span key={g} className="badge">{g}</span>
                      ))}
                      {detailCase.track && <span className="badge">{detailCase.track}</span>}
                      {detailCase.usedCount > 0 && (
                        <span className="case-used-hint">
                          已用 {detailCase.usedCount} 篇
                          {detailCase.avgInteraction !== null
                            ? ` · 均互动 ${detailCase.avgInteraction}`
                            : ""}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {(exampleText || sourceUrl || detailCase.sourceNoteId) && (
                  <div className="case-card-example">
                    <span className="case-example-tag">示例</span>
                    {sourceUrl ? (
                      <a
                        href={sourceUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="case-example-link"
                        title={`点击跳转原笔记：${exampleText || "原帖"}`}
                      >
                        <span className="case-example-title">
                          {exampleText || "查看原笔记"}
                        </span>
                        <span className="case-example-jump-badge">
                          原帖 <ExternalLink size={11} aria-hidden />
                        </span>
                      </a>
                    ) : (
                      <span className="case-example-title" title={exampleText}>
                        {exampleText}
                      </span>
                    )}
                    {detailCase.sourceAuthor && (
                      <span className="muted" style={{ fontSize: 11.5, flexShrink: 0 }}>
                        @{detailCase.sourceAuthor}
                      </span>
                    )}
                    {detailCase.sourceNoteId && onOpenHotPost && (
                      <button
                        type="button"
                        className="case-example-hot-btn"
                        onClick={() => {
                          setDetailCaseId(null);
                          onOpenHotPost(detailCase.sourceNoteId!, detailCase.sourceCategory);
                        }}
                      >
                        热榜定位
                      </button>
                    )}
                  </div>
                )}

                <div className="case-hook-card">
                  <div className="case-hook-header">
                    <span className="case-hook-badge">⚡ 黄金 3 秒开头钩子</span>
                  </div>
                  <div className="case-hook-text">“ {detailCase.hook} ”</div>
                </div>

                <div className="case-detail-section">
                  <div className="case-drawer-title">正文段落推进骨架</div>
                  <div className="case-outline-list">
                    {detailCase.outline.map((o, idx) => (
                      <div key={idx} className="case-outline-item">
                        <span className="case-outline-idx">{idx + 1}</span>
                        <span className="case-outline-content">
                          {o.replace(/^[·•\-]\s*/, "")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {detailCase.writingTips && (
                  <div className="case-detail-section">
                    <div className="case-drawer-title">写法要点与技巧</div>
                    <div className="case-drawer-body">{detailCase.writingTips}</div>
                  </div>
                )}

                {detailCase.why && detailCase.why !== "（未填写）" && (
                  <div className="case-detail-section">
                    <div className="case-drawer-title case-drawer-why">
                      为什么能爆（底层逻辑）
                    </div>
                    <div className="case-drawer-body">{detailCase.why}</div>
                  </div>
                )}

                {detailCase.avoid && detailCase.avoid !== "（未填写）" && (
                  <div className="case-detail-section">
                    <div className="case-drawer-title case-drawer-avoid">避坑提醒</div>
                    <div className="case-drawer-body">{detailCase.avoid}</div>
                  </div>
                )}

                <div className="case-detail-modal-footer">
                  <div className="row wrap" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => duplicate(detailCase)}
                    >
                      <Copy size={13} aria-hidden />
                      复制为自定义
                    </button>
                    {!detailCase.builtin && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setDetailCaseId(null);
                            openEdit(detailCase);
                          }}
                        >
                          <Pencil size={13} aria-hidden />
                          编辑
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost btn-danger"
                          onClick={() => setConfirmDelete(detailCase.id)}
                        >
                          <Trash2 size={13} aria-hidden />
                          删除
                        </button>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary case-cta-btn"
                    onClick={() => {
                      setDetailCaseId(null);
                      useForGenerate(detailCase);
                    }}
                  >
                    <Sparkles size={14} aria-hidden />
                    以此套用生成
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {modal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="编辑案例">
          <div className="modal">
            <div className="modal-head">
              <h2 className="modal-title">{modal.case ? "编辑案例" : "新建案例"}</h2>
              <button className="modal-close" onClick={() => setModal(null)} aria-label="关闭">
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="case-name">案例名</label>
                <input id="case-name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="例如：清单收藏型" />
              </div>
              <div className="field">
                <label htmlFor="case-track">赛道</label>
                <input id="case-track" className="input" value={form.track} onChange={(e) => setForm({ ...form, track: e.target.value })} placeholder="例如：美妆个护" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="case-example">示例标题</label>
              <input id="case-example" className="input" value={form.exampleTitle} onChange={(e) => setForm({ ...form, exampleTitle: e.target.value })} placeholder="例如：平价护肤闭眼入清单" />
            </div>
            <div className="field">
              <label htmlFor="case-source-url">原帖链接（可选，填写后示例可直接跳转）</label>
              <input id="case-source-url" className="input" value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} placeholder="https://www.xiaohongshu.com/explore/..." />
            </div>
            <div className="field">
              <label htmlFor="case-desc">说明</label>
              <input id="case-desc" className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="这个案例适合什么场景" />
            </div>
            <div className="field">
              <label htmlFor="case-hook">开头钩子（含 {"{product}"}/{"{audience}"} 占位）</label>
              <input id="case-hook" className="input" value={form.hook} onChange={(e) => setForm({ ...form, hook: e.target.value })} placeholder="关于{product}，这一篇直接给你一份清单" />
            </div>
            <div className="field">
              <label htmlFor="case-outline">正文骨架（每行一条）</label>
              <textarea id="case-outline" className="textarea" rows={4} value={form.outline} onChange={(e) => setForm({ ...form, outline: e.target.value })} placeholder={"· 必入：基础款\n· 进阶：预算够再上"} />
            </div>
            <div className="field">
              <label htmlFor="case-tips">写法要点</label>
              <textarea id="case-tips" className="textarea" rows={3} value={form.writingTips} onChange={(e) => setForm({ ...form, writingTips: e.target.value })} placeholder="每条独立可读、结尾加收藏引导…" />
            </div>
            <div className="field">
              <label htmlFor="case-why">为什么爆</label>
              <input id="case-why" className="input" value={form.why} onChange={(e) => setForm({ ...form, why: e.target.value })} placeholder="收藏率高：工具型内容…" />
            </div>
            <div className="field">
              <label htmlFor="case-goal">适用目标</label>
              <select id="case-goal" className="select" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value as ContentGoal })}>
                {GOALS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div className="row">
              <button className="btn btn-primary" onClick={save}>保存</button>
              <button className="btn" onClick={() => setModal(null)}>取消</button>
            </div>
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
                  dispatch({ type: "removeCase", id: confirmDelete });
                  if (detailCaseId === confirmDelete) setDetailCaseId(null);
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

function countsHint(totalHot: number, q: string, goalFilter: "all" | ContentGoal): string {
  if (totalHot === 0) return "还没有从热榜拆解过来的案例";
  if (q.trim() || goalFilter !== "all") return "当前筛选条件下暂无匹配的热榜拆解案例";
  return "暂无热榜拆解案例";
}
