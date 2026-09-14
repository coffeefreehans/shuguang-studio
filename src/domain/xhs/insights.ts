/**
 * 数据洞察：把回填的笔记数据聚合成趋势、话题与发布时机三个视角。
 * 纯函数、确定性，供数据复盘页渲染。
 */
import type { Note, PerformanceRecord } from "../types";
import { interactionCount } from "../metrics";

export interface TrendPoint {
  /** 当天 0 点时间戳 */
  day: number;
  views: number;
  likes: number;
  interactions: number;
}

export interface TagInsight {
  tag: string;
  /** 使用该话题的已回填笔记数 */
  count: number;
  /** 平均点赞率（0-1） */
  avgLikeRate: number;
  /** 平均互动量 */
  avgInteractions: number;
}

export interface TimingInsight {
  weekday: string;
  count: number;
  avgLikeRate: number;
}

export interface NoteInsight {
  noteId: string;
  title: string;
  likeRate: number;
  interactionRate: number;
  interactions: number;
}

export interface InsightsReport {
  hasData: boolean;
  /** 按天累计的互动趋势 */
  trend: TrendPoint[];
  /** 话题表现（按平均点赞率降序） */
  topTags: TagInsight[];
  /** 发布星期表现 */
  timing: TimingInsight[];
  /** 表现最好的笔记（互动率降序，最多 5） */
  topNotes: NoteInsight[];
  /** 一句话总结 */
  summary: string;
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function dayStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function computeInsights(notes: Note[], records: PerformanceRecord[]): InsightsReport {
  const empty: InsightsReport = {
    hasData: false,
    trend: [],
    topTags: [],
    timing: [],
    topNotes: [],
    summary: "回填发布数据后，这里会给出互动趋势、话题表现与最佳发布时机。",
  };
  if (records.length === 0) return empty;

  // ---- 趋势：所有回填记录按天累计（每次回填都是一个观测点）----
  const byDay = new Map<number, TrendPoint>();
  for (const r of [...records].sort((a, b) => a.recordedAt - b.recordedAt)) {
    const day = dayStart(r.recordedAt);
    const point = byDay.get(day) ?? { day, views: 0, likes: 0, interactions: 0 };
    point.views += r.viewCount;
    point.likes += r.likeCount;
    point.interactions += interactionCount(r);
    byDay.set(day, point);
  }
  const trend = [...byDay.values()].sort((a, b) => a.day - b.day);

  // ---- 笔记级指标（取该笔记最新一条记录）----
  const latestByNote = new Map<string, PerformanceRecord>();
  for (const r of records) {
    const cur = latestByNote.get(r.noteId);
    if (!cur || r.recordedAt >= cur.recordedAt) latestByNote.set(r.noteId, r);
  }
  const noteMetrics = new Map<string, { likeRate: number; interactionRate: number; interactions: number }>();
  for (const [noteId, r] of latestByNote) {
    const views = Math.max(1, r.viewCount);
    noteMetrics.set(noteId, {
      likeRate: r.likeCount / views,
      interactionRate: interactionCount(r) / views,
      interactions: interactionCount(r),
    });
  }

  // ---- 话题表现 ----
  const tagAgg = new Map<string, { count: number; likeRateSum: number; interactionsSum: number }>();
  for (const note of notes) {
    const m = noteMetrics.get(note.id);
    if (!m) continue;
    for (const tag of note.tags) {
      const agg = tagAgg.get(tag) ?? { count: 0, likeRateSum: 0, interactionsSum: 0 };
      agg.count += 1;
      agg.likeRateSum += m.likeRate;
      agg.interactionsSum += m.interactions;
      tagAgg.set(tag, agg);
    }
  }
  const topTags: TagInsight[] = [...tagAgg.entries()]
    .map(([tag, a]) => ({
      tag,
      count: a.count,
      avgLikeRate: a.likeRateSum / a.count,
      avgInteractions: Math.round(a.interactionsSum / a.count),
    }))
    .sort((x, y) => y.avgLikeRate - x.avgLikeRate || y.count - x.count)
    .slice(0, 6);

  // ---- 发布星期表现 ----
  const wdAgg = new Map<number, { count: number; likeRateSum: number }>();
  for (const note of notes) {
    const m = noteMetrics.get(note.id);
    if (!m) continue;
    const wd = new Date(note.createdAt).getDay();
    const agg = wdAgg.get(wd) ?? { count: 0, likeRateSum: 0 };
    agg.count += 1;
    agg.likeRateSum += m.likeRate;
    wdAgg.set(wd, agg);
  }
  const timing: TimingInsight[] = [...wdAgg.entries()]
    .map(([wd, a]) => ({
      weekday: WEEKDAYS[wd],
      count: a.count,
      avgLikeRate: a.likeRateSum / a.count,
    }))
    .sort((x, y) => y.avgLikeRate - x.avgLikeRate);

  // ---- Top 笔记 ----
  const topNotes: NoteInsight[] = notes
    .filter((n) => noteMetrics.has(n.id))
    .map((n) => {
      const m = noteMetrics.get(n.id)!;
      return {
        noteId: n.id,
        title: n.selectedTitle || n.topicTitle,
        likeRate: m.likeRate,
        interactionRate: m.interactionRate,
        interactions: m.interactions,
      };
    })
    .sort((a, b) => b.interactionRate - a.interactionRate)
    .slice(0, 5);

  const bestTag = topTags[0];
  const bestDay = timing[0];
  const parts: string[] = [];
  if (bestTag) parts.push(`「${bestTag.tag}」话题表现最好（平均点赞率 ${(bestTag.avgLikeRate * 100).toFixed(1)}%）`);
  if (bestDay && bestDay.count >= 2) parts.push(`${bestDay.weekday}发布的笔记互动更高`);
  if (trend.length >= 2) {
    const growth = trend[trend.length - 1].interactions - trend[0].interactions;
    parts.push(growth >= 0 ? `累计互动呈上升趋势（+${growth}）` : `近期互动回落（${growth}），需要新内容接档`);
  }

  return {
    hasData: true,
    trend,
    topTags,
    timing,
    topNotes,
    summary: parts.length ? `${parts.join("；")}。` : "数据还太少，继续回填后会有更完整的洞察。",
  };
}
