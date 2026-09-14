/** 发布中心：质量门禁卡片 + 内容日历（含营销节点）。 */
import { useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, ShieldCheck, TriangleAlert, X, XCircle } from "lucide-react";
import { useStore } from "../store/store";
import type { Note } from "../domain/types";
import { runQualityGate, type GateReport, type GateStatus } from "../domain/xhs/qualityGate";
import { FESTIVALS } from "../domain/xhs/festivals";

const GATE_ICON: Record<GateStatus, typeof CheckCircle2> = {
  pass: CheckCircle2,
  warn: TriangleAlert,
  fail: XCircle,
};

const GATE_COLOR: Record<GateStatus, string> = {
  pass: "var(--success)",
  warn: "var(--warning)",
  fail: "var(--danger)",
};

export function QualityGateCard({ note }: { note: Note }) {
  const report: GateReport = useMemo(() => runQualityGate(note), [note]);
  if (report.level === "pass" && report.items.every((i) => i.status === "pass")) {
    return (
      <div
        className="row"
        style={{ gap: 8, fontSize: 13, color: "var(--success)", margin: "8px 0 12px" }}
      >
        <ShieldCheck size={16} aria-hidden />
        质量门禁全部通过：{report.summary}
      </div>
    );
  }
  return (
    <div
      className="mt12"
      style={{ border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "12px 14px", marginBottom: 12 }}
    >
      <div className="row-between" style={{ marginBottom: 8 }}>
        <span className="strong" style={{ fontSize: 13 }}>
          <ShieldCheck size={14} aria-hidden style={{ verticalAlign: -2, marginRight: 4 }} />
          发布质量门禁
        </span>
        <span
          className={`badge ${report.level === "fail" ? "badge-red" : report.level === "warn" ? "badge-amber" : "badge-green"}`}
        >
          {report.summary}
        </span>
      </div>
      <div className="stack-12">
        {report.items.map((item) => {
          const Icon = GATE_ICON[item.status];
          return (
            <div className="row" key={item.key} style={{ gap: 8, fontSize: 13, alignItems: "flex-start" }}>
              <Icon size={15} style={{ color: GATE_COLOR[item.status], flexShrink: 0, marginTop: 2 }} aria-hidden />
              <span>
                <span className="strong">{item.label}：</span>
                {item.detail}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export function CalendarCard() {
  const { state, dispatch } = useStore();
  const [offset, setOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [pickNoteId, setPickNoteId] = useState("");
  /** 排期发布时间（每次打开日期弹窗重置回默认 19:00） */
  const [scheduleTime, setScheduleTime] = useState("19:00");

  function scheduleNote(noteId: string, day: number) {
    const note = state.notes.find((n) => n.id === noteId);
    if (!note) return;
    const time = /^\d{2}:\d{2}$/.test(scheduleTime) ? scheduleTime : "19:00";
    const dateStr = `${view.year}-${String(view.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}T${time}`;
    const existing = state.packages[noteId];
    dispatch({
      type: "setPackage",
      pkg: {
        noteId,
        status: existing?.status ?? "pending",
        scheduledAt: dateStr,
        publishedAt: existing?.publishedAt ?? null,
        publishLink: existing?.publishLink ?? "",
        checklist: existing?.checklist ?? [],
      },
    });
    setSelectedDay(null);
    setPickNoteId("");
  }

  function unschedule(noteId: string) {
    const existing = state.packages[noteId];
    if (!existing) return;
    dispatch({ type: "setPackage", pkg: { ...existing, scheduledAt: null } });
  }

  const view = useMemo(() => {
    const base = new Date();
    base.setDate(1);
    base.setMonth(base.getMonth() + offset);
    const year = base.getFullYear();
    const month = base.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // 当月发布安排：排期/已发布时间落在该日的笔记
    const byDay = new Map<
      number,
      { title: string; kind: "scheduled" | "published"; scheduledAt: string }
    >();
    for (const pkg of Object.values(state.packages)) {
      const note = state.notes.find((n) => n.id === pkg.noteId);
      if (!note) continue;
      if (pkg.scheduledAt) {
        const d = new Date(pkg.scheduledAt);
        if (d.getFullYear() === year && d.getMonth() === month) {
          byDay.set(d.getDate(), {
            title: note.selectedTitle,
            kind: "scheduled",
            scheduledAt: pkg.scheduledAt,
          });
        }
      }
      if (pkg.publishedAt) {
        const d = new Date(pkg.publishedAt);
        if (d.getFullYear() === year && d.getMonth() === month && !byDay.has(d.getDate())) {
          byDay.set(d.getDate(), {
            title: note.selectedTitle,
            kind: "published",
            scheduledAt: pkg.scheduledAt ?? "",
          });
        }
      }
    }

    const festivalByDay = new Map<number, string>();
    for (const f of FESTIVALS.filter((f) => f.month === month + 1)) {
      festivalByDay.set(f.day, f.name);
    }

    return { year, month, firstWeekday, daysInMonth, byDay, festivalByDay };
  }, [state.packages, state.notes, offset]);

  // 当天条目（供弹窗用）：按 noteId 列出
  const dayItems = useMemo(() => {
    if (selectedDay == null) return [];
    const prefix = `${view.year}-${String(view.month + 1).padStart(2, "0")}-${String(selectedDay).padStart(2, "0")}`;
    return Object.values(state.packages)
      .filter((pkg) => (pkg.scheduledAt ?? "").startsWith(prefix))
      .map((pkg) => ({
        noteId: pkg.noteId,
        title: state.notes.find((n) => n.id === pkg.noteId)?.selectedTitle ?? pkg.noteId,
        scheduledAt: pkg.scheduledAt ?? "",
      }));
  }, [selectedDay, state.packages, state.notes, view]);


  const monthName = `${view.year} 年 ${view.month + 1} 月`;

  return (
    <div className="card card-pad">
      <div className="row-between wrap" style={{ gap: 8 }}>
        <h2 className="card-title mb0">
          <CalendarDays size={16} aria-hidden style={{ verticalAlign: -3, marginRight: 6 }} />
          内容日历 · {monthName}
        </h2>
        <div className="pill-group">
          <button className="pill" onClick={() => setOffset(offset - 1)} aria-label="上个月">
            ←
          </button>
          <button className="pill" onClick={() => setOffset(0)}>今月</button>
          <button className="pill" onClick={() => setOffset(offset + 1)} aria-label="下个月">
            →
          </button>
        </div>
      </div>

      <div
        className="mt12"
        style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, fontSize: 12 }}
      >
        {WEEKDAYS.map((w) => (
          <div key={w} className="muted" style={{ textAlign: "center", padding: "4px 0" }}>
            {w}
          </div>
        ))}
        {Array.from({ length: view.firstWeekday }).map((_, i) => (
          <div key={`pad-${i}`} />
        ))}
        {Array.from({ length: view.daysInMonth }, (_, i) => i + 1).map((day) => {
          const item = view.byDay.get(day);
          const festival = view.festivalByDay.get(day);
          const isToday =
            offset === 0 && new Date().getDate() === day;
          return (
            <div
              key={day}
              onClick={() => {
                setSelectedDay(day);
                setScheduleTime("19:00");
              }}
              title={
                festival
                  ? `${festival}（营销节点，提前 3-5 天备稿）`
                  : item
                    ? `${item.kind === "scheduled" ? "排期" : "已发布"} ${item.scheduledAt.replace("T", " ")} · ${item.title}`
                    : undefined
              }
              style={{
                minHeight: 52,
                border: isToday ? "1.5px solid var(--accent)" : "1px solid var(--border)",
                borderRadius: 8,
                padding: "4px 6px",
                background: festival ? "var(--accent-soft)" : item ? "var(--surface-2)" : "transparent",
                cursor: "pointer",
                overflow: "hidden",
              }}
            >
              <div style={{ fontWeight: isToday || festival ? 700 : 400 }}>
                {day}
                {festival && (
                  <span style={{ color: "var(--accent)", marginLeft: 3, fontSize: 10 }}>{festival}</span>
                )}
              </div>
              {item && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 3,
                    fontSize: 10,
                    lineHeight: 1.3,
                    color: item.kind === "scheduled" ? "var(--accent-strong)" : "var(--text-3)",
                    whiteSpace: "nowrap",
                    textOverflow: "ellipsis",
                    overflow: "hidden",
                  }}
                >
                  <span aria-hidden>{item.kind === "scheduled" ? "📅" : "✅"}</span>
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {item.title}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="muted mt8" style={{ fontSize: 12 }}>
        点击任意日期可直接排期或取消排期；红底为营销节点（建议提前 3-5 天备稿）。
      </p>

      {selectedDay != null && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setSelectedDay(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-head">
              <h2 className="modal-title">
                {view.month + 1} 月 {selectedDay} 日
                {view.festivalByDay.get(selectedDay) ? ` · ${view.festivalByDay.get(selectedDay)}` : ""}
              </h2>
              <button className="modal-close" onClick={() => setSelectedDay(null)} aria-label="关闭">
                <X size={18} aria-hidden />
              </button>
            </div>

            {dayItems.length > 0 && (
              <div className="list mb16">
                {dayItems.map((it) => (
                  <div className="list-item" key={it.noteId}>
                    <div className="list-item-main">
                      <div className="list-item-title">{it.title}</div>
                      <div className="list-item-meta">{it.scheduledAt.replace("T", " ")}</div>
                    </div>
                    <button className="btn btn-sm" onClick={() => unschedule(it.noteId)}>
                      取消排期
                    </button>
                  </div>
                ))}
              </div>
            )}

            {(() => {
              // 只能排「已写完、未发布、未排期」的笔记——排期是发布计划，不是标记动作
              const schedulable = state.notes.filter(
                (n) =>
                  n.status !== "published" &&
                  !(state.packages[n.id]?.scheduledAt) &&
                  !(state.packages[n.id]?.status === "published"),
              );
              if (schedulable.length === 0) {
                return (
                  <p className="muted" style={{ fontSize: 13 }}>
                    没有可排期的笔记。排期针对「写完待发」的内容：先去 AI 工作台生成并保存笔记，再到这里规划发布日期。
                  </p>
                );
              }
              return (
                <>
                  <div className="field">
                    <label htmlFor="cal-note">选择写好的笔记</label>
                    <select id="cal-note" className="select" value={pickNoteId} onChange={(e) => setPickNoteId(e.target.value)}>
                      <option value="">选择一篇…</option>
                      {schedulable.map((n) => (
                        <option key={n.id} value={n.id}>
                          [{n.status === "ready" ? "待发布" : "草稿"}] {n.selectedTitle || n.topicTitle}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="cal-time">发布时间</label>
                    <input
                      id="cal-time"
                      className="input"
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                    />
                  </div>
                  <button
                    className="btn btn-primary btn-block"
                    disabled={!pickNoteId}
                    onClick={() => scheduleNote(pickNoteId, selectedDay)}
                  >
                    加入这天排期
                  </button>
                  <p className="muted mt8" style={{ fontSize: 12 }}>
                    到这天，发布中心会把这篇置顶提醒你复制发布（半自动，不会代发）。
                  </p>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
