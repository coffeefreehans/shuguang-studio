import { useMemo, useState } from "react";
import { BarChart3, Bookmark, Heart, Send, Sparkles, Trash2 } from "lucide-react";
import { useStore } from "../store/store";
import { hasCapability } from "../domain/entitlements";
import { formatRate, interactionCount, summarize } from "../domain/metrics";
import { generateAdvice } from "../domain/review";
import { uid } from "../domain/generator";
import type { ContentGoal, Note, PerformanceRecord } from "../domain/types";
import { EmptyState, formatTime, StatCard } from "./ui";
import { computeInsights } from "../domain/xhs/insights";
import { InsightsSection } from "./InsightsSection";
import { ReviewSyncBanner } from "./AutoSyncCard";

const EMPTY_FORM = {
  viewCount: "",
  likeCount: "",
  favoriteCount: "",
  commentCount: "",
  shareCount: "",
  followerGrowth: "",
};

export function ReviewPage({
  onUpgrade,
  notify,
  onGenerate,
  presetNoteId,
  onNavigate,
}: {
  onUpgrade: () => void;
  notify: (msg: string) => void;
  onGenerate: (preset: { goal?: ContentGoal; caseId?: string }) => void;
  /** 从发布中心「复盘」跳入时预选的笔记 id */
  presetNoteId?: string;
  onNavigate: (page: "settings") => void;
}) {
  const { state, dispatch } = useStore();
  const { notes, records, plan } = state;

  const published = notes.filter((n) => n.status === "published");
  const [targetId, setTargetId] = useState<string>(presetNoteId ?? "");
  const [manualOpen, setManualOpen] = useState(Boolean(presetNoteId));
  const [form, setForm] = useState(EMPTY_FORM);

  const canAdvanced = hasCapability(plan, "review.advanced");

  const summary = useMemo(() => summarize(records), [records]);

  const advice = useMemo(
    () => (canAdvanced ? generateAdvice(records, notes) : []),
    [canAdvanced, records, notes],
  );

  const leaderboard = useMemo(() => {
    const map = new Map<
      string,
      { noteId: string; title: string; view: number; interaction: number; favorite: number }
    >();
    for (const r of records) {
      const n = notes.find((x) => x.id === r.noteId);
      const cur =
        map.get(r.noteId) ?? {
          noteId: r.noteId,
          title: n?.selectedTitle ?? "（已删除）",
          view: 0,
          interaction: 0,
          favorite: 0,
        };
      cur.view += r.viewCount;
      cur.interaction += interactionCount(r);
      cur.favorite += r.favoriteCount;
      map.set(r.noteId, cur);
    }
    return [...map.values()].sort((a, b) => b.interaction - a.interaction);
  }, [records, notes]);

  const bestNote = notes.find((n) => n.id === leaderboard[0]?.noteId);

  const insights = useMemo(() => computeInsights(notes, records), [notes, records]);

  function num(v: string): number {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  function submit() {
    if (!targetId) {
      notify("请先选择一篇已发布内容");
      return;
    }
    const record: PerformanceRecord = {
      id: uid(),
      noteId: targetId,
      viewCount: num(form.viewCount),
      likeCount: num(form.likeCount),
      favoriteCount: num(form.favoriteCount),
      commentCount: num(form.commentCount),
      shareCount: num(form.shareCount),
      followerGrowth: num(form.followerGrowth),
      note: "",
      recordedAt: Date.now(),
    };
    dispatch({ type: "addRecord", record });
    setForm(EMPTY_FORM);
    notify("复盘数据已保存");
  }

  const targetNote: Note | null = notes.find((n) => n.id === targetId) ?? null;

  return (
    <div>
      <ReviewSyncBanner notify={notify} onNavigate={onNavigate} />
      <div className="page-head">
        <div>
          <h1 className="page-title">数据复盘</h1>
          <p className="page-desc">手动回填发布数据，观察互动与转化指标。</p>
        </div>
      </div>

      <div className="grid grid-4">
        <StatCard
          label="总互动数"
          value={summary.interactionCount}
          sub="赞+藏+评+转综合互动"
          icon={<Send size={18} />}
          colorVariant="coral"
        />
        <StatCard
          label="总曝光量"
          value={summary.viewCount}
          sub="已发布笔记累计阅读"
          icon={<BarChart3 size={18} />}
          colorVariant="indigo"
        />
        <StatCard
          label="点赞率"
          value={formatRate(summary.likeRate)}
          sub="赞阅比表现"
          icon={<Heart size={18} />}
          colorVariant="amber"
        />
        <StatCard
          label="收藏率"
          value={formatRate(summary.favoriteRate)}
          sub="高价值干货收藏比"
          icon={<Bookmark size={18} />}
          colorVariant="emerald"
        />
      </div>

      {insights.hasData && <InsightsSection insights={insights} />}

      {leaderboard.length > 0 && (
        <div className="card card-pad mt16">
          <div className="row-between">
            <h2 className="card-title mb0">我的内容排行</h2>
            <span className="badge badge-green">基于你回填的真实数据</span>
          </div>
          <div className="list mt12">
            {leaderboard.map((row, i) => (
              <div className="list-item" key={row.noteId}>
                <div
                  className="strong"
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    background: i === 0 ? "var(--accent)" : "var(--surface-2)",
                    color: i === 0 ? "#fff" : "var(--text-2)",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 12,
                    flexShrink: 0,
                  }}
                >
                  {i + 1}
                </div>
                <div className="list-item-main">
                  <div className="list-item-title">{row.title}</div>
                  <div className="list-item-meta">
                    曝光 {row.view || "—"} · 互动 {row.interaction} · 收藏率{" "}
                    {formatRate(row.view > 0 ? row.favorite / row.view : null)}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {bestNote && (
            <button
              className="btn btn-primary btn-block mt12"
              onClick={() =>
                onGenerate({
                  goal: bestNote.goal,
                  caseId: bestNote.caseId,
                })
              }
            >
              <Sparkles size={16} aria-hidden />
              基于表现最好的一篇，生成下一轮
            </button>
          )}
        </div>
      )}

      <div className="card card-pad mt16">
        <button
          className="row-between"
          style={{ width: "100%", background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}
          onClick={() => setManualOpen(!manualOpen)}
          aria-expanded={manualOpen}
        >
          <span className="strong" style={{ fontSize: 14 }}>
            手动补录（自动同步没覆盖到的旧笔记）
          </span>
          <span className="muted" style={{ fontSize: 12 }}>{manualOpen ? "收起 ▲" : "展开 ▼"}</span>
        </button>
        {manualOpen && (published.length === 0 ? (
          <p className="muted mt12" style={{ fontSize: 13 }}>还没有已发布内容。请先在发布中心标记发布。</p>
        ) : (
          <div className="mt12">
              <div className="field">
                <label htmlFor="note-select">选择内容</label>
                <select
                  id="note-select"
                  className="select"
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                >
                  <option value="">请选择</option>
                  {published.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.selectedTitle}
                    </option>
                  ))}
                </select>
              </div>
              {targetNote && (
                <div className="grid grid-2">
                  <div className="field">
                    <label htmlFor="view">曝光</label>
                    <input
                      id="view"
                      className="input"
                      inputMode="numeric"
                      value={form.viewCount}
                      onChange={(e) => setForm({ ...form, viewCount: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="like">点赞</label>
                    <input
                      id="like"
                      className="input"
                      inputMode="numeric"
                      value={form.likeCount}
                      onChange={(e) => setForm({ ...form, likeCount: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="fav">收藏</label>
                    <input
                      id="fav"
                      className="input"
                      inputMode="numeric"
                      value={form.favoriteCount}
                      onChange={(e) => setForm({ ...form, favoriteCount: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="cmt">评论</label>
                    <input
                      id="cmt"
                      className="input"
                      inputMode="numeric"
                      value={form.commentCount}
                      onChange={(e) => setForm({ ...form, commentCount: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="share">分享</label>
                    <input
                      id="share"
                      className="input"
                      inputMode="numeric"
                      value={form.shareCount}
                      onChange={(e) => setForm({ ...form, shareCount: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="growth">涨粉</label>
                    <input
                      id="growth"
                      className="input"
                      inputMode="numeric"
                      value={form.followerGrowth}
                      onChange={(e) => setForm({ ...form, followerGrowth: e.target.value })}
                    />
                  </div>
                </div>
              )}
            <button className="btn btn-primary" onClick={submit} disabled={!targetId}>
              保存复盘
            </button>
          </div>
        ))}
      </div>

      <div className="card card-pad mt16">
        <div className="row-between">
          <h2 className="card-title mb0">优化建议</h2>
            {!canAdvanced && <span className="badge badge-amber">Pro</span>}
          </div>
          {canAdvanced ? (
            advice.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>
                回填至少一条复盘数据后，这里会生成下一轮优化建议。
              </p>
            ) : (
              <div className="list mt8">
                {advice.map((a, i) => (
                  <div
                    key={i}
                    className="list-item"
                    style={{
                      borderLeft:
                        a.kind === "positive"
                          ? "3px solid var(--success)"
                          : a.kind === "warning"
                            ? "3px solid var(--warning)"
                            : "3px solid var(--border-strong)",
                    }}
                  >
                    <div className="list-item-main" style={{ fontSize: 13 }}>
                      {a.text}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
          <div>
            <p className="muted" style={{ fontSize: 13 }}>
              根据历史数据生成下一轮选题与改写建议。
            </p>
            <button className="btn btn-sm mt8" onClick={onUpgrade}>
              升级解锁
            </button>
          </div>
        )}
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">复盘记录</h2>
        {records.length === 0 ? (
          <EmptyState
            icon={<BarChart3 size={24} aria-hidden />}
            title="还没有复盘记录"
            hint="发布后回填数据，形成自己的运营闭环。"
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>内容</th>
                  <th>曝光</th>
                  <th>互动</th>
                  <th>点赞率</th>
                  <th>收藏率</th>
                  <th>时间</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => {
                  const n = notes.find((x) => x.id === r.noteId);
                  const total = interactionCount(r);
                  return (
                    <tr key={r.id}>
                      <td style={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {n?.selectedTitle ?? "（已删除）"}
                      </td>
                      <td>{r.viewCount || "—"}</td>
                      <td>{total}</td>
                      <td>{formatRate(r.viewCount > 0 ? r.likeCount / r.viewCount : null)}</td>
                      <td>{formatRate(r.viewCount > 0 ? r.favoriteCount / r.viewCount : null)}</td>
                      <td>{formatTime(r.recordedAt)}</td>
                      <td>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => dispatch({ type: "removeRecord", id: r.id })}
                          aria-label="删除记录"
                        >
                          <Trash2 size={14} aria-hidden />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
