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
import type { ContentGoal } from "../src/domain/types";
import type {
  InspirationSampleNote,
  InspirationTopic,
} from "../src/domain/inspiration";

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

function formatHotCount(n: number): string {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}亿`;
  if (n >= 10_000) return `${(n / 10_000).toFixed(1)}万`;
  return n.toLocaleString("zh-CN");
}

function inferHotGoal(text: string): ContentGoal {
  if (/清单|盘点|合集|必买|好物/.test(text)) return "清单";
  if (/测评|对比|实测|红黑榜|值不值/.test(text)) return "测评";
  if (/避坑|劝退|踩雷|千万别|后悔/.test(text)) return "避坑";
  if (/教程|攻略|指南|手把手|怎么|步骤|参数/.test(text)) return "教程";
  if (/种草|分享|安利|爱用|穿搭|OOTD/i.test(text)) return "种草";
  return "经验分享";
}

function extractThemeTag(titles: string[], categoryLabel: string, partIndex: number): string {
  for (const t of titles) {
    const hashMatch = t.match(/#([^\s#[\]！!？?，,。]{2,14})/);
    if (hashMatch) return hashMatch[1];
  }
  const first = titles[0] ?? "";
  const cleaned = first
    .replace(/[｜|—–].*$/, "")
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
    .replace(/[！!。？?～~「」『』【】\[\]()（）"'“”‘’]/g, " ")
    .trim()
    .split(/\s+/)[0] ?? "";
  if (cleaned.length >= 2) {
    return cleaned.length > 12 ? cleaned.slice(0, 12) : cleaned;
  }
  return partIndex === 0 ? `${categoryLabel}热议选题` : `${categoryLabel}潜力趋势`;
}

/** 将已采集的真实热榜笔记按赛道聚合成「笔记灵感」主题（免用户扫码）。 */
export function buildInspirationsFromHotPosts(rows: HotPostRow[]): InspirationTopic[] {
  if (rows.length === 0) return [];
  const byCategory = new Map<string, HotPostRow[]>();
  for (const row of rows) {
    const list = byCategory.get(row.category) ?? [];
    list.push(row);
    byCategory.set(row.category, list);
  }

  const sortedCategories = [...byCategory.entries()]
    .map(([category, posts]) => ({
      category,
      label: categoryLabelMap.get(category) || category,
      posts: [...posts].sort((a, b) => b.heatScore - a.heatScore || b.likeCount - a.likeCount),
    }))
    .sort((a, b) => (b.posts[0]?.heatScore ?? 0) - (a.posts[0]?.heatScore ?? 0));

  const items: InspirationTopic[] = [];
  for (const group of sortedCategories) {
    const slices: HotPostRow[][] = [];
    if (group.posts.length >= 6) {
      slices.push(group.posts.slice(0, 4), group.posts.slice(4, 8));
    } else {
      slices.push(group.posts.slice(0, 4));
    }

    slices.forEach((slice, idx) => {
      if (slice.length === 0) return;
      const top = slice[0];
      const titleCandidates = Array.from(
        new Set(slice.map((p) => p.title.trim()).filter(Boolean)),
      );
      if (titleCandidates.length === 0) return;

      const themeTag = extractThemeTag(titleCandidates, group.label, idx);
      const officialTag = `#${themeTag}`;
      const sampleNotes: InspirationSampleNote[] = slice.map((p) => ({
        noteId: p.noteId,
        title: p.title,
        likes: p.likeCount,
        noteType: p.noteType,
        coverUrl: p.coverUrl || undefined,
        sourceUrl: p.sourceUrl,
      }));

      const heatIndex = Math.min(
        99,
        Math.max(78, Math.round(74 + Math.log10(Math.max(10, top.heatScore)) * 4.5)),
      );
      const metricBits = [
        top.likeCount > 0 ? `最高 ${formatHotCount(top.likeCount)} 赞` : "",
        top.favoriteCount > 0 ? `${formatHotCount(top.favoriteCount)} 藏` : "",
      ].filter(Boolean);
      const buff = metricBits.length > 0
        ? `🔥 全站热榜实时聚合 · ${metricBits.join(" · ")}`
        : `🔥 小红书「${group.label}」频道实时高互动趋势`;

      const extraTags: string[] = [];
      for (const title of titleCandidates) {
        for (const m of title.matchAll(/#([^\s#[\]！!？?，,。]{2,14})/g)) {
          extraTags.push(`#${m[1]}`);
        }
      }

      items.push({
        id: `hot-${group.category}-${idx}`,
        category: group.label,
        officialTag,
        buff,
        heatIndex,
        titleCandidates,
        angle: `借鉴「${group.label}」高赞爆款切入方式（如：${top.title.slice(0, 28)}），替换成你的产品或真实经历。`,
        whyHot: `来自小红书「${group.label}」真实热榜监测（聚合 ${slice.length} 篇高互动样本，最高热度分 ${Math.round(top.heatScore)}），当前公域自然流量表现突出。`,
        recommendedTags: Array.from(
          new Set([officialTag, `#${group.label}`, ...extraTags]),
        ).slice(0, 5),
        goal: inferHotGoal(titleCandidates.join(" ")),
        sourceKind: "hotposts",
        sourceUrl: top.sourceUrl,
        sampleNotes,
      });
    });
  }

  return items;
}

/** 读取基于当前已采集热榜自动生成的「笔记灵感」主题。 */
export function getHotPostInspirations(): {
  items: InspirationTopic[];
  updatedAt: number | null;
} {
  const rows = listHotPosts();
  const latestSuccess = latestSuccessfulCollectionRun();
  return {
    items: buildInspirationsFromHotPosts(rows),
    updatedAt: latestSuccess?.finishedAt || null,
  };
}
