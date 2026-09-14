import type { Note, PerformanceRecord } from "./types";
import { interactionCount } from "./metrics";

export interface AdviceItem {
  kind: "positive" | "warning" | "suggestion";
  text: string;
}

interface Aggregated {
  title: string;
  view: number;
  like: number;
  favorite: number;
  interaction: number;
}

function aggregate(
  records: PerformanceRecord[],
  notes: Note[],
): Aggregated[] {
  const map = new Map<string, Aggregated>();
  for (const r of records) {
    const n = notes.find((x) => x.id === r.noteId);
    const cur =
      map.get(r.noteId) ??
      ({
        title: n?.selectedTitle ?? "（已删除）",
        view: 0,
        like: 0,
        favorite: 0,
        interaction: 0,
      } satisfies Aggregated);
    cur.view += r.viewCount;
    cur.like += r.likeCount;
    cur.favorite += r.favoriteCount;
    cur.interaction += interactionCount(r);
    map.set(r.noteId, cur);
  }
  return [...map.values()];
}

/**
 * 基于复盘数据的确定性建议（非 AI，规则可解释）。
 * 高级复盘建议：Pro 解锁。
 */
export function generateAdvice(
  records: PerformanceRecord[],
  notes: Note[],
): AdviceItem[] {
  if (records.length === 0) return [];
  const items = aggregate(records, notes);
  if (items.length === 0) return [];
  const advice: AdviceItem[] = [];

  const byInteraction = [...items].sort(
    (a, b) => b.interaction - a.interaction,
  );
  const best = byInteraction[0];
  const worst = byInteraction[byInteraction.length - 1];

  if (best.interaction > 0) {
    advice.push({
      kind: "positive",
      text: `「${best.title}」互动最高（${best.interaction}），可复刻它的选题与结构，做成系列内容。`,
    });
  }

  if (items.length >= 2 && worst.interaction < best.interaction) {
    advice.push({
      kind: "warning",
      text: `「${worst.title}」互动最低（${worst.interaction}），建议暂停该方向，或换一种结构重试一次。`,
    });
  }

  const favSorted = [...items].sort(
    (a, b) =>
      (b.view > 0 ? b.favorite / b.view : 0) -
      (a.view > 0 ? a.favorite / a.view : 0),
  );
  const topFav = favSorted[0];
  if (topFav.view > 0 && topFav.favorite / topFav.view >= 0.05) {
    advice.push({
      kind: "positive",
      text: `收藏率最高的是「${topFav.title}」（${((topFav.favorite / topFav.view) * 100).toFixed(1)}%），说明工具型/清单型内容更受青睐，下一轮多产出可收藏内容。`,
    });
  }

  const totalView = items.reduce((s, i) => s + i.view, 0);
  const totalFav = items.reduce((s, i) => s + i.favorite, 0);
  const avgRate = totalView > 0 ? totalFav / totalView : 0;
  if (items.length >= 2) {
    if (avgRate >= 0.05) {
      advice.push({
        kind: "positive",
        text: `整体收藏率 ${(avgRate * 100).toFixed(1)}%，高于 5%，说明内容具备「下次要用」的价值，方向正确。`,
      });
    } else {
      advice.push({
        kind: "suggestion",
        text: `整体收藏率偏低（${(avgRate * 100).toFixed(1)}%），建议增加清单、教程等可收藏内容，减少纯观点内容。`,
      });
    }
  }

  advice.push({
    kind: "suggestion",
    text: "下一轮：沿用表现最好的结构类型，换 3 个新选题做小样本测试，用数据淘汰无效方向。",
  });

  return advice;
}
