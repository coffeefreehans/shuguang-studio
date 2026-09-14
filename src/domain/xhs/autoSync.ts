/**
 * 自动复盘匹配：创作者中心抓回的笔记数据 ↔ 本站内容库笔记。
 * 匹配策略：标题精确 → 标题包含 → 前缀（复制发布时标题一致是常态）。
 */
import type { Note } from "../types";

export interface CreatorNoteStats {
  noteId: string;
  title: string;
  views: number;
  likes: number;
  favorites: number;
  comments: number;
  shares: number;
  publishedLabel: string;
}

export interface MatchResult {
  note: Note;
  stats: CreatorNoteStats;
}

/** 未匹配上的创作者笔记（提示用户统一标题或手动处理）。 */
export function matchCreatorNotes(
  localNotes: Note[],
  creatorNotes: CreatorNoteStats[],
): { matched: MatchResult[]; unmatched: CreatorNoteStats[] } {
  const matched: MatchResult[] = [];
  const unmatched: CreatorNoteStats[] = [];
  const used = new Set<string>();

  for (const cn of creatorNotes) {
    const cTitle = cn.title.trim();
    let target: Note | undefined;

    // 1) 精确
    target = localNotes.find((n) => !used.has(n.id) && n.selectedTitle.trim() === cTitle);
    // 2) 包含（复制时可能补了话题后缀）
    if (!target) {
      target = localNotes.find(
        (n) => !used.has(n.id) && (n.selectedTitle.includes(cTitle) || cTitle.includes(n.selectedTitle.trim())),
      );
    }
    // 3) 前 10 字前缀
    if (!target && cTitle.length >= 10) {
      const prefix = cTitle.slice(0, 10);
      target = localNotes.find((n) => !used.has(n.id) && n.selectedTitle.trim().startsWith(prefix));
    }

    if (target) {
      used.add(target.id);
      matched.push({ note: target, stats: cn });
    } else {
      unmatched.push(cn);
    }
  }
  return { matched, unmatched };
}

/** 判断今天是否已有该笔记的自动同步记录（record.note 以 "auto:" 开头标记）。 */
export function isAutoSyncedToday(noteId: string, records: Array<{ noteId: string; note: string; recordedAt: number }>): boolean {
  const today = new Date().toDateString();
  return records.some(
    (r) => r.noteId === noteId && r.note.startsWith("auto:") && new Date(r.recordedAt).toDateString() === today,
  );
}

export function toPerformanceRecord(stats: CreatorNoteStats, noteId: string) {
  return {
    id: `auto-${stats.noteId}-${Date.now()}`,
    noteId,
    viewCount: stats.views,
    likeCount: stats.likes,
    favoriteCount: stats.favorites,
    commentCount: stats.comments,
    shareCount: stats.shares,
    followerGrowth: 0,
    note: `auto:创作者中心同步 ${new Date().toLocaleString("zh-CN")}`,
    recordedAt: Date.now(),
  } as const;
}
