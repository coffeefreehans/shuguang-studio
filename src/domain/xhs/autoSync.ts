/**
 * 自动复盘匹配：创作者中心抓回的笔记数据 ↔ 本站内容库笔记。
 * 匹配策略：标题精确 → 标题包含 → 前缀（复制发布时标题一致是常态）。
 */
import type { Note } from "../types";

export interface CreatorNoteStats {
  noteId: string;
  title: string;
  bodyText?: string;
  tags?: string[];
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

    // 0) 已导入的同源笔记按 noteId 精确关联（防止后续改标题后重复导入）
    target = localNotes.find((n) => !used.has(n.id) && n.id === `xhs-${cn.noteId}`);
    // 1) 精确标题
    if (!target) {
      target = localNotes.find((n) => !used.has(n.id) && n.selectedTitle.trim() === cTitle);
    }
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

/**
 * 手动刷新同步时判断今日是否需要补充记录（指标相较今天最新自动记录有增长则写入）。
 */
export function hasTodayStatsIncreased(
  noteId: string,
  stats: CreatorNoteStats,
  records: Array<{
    noteId: string;
    note: string;
    recordedAt: number;
    viewCount: number;
    likeCount: number;
    favoriteCount: number;
    commentCount: number;
    shareCount: number;
  }>,
): boolean {
  const today = new Date().toDateString();
  const todayAuto = records
    .filter((r) => r.noteId === noteId && r.note.startsWith("auto:") && new Date(r.recordedAt).toDateString() === today)
    .sort((a, b) => b.recordedAt - a.recordedAt);
  if (todayAuto.length === 0) return true;
  const latest = todayAuto[0];
  return (
    stats.views > latest.viewCount ||
    stats.likes > latest.likeCount ||
    stats.favorites > latest.favoriteCount ||
    stats.comments > latest.commentCount ||
    stats.shares > latest.shareCount
  );
}

function normalizeSyncedTags(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.map((t) => t.replace(/^#+|#+$/g, "").trim()).filter(Boolean))].slice(0, 12);
}

/** 将创作者中心同步到的未匹配历史笔记转为本地已发布内容资产。 */
export function toImportedNote(
  stats: CreatorNoteStats,
  track: string,
  accountId: string,
): Note {
  const now = Date.now();
  return {
    id: `xhs-${stats.noteId}`,
    track,
    goal: "经验分享",
    topicTitle: stats.title,
    selectedTitle: stats.title,
    bodyText: (stats.bodyText ?? "").trim(),
    tags: normalizeSyncedTags(stats.tags),
    coverText: stats.title.slice(0, 12),
    commentGuide: "",
    status: "published",
    accountId,
    createdAt: now,
    updatedAt: now,
  };
}

/** 若本地已存在匹配笔记但正文或话题标签为空，用同步到的正文/标签补全（绝不覆盖用户已有编辑）。 */
export function mergeSyncedNoteContent(
  note: Note,
  stats: CreatorNoteStats,
): Note | null {
  const incomingBody = (stats.bodyText ?? "").trim();
  const incomingTags = normalizeSyncedTags(stats.tags);
  const needBody = !note.bodyText.trim() && Boolean(incomingBody);
  const needTags = note.tags.filter(Boolean).length === 0 && incomingTags.length > 0;
  if (!needBody && !needTags) return null;
  return {
    ...note,
    bodyText: needBody ? incomingBody : note.bodyText,
    tags: needTags ? incomingTags : note.tags,
    updatedAt: Date.now(),
  };
}
