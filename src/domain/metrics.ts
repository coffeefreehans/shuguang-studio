import type { PerformanceRecord } from "./types";

export function interactionCount(r: PerformanceRecord): number {
  return r.likeCount + r.favoriteCount + r.commentCount + r.shareCount;
}

function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Number((numerator / denominator).toFixed(4));
}

export interface MetricSummary {
  interactionCount: number;
  likeRate: number | null;
  favoriteRate: number | null;
  commentRate: number | null;
  favoriteSaveRatio: number | null;
  viewCount: number;
  followerGrowth: number;
}

export function summarize(records: PerformanceRecord[]): MetricSummary {
  const viewCount = records.reduce((s, r) => s + r.viewCount, 0);
  const likeCount = records.reduce((s, r) => s + r.likeCount, 0);
  const favoriteCount = records.reduce((s, r) => s + r.favoriteCount, 0);
  const commentCount = records.reduce((s, r) => s + r.commentCount, 0);
  const total = records.reduce((s, r) => s + interactionCount(r), 0);
  const followerGrowth = records.reduce((s, r) => s + r.followerGrowth, 0);

  return {
    interactionCount: total,
    viewCount,
    followerGrowth,
    likeRate: rate(likeCount, viewCount),
    favoriteRate: rate(favoriteCount, viewCount),
    commentRate: rate(commentCount, viewCount),
    favoriteSaveRatio: rate(favoriteCount, likeCount),
  };
}

export function formatRate(v: number | null): string {
  if (v === null) return "—";
  return `${(v * 100).toFixed(1)}%`;
}
