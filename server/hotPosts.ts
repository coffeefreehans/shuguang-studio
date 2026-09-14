import {
  createCollectionRun,
  deleteHotPostsNotIn,
  finishCollectionRun,
  latestCollectionRun,
  latestSuccessfulCollectionRun,
  listHotPostBaselines,
  listHotPosts,
  pruneHotPostSnapshots,
  upsertHotPost,
  type CollectionRunRow,
  type HotPostRow,
} from "./db";
import {
  collectXhsCategory,
  getXhsLoginStatus,
  XHS_CATEGORIES,
} from "./xiaohongshu";
import { collectVisitorRanking } from "./visitorCollector";

/** 排行榜支持的统计周期。 */
export type RankingPeriod = "total" | "day" | "week";

/** 前端展示的排行榜笔记。 */
export interface RankedHotPost {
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
  /** 当前周期内新增的综合热度分。 */
  periodScore: number;
  /** 小红书原文地址。 */
  sourceUrl: string;
  /** 最近采集时间。 */
  updatedAt: number;
}

/** 一个可筛选的榜单分类。 */
export interface RankingCategory {
  /** 分类稳定标识。 */
  id: string;
  /** 分类显示名称。 */
  label: string;
  /** 当前已采集的笔记数量。 */
  count: number;
}

/** 排行榜公共接口返回值。 */
export interface HotPostRankingResponse {
  /** 排行榜笔记。 */
  posts: RankedHotPost[];
  /** 可用分类及数据量。 */
  categories: RankingCategory[];
  /** 当前统计周期。 */
  period: RankingPeriod;
  /** 最近一次成功采集时间。 */
  updatedAt: number | null;
  /** 最近一次采集状态。 */
  collectionStatus: string;
  /** 最近一次采集错误。 */
  collectionError: string;
  /** 数据口径说明。 */
  sourceLabel: string;
}

/** 手动或定时同步的结果。 */
export interface SyncHotPostsResult {
  /** 成功保存的笔记分类记录数。 */
  itemCount: number;
  /** 完成采集的分类数。 */
  categoryCount: number;
  /** 采集完成时间。 */
  finishedAt: number;
}

const categoryLabelMap = new Map(
  XHS_CATEGORIES.map((category) => [category.id, category.label]),
);
const autoSyncHours = Math.min(
  Math.max(Number(process.env.XHS_AUTO_SYNC_HOURS || 6), 1),
  168,
);
const autoSyncInterval = autoSyncHours * 60 * 60 * 1_000;
let runningSync: Promise<SyncHotPostsResult> | null = null;

/** 把数据库行转换为带周期增量的榜单行。 */
function toRankedPost(
  post: HotPostRow,
  baselineHeatScore: number,
  period: RankingPeriod,
): RankedHotPost {
  return {
    rank: 0,
    noteId: post.noteId,
    category: post.category,
    categoryLabel: categoryLabelMap.get(post.category) || post.category,
    title: post.title,
    authorId: post.authorId,
    authorName: post.authorName,
    authorAvatar: post.authorAvatar,
    coverUrl: post.coverUrl,
    noteType: post.noteType,
    likeCount: post.likeCount,
    favoriteCount: post.favoriteCount,
    commentCount: post.commentCount,
    shareCount: post.shareCount,
    heatScore: post.heatScore,
    periodScore:
      period === "total"
        ? post.heatScore
        : Math.max(0, post.heatScore - baselineHeatScore),
    sourceUrl: post.sourceUrl,
    updatedAt: post.lastSeenAt,
  };
}

/** 返回某个周期的起始时间。 */
function periodCutoff(period: RankingPeriod): number | null {
  if (period === "day") return Date.now() - 24 * 60 * 60 * 1_000;
  if (period === "week") return Date.now() - 7 * 24 * 60 * 60 * 1_000;
  return null;
}

