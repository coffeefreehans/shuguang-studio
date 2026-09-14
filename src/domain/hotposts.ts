/** 排行榜支持的统计周期。 */
export type RankingPeriod = "total" | "day" | "week";

/** 真实采集的排行榜笔记。 */
export interface HotPost {
  /** 当前名次。 */
  rank: number;
  /** 小红书笔记 ID。 */
  noteId: string;
  /** 本站监测分类标识。 */
  category: string;
  /** 本站监测分类名称。 */
  categoryLabel: string;
  /** 笔记标题。 */
  title: string;
  /** 作者 ID。 */
  authorId: string;
  /** 作者昵称。 */
  authorName: string;
  /** 作者头像地址。 */
  authorAvatar: string;
  /** 笔记封面地址。 */
  coverUrl: string;
  /** 笔记内容类型。 */
  noteType: string;
  /** 当前点赞总数。 */
  likeCount: number;
  /** 当前收藏总数。 */
  favoriteCount: number;
  /** 当前评论总数。 */
  commentCount: number;
  /** 当前分享总数。 */
  shareCount: number;
  /** 当前综合热度分。 */
  heatScore: number;
  /** 当前周期新增热度分。 */
  periodScore: number;
  /** 小红书原文地址。 */
  sourceUrl: string;
  /** 最近采集时间。 */
  updatedAt: number;
}

/** 排行榜分类及已采集的数据量。 */
export interface HotPostCategory {
  /** 分类稳定标识。 */
  id: string;
  /** 分类显示名称。 */
  label: string;
  /** 已采集笔记数量。 */
  count: number;
}

/** 排行榜接口响应。 */
export interface HotPostRanking {
  /** 排行榜笔记列表。 */
  posts: HotPost[];
  /** 可筛选分类。 */
  categories: HotPostCategory[];
  /** 当前统计周期。 */
  period: RankingPeriod;
  /** 最近一次成功采集时间。 */
  updatedAt: number | null;
  /** 最近一次采集状态。 */
  collectionStatus: string;
  /** 最近一次采集错误。 */
  collectionError: string;
  /** 数据来源及口径。 */
  sourceLabel: string;
}

/** 排行榜周期对应的界面名称。 */
export const RANKING_PERIOD_LABELS: Record<RankingPeriod, string> = {
  total: "总榜",
  day: "日榜",
  week: "周榜",
};
