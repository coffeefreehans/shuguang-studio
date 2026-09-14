import { useMemo, useState } from "react";
import { BookOpen, Copy, ExternalLink, Flame, Plus, Search, Sparkles, Trash2, TrendingUp, X } from "lucide-react";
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
  const [activeTab, setActiveTab] = useState<"all" | "hot" | "builtin">("all");
  void activeTab;
  void setActiveTab;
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
      if (sourceFilter === "hot" && c.builtin) return false;
      if (sourceFilter === "custom" && c.builtin) return false;
      if (goalFilter !== "all" && !c.goals.includes(goalFilter)) return false;
      if (term) {
        const hay = `${c.name} ${c.description} ${c.exampleTitle} ${c.track}`.toLowerCase();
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
      <div className="page-head">
        <div>
          <h1 className="page-title">案例库</h1>
          <p className="page-desc">
            爆款不是抄标题，是套文案骨架：开头钩子 + 正文推进 + 写法技巧 + 爆款逻辑。生成时选一个直接套用。
          </p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={() => onNavigate("ranking")}>
            <TrendingUp size={16} aria-hidden />
            去热榜 AI 拆解
          </button>
          <button className="btn btn-primary" onClick={openNew}>
            <Plus size={16} aria-hidden />
            新建案例
          </button>
        </div>
      </div>

      {recommended && (
        <div
          className="card card-pad"
          style={{ borderColor: "var(--accent)", background: "var(--accent-soft)" }}
        >
          <div className="row-between wrap" style={{ gap: 8 }}>
            <div style={{ fontSize: 13 }}>
              <span className="strong">你的爆款结构：</span>
              你已用「{recommended.name}」写过 {recommended.usedCount} 篇，平均互动 {recommended.avgInteraction}。
            </div>
            <button className="btn btn-sm btn-primary" onClick={() => useForGenerate(recommended)}>
              <Sparkles size={14} aria-hidden />
              再写一篇
            </button>
          </div>
        </div>
      )}

      <div className="card card-pad">
        <div className="row wrap" style={{ gap: 10 }}>
          <div className="row" style={{ flex: 1, minWidth: 200 }}>
            <Search size={16} style={{ color: "var(--text-3)" }} aria-hidden />
            <input
              className="input"
              style={{ maxWidth: 260 }}
              placeholder="搜索案例名、示例标题、赛道"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="搜索案例"
            />
          </div>
          <select
            className="select"
            style={{ maxWidth: 130 }}
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
            aria-label="案例来源"
          >
            <option value="all">全部来源</option>
            <option value="builtin">经典骨架</option>
            <option value="hot">热榜拆解</option>
            <option value="custom">我的自定义</option>
          </select>
          <select
            className="select"
            style={{ maxWidth: 130 }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="排序方式"
          >
            <option value="heat">按综合热度</option>
            <option value="used">按我的使用次数</option>
            <option value="interaction">按复盘互动</option>
          </select>
        </div>
        <div className="pill-group mt8">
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
      </div>

      <div className="mt16">
        {filteredCases.length === 0 && (
          <div className="empty">
            <BookOpen size={24} className="empty-icon" aria-hidden />
            <div className="strong">没有匹配的案例</div>
            <div className="mt8">换个关键词或清除筛选试试</div>
          </div>
        )}
        {filteredCases.map((c) => (
          <div className="card card-pad mb16" key={c.id}>
            <div className="row-between wrap">
              <div>
                <h2 className="card-title mb0" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  {c.name}
                  {c.builtin ? (
                    <span className="badge">经典骨架</span>
                  ) : c.sourceTitle ? (
                    <span className="badge badge-green">来自热榜拆解</span>
                  ) : (
                    <span className="badge badge-amber">我的自定义</span>
                  )}
                  <span
                    className="badge badge-red"
                    style={{ display: "inline-flex", alignItems: "center", gap: 3 }}
                    title="综合热榜来源与你的复盘表现计算"
                  >
                    <Flame size={12} aria-hidden />
                    热度 {c.dynamicHeat}
                  </span>
                </h2>
                <div className="muted mt4" style={{ fontSize: 13 }}>
                  {c.description}
                </div>
              </div>
              <div className="row wrap mt8">
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => useForGenerate(c)}
                >
                  <Sparkles size={14} aria-hidden />
                  套用此案例生成
                </button>
                <button className="btn btn-sm" onClick={() => duplicate(c)}>
                  <Copy size={14} aria-hidden />
                  复制
                </button>
                {!c.builtin && (
                  <>
                    <button className="btn btn-sm" onClick={() => openEdit(c)}>
                      编辑
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => setConfirmDelete(c.id)}
                    >
                      <Trash2 size={14} aria-hidden />
                      删除
                    </button>
                  </>
                )}
              </div>
            </div>

            {c.sourceTitle && (
              <div
                className="mt8 row-between"
                style={{
                  background: "var(--surface-2)",
                  padding: "6px 12px",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              >
                <span className="muted">
                  来源参考：<span className="strong">{c.sourceTitle}</span>
                  {c.sourceAuthor ? ` (@${c.sourceAuthor})` : ""}
                </span>
                {c.sourceUrl && (
                  <a
                    href={c.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "var(--accent)", display: "inline-flex", alignItems: "center", gap: 2 }}
                  >
                    原文链接 <ExternalLink size={12} aria-hidden />
                  </a>
                )}
              </div>
            )}

            <div className="mt8" style={{ fontSize: 13 }}>
              <div>
                <span className="muted">示例：</span>
                {c.exampleTitle}
                <span className="muted" style={{ marginLeft: 8 }}>
                  （{c.track}）
                </span>
              </div>
              <div className="row wrap mt8" style={{ gap: 6 }}>
                {c.goals.map((g) => (
                  <span key={g} className="badge">{g}</span>
                ))}
              </div>
            </div>

            {expandedIds.has(c.id) && (
              <div className="mt12" style={{ fontSize: 13 }}>
                <div>
                  <span className="strong">黄金 3 秒钩子：</span>
                  {c.hook}
                </div>
                <div className="mt8 strong">正文段落骨架：</div>
                <div className="muted" style={{ paddingLeft: 12 }}>
                  {c.outline.map((o) => (
                    <div key={o}>{o.replace(/^·\s*/, "→ ")}</div>
                  ))}
                </div>
                <div className="mt8">
                  <span className="strong">写法要点：</span>
                  {c.writingTips}
                </div>
                <div className="mt8">
                  <span className="strong" style={{ color: "var(--success)" }}>
                    为什么能爆：
                  </span>
                  {c.why}
                </div>
              </div>
            )}

            <div className="row-between mt12 wrap" style={{ gap: 8 }}>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => toggleExpanded(c.id)}
                aria-expanded={expandedIds.has(c.id)}
              >
                {expandedIds.has(c.id) ? "收起骨架" : "查看完整骨架"}
              </button>
              {c.usedCount > 0 && (
                <span className="strong" style={{ color: "var(--accent)", fontSize: 12 }}>
                  你已用过 {c.usedCount} 次 · 平均互动 {c.avgInteraction}
                </span>
              )}
            </div>
          </div>
        ))}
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