/** 获取真实采集结果生成的排行榜。 */
export function getHotPostRanking(
  category: string,
  period: RankingPeriod,
  limit: number,
): HotPostRankingResponse {
  const selectedCategory = categoryLabelMap.has(category) ? category : undefined;
  const currentPosts = listHotPosts(selectedCategory);
  const cutoff = periodCutoff(period);
  const baselines = cutoff === null ? [] : listHotPostBaselines(cutoff, selectedCategory);
  const baselineMap = new Map(
    baselines.map((snapshot) => [
      `${snapshot.category}:${snapshot.noteId}`,
      snapshot.heatScore,
    ]),
  );

  const rankedCandidates = currentPosts.map((post) =>
    toRankedPost(
      post,
      baselineMap.get(`${post.category}:${post.noteId}`) ?? post.heatScore,
      period,
    ),
  );

  // 全部分类中同一笔记只出现一次，保留周期得分最高的所属分类。
  const deduplicated = new Map<string, RankedHotPost>();
  for (const post of rankedCandidates) {
    const existing = deduplicated.get(post.noteId);
    if (!existing || post.periodScore > existing.periodScore) {
      deduplicated.set(post.noteId, post);
    }
  }
  const posts = [...deduplicated.values()]
    .sort(
      (left, right) =>
        right.periodScore - left.periodScore || right.heatScore - left.heatScore,
    )
    .slice(0, limit)
    .map((post, index) => ({ ...post, rank: index + 1 }));

  const latestRun = latestCollectionRun();
  const latestSuccessfulRun = latestSuccessfulCollectionRun();
  const updatedAt = latestSuccessfulRun?.finishedAt || null;
  return {
    posts,
    categories: XHS_CATEGORIES.map((item) => ({
      id: item.id,
      label: item.label,
      count: listHotPosts(item.id).length,
    })),
    period,
    updatedAt,
    collectionStatus: latestRun?.status || "not_started",
    collectionError: latestRun?.errorMessage || "",
    sourceLabel: "小红书公开页面 · 本站监测样本",
  };
}

/** 执行全部分类采集，同一进程内自动合并重复请求。 */
export function syncHotPosts(): Promise<SyncHotPostsResult> {
  if (runningSync) return runningSync;
  runningSync = (async () => {
    const run = createCollectionRun();
    let itemCount = 0;
    let categoryCount = 0;
    try {
      const loginStatus = await getXhsLoginStatus().catch(() => ({
        loggedIn: false,
        browserReady: false,
        message: "",
      }));
      if (loginStatus.loggedIn) {
        // 已登录：搜索采集，指标最全（收藏/评论/分享）
        for (const category of XHS_CATEGORIES) {
          const posts = await collectXhsCategory(category);
          for (const post of posts) upsertHotPost(post);
          deleteHotPostsNotIn(
            category.id,
            posts.map((post) => post.noteId),
          );
          itemCount += posts.length;
          categoryCount += 1;
        }
      } else {
        // 游客态：免登录采集 explore 频道流（无需扫码，开箱即有数据）
        const visitor = await collectVisitorRanking(XHS_CATEGORIES);
        const byCategory = new Map<string, string[]>();
        for (const post of visitor.posts) {
          upsertHotPost(post);
          byCategory.set(post.category, [
            ...(byCategory.get(post.category) ?? []),
            post.noteId,
          ]);
          itemCount += 1;
        }
        for (const [categoryId, noteIds] of byCategory) {
          deleteHotPostsNotIn(categoryId, noteIds);
          categoryCount += 1;
        }
      }
      pruneHotPostSnapshots(Date.now() - 30 * 24 * 60 * 60 * 1_000);
      finishCollectionRun(run.id, "success", itemCount);
      return { itemCount, categoryCount, finishedAt: Date.now() };
    } catch (error) {
      const message = error instanceof Error ? error.message : "采集失败";
      finishCollectionRun(run.id, "failed", itemCount, message);
      throw error;
    } finally {
      runningSync = null;
    }
  })();
  return runningSync;
}

/** 定时检查并刷新榜单；定时器运行在现有服务端进程内。 */
export function startHotPostScheduler(): () => void {
  const runWhenDue = async (): Promise<void> => {
    const latestRun: CollectionRunRow | undefined = latestCollectionRun();
    const lastSuccessAt =
      latestRun?.status === "success" ? latestRun.finishedAt || 0 : 0;
    if (Date.now() - lastSuccessAt < autoSyncInterval) return;
    try {
      // 游客态即可同步（免登录采集）；登录后自动切换更全的搜索采集
      await syncHotPosts();
    } catch (error) {
      console.warn(
        "[xhs] 自动采集失败：",
        error instanceof Error ? error.message : error,
      );
    }
  };

  const initialTimer = setTimeout(runWhenDue, 60_000);
  const intervalTimer = setInterval(runWhenDue, autoSyncInterval);
  initialTimer.unref();
  intervalTimer.unref();
  return () => {
    clearTimeout(initialTimer);
    clearInterval(intervalTimer);
  };
}
