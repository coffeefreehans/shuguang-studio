import { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Flame,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { useStore } from "../store/store";
import { uid } from "../domain/generator";
import {
  BUILTIN_CASES,
  type CaseTemplate,
} from "../domain/case";
import { GOALS, type ContentGoal } from "../domain/types";
import { interactionCount } from "../domain/metrics";
import type { Page } from "./ui";

interface CaseForm {
  name: string;
  description: string;
  exampleTitle: string;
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
}: {
  onNavigate: (p: Page) => void;
  notify: (msg: string) => void;
  onSelectCaseForGenerate?: (caseId: string, topic?: string) => void;
}) {
  const { state, dispatch } = useStore();
  const { cases, notes, records } = state;

  const [q, setQ] = useState("");
  const [goalFilter, setGoalFilter] = useState<"all" | ContentGoal>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "builtin" | "hot" | "custom">("all");
  const [sortBy, setSortBy] = useState<"heat" | "used" | "interaction">("heat");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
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
    return allCases.map((c) => {
      const stat = caseStats.get(c.id);
      let calculatedHeat = c.heat;
      if (stat && stat.count > 0) {
        const avgInteraction = stat.totalInteractions / stat.count;
        const reviewBonus = Math.min(25, Math.round(avgInteraction / 20));
        calculatedHeat = Math.min(100, Math.round(c.heat * 0.7 + (75 + reviewBonus) * 0.3));
      }
      return {
        ...c,
        dynamicHeat: calculatedHeat,
        usedCount: stat?.count ?? 0,
        avgInteraction: stat && stat.count > 0 ? Math.round(stat.totalInteractions / stat.count) : null,
      };
    }).sort((a, b) => b.dynamicHeat - a.dynamicHeat);
  }, [allCases, caseStats]);

  const filteredCases = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = rankedCases.filter((c) => {
      if (sourceFilter === "builtin" && !c.builtin) return false;
      if (sourceFilter === "hot" && (!c.sourceTitle || c.builtin)) return false;
      if (sourceFilter === "custom" && (c.builtin || Boolean(c.sourceTitle))) return false;
      if (goalFilter !== "all" && !c.goals.includes(goalFilter)) return false;
      if (term) {
        const hay = `${c.name} ${c.description} ${c.exampleTitle} ${c.track} ${c.hook}`.toLowerCase();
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
  }, [rankedCases, sourceFilter, goalFilter, q, sortBy]);

  // 个人推荐：历史上套用最多且平均互动最好的结构
  const recommended = useMemo(() => {
    const used = rankedCases.filter((c) => c.usedCount > 0);
    if (used.length === 0) return null;
    return used.sort((a, b) => (b.avgInteraction ?? 0) - (a.avgInteraction ?? 0) || b.usedCount - a.usedCount)[0];
  }, [rankedCases]);

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }



  function openNew() {
    setForm({ ...EMPTY_FORM });
    setModal({ case: null });
  }

  function openEdit(c: CaseTemplate) {
    setForm({
      name: c.name,
      description: c.description,
      exampleTitle: c.exampleTitle,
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
    const data: CaseTemplate = {
      id: modal?.case?.id ?? uid(),
      name: form.name.trim(),
      description: form.description.trim(),
      exampleTitle: form.exampleTitle.trim(),
      track: form.track.trim(),
      hook: form.hook.trim(),
      outline: outline.length ? outline : ["· 要点一", "· 要点二"],
      writingTips: form.writingTips.trim(),
      why: form.why.trim() || "（未填写）",
      reusable: "（未填写）",
      avoid: "（未填写）",
      goals: [form.goal],
      heat: modal?.case?.heat ?? 50,
      builtin: false,
    };
    if (modal?.case) {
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

  return (
    <div>
      {/* 顶部标题与主要操作 */}
      <div className="page-head">
        <div>
          <h1 className="page-title">对标案例库</h1>
          <p className="page-desc">
            爆款不是抄标题，是套文案骨架：开头钩子 + 正文推进 + 写法技巧 + 爆款逻辑。生成时选一个直接套用。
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
        <div className="row-between wrap" style={{ gap: 12 }}>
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
              <span className="case-filter-label">来源:</span>
              <select
                className="select case-select"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
                aria-label="案例来源"
              >
                <option value="all">全部来源</option>
                <option value="builtin">经典骨架</option>
                <option value="hot">热榜拆解</option>
                <option value="custom">我的自定义</option>
              </select>
            </div>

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
            已筛选 <span className="strong" style={{ color: "var(--accent)" }}>{filteredCases.length}</span> 个案例骨架
          </div>
        </div>
      </div>

      {/* 案例网格容器 */}
      <div className="case-grid mt16">
        {filteredCases.length === 0 && (
          <div className="empty" style={{ gridColumn: "1 / -1" }}>
            <BookOpen size={32} className="empty-icon" aria-hidden />
            <div className="strong" style={{ fontSize: 16 }}>没有匹配的案例骨架</div>
            <div className="mt8 muted">换个关键词或清除目标分类筛选试试</div>
          </div>
        )}

        {filteredCases.map((c) => {
          const isExpanded = expandedIds.has(c.id);

          // 提取骨架推进微步骤
          const stepPills = c.outline.map((step) => {
            const clean = step.replace(/^[·•\-]\s*/, "");
            const colonIdx = clean.search(/[:：]/);
            if (colonIdx > 0 && colonIdx <= 6) {
              return clean.slice(0, colonIdx);
            }
            return clean.slice(0, 5);
          });

          return (
            <div className="case-card-v2" key={c.id}>
              {/* 卡片头部 */}
              <div className="case-card-top">
                <div className="case-card-title-group">
                  <div className="case-card-title-row">
                    <h2 className="case-card-name">{c.name}</h2>
                    {c.builtin ? (
                      <span className="case-badge case-badge-builtin">经典骨架</span>
                    ) : c.sourceTitle ? (
                      <span className="case-badge case-badge-hot">热榜拆解</span>
                    ) : (
                      <span className="case-badge case-badge-custom">自定义</span>
                    )}
                  </div>
                  <div className="case-card-desc">{c.description}</div>
                </div>

                <div
                  className="case-card-heat-pill"
                  title="综合热榜来源与你的复盘表现计算"
                >
                  <Flame size={13} className="case-heat-icon" aria-hidden />
                  <span className="case-heat-val">{c.dynamicHeat}</span>
                  <span className="case-heat-label">热度</span>
                </div>
              </div>

              {/* 示例标题 */}
              <div className="case-card-example">
                <span className="case-example-tag">示例</span>
                <span className="case-example-title" title={c.exampleTitle}>
                  {c.exampleTitle}
                </span>
                {c.track && <span className="case-example-track">{c.track}</span>}
              </div>

              {/* 黄金 3 秒钩子 */}
              <div className="case-hook-card">
                <div className="case-hook-header">
                  <span className="case-hook-badge">⚡ 黄金 3 秒开头钩子</span>
                </div>
                <div className="case-hook-text">“ {c.hook} ”</div>
              </div>

              {/* 骨架推进微流程 */}
              <div className="case-steps-flow">
                <span className="case-steps-label">推进骨架:</span>
                <div className="case-steps-track">
                  {stepPills.map((step, idx) => (
                    <span key={idx} className="case-step-chip">
                      <span className="case-step-num">{idx + 1}</span>
                      <span className="case-step-name">{step}</span>
                      {idx < stepPills.length - 1 && (
                        <span className="case-step-arrow">→</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* 展开的深度拆解抽屉 */}
              {isExpanded && (
                <div className="case-detail-drawer">
                  {/* 正文段落骨架 */}
                  <div className="case-drawer-section">
                    <div className="case-drawer-title">正文段落推进骨架</div>
                    <div className="case-outline-list">
                      {c.outline.map((o, idx) => (
                        <div key={idx} className="case-outline-item">
                          <span className="case-outline-idx">{idx + 1}</span>
                          <span className="case-outline-content">
                            {o.replace(/^[·•\-]\s*/, "")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 写法技巧要点 */}
                  {c.writingTips && (
                    <div className="case-drawer-section">
                      <div className="case-drawer-title">写法要点与技巧</div>
                      <div className="case-drawer-body">{c.writingTips}</div>
                    </div>
                  )}

                  {/* 为什么能爆 */}
                  {c.why && (
                    <div className="case-drawer-section">
                      <div className="case-drawer-title case-drawer-why">
                        为什么能爆（底层逻辑）
                      </div>
                      <div className="case-drawer-body">{c.why}</div>
                    </div>
                  )}

                  {/* 避坑提醒 */}
                  {c.avoid && c.avoid !== "（未填写）" && (
                    <div className="case-drawer-section">
                      <div className="case-drawer-title case-drawer-avoid">避坑提醒</div>
                      <div className="case-drawer-body">{c.avoid}</div>
                    </div>
                  )}

                  {/* 来源热榜文章参考 */}
                  {c.sourceTitle && (
                    <div className="case-source-bar">
                      <span className="case-source-txt">
                        参考来源：<strong>{c.sourceTitle}</strong>
                        {c.sourceAuthor ? ` (@${c.sourceAuthor})` : ""}
                      </span>
                      {c.sourceUrl && (
                        <a
                          href={c.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="case-source-link"
                        >
                          原文链接 <ExternalLink size={12} aria-hidden />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 卡片底栏操作 */}
              <div className="case-card-footer">
                <div className="case-card-tags">
                  {c.goals.map((g) => (
                    <span key={g} className="badge">
                      {g}
                    </span>
                  ))}
                  {c.usedCount > 0 && (
                    <span className="case-used-hint" title="你在历史复盘中已套用该案例">
                      已用 {c.usedCount} 篇
                    </span>
                  )}
                </div>

                <div className="case-card-actions">
                  <button
                    className="case-toggle-btn"
                    onClick={() => toggleExpanded(c.id)}
                    aria-expanded={isExpanded}
                  >
                    {isExpanded ? (
                      <>
                        收起骨架 <ChevronUp size={13} aria-hidden />
                      </>
                    ) : (
                      <>
                        查看完整骨架 <ChevronDown size={13} aria-hidden />
                      </>
                    )}
                  </button>

                  <button
                    className="btn btn-sm"
                    onClick={() => duplicate(c)}
                    title="复制为自定义案例"
                  >
                    <Copy size={13} aria-hidden />
                    复制
                  </button>

                  {!c.builtin && (
                    <>
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => openEdit(c)}
                      >
                        编辑
                      </button>
                      <button
                        className="btn btn-sm btn-ghost btn-danger"
                        onClick={() => setConfirmDelete(c.id)}
                        title="删除自定义案例"
                      >
                        <Trash2 size={13} aria-hidden />
                      </button>
                    </>
                  )}

                  <button
                    className="btn btn-sm btn-primary case-cta-btn"
                    onClick={() => useForGenerate(c)}
                  >
                    <Sparkles size={14} aria-hidden />
                    以此套用生成
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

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
              <button className="btn btn-danger" onClick={() => { dispatch({ type: "removeCase", id: confirmDelete }); setConfirmDelete(null); notify("已删除"); }}>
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
