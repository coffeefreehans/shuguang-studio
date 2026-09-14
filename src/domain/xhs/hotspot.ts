/**
 * xhs-hotspot 热点选题：挖掘热门趋势、判断内容机会，生成高互动选题。
 * 可选接入排行榜热帖数据；无数据时按赛道常青机会生成，输出统一带机会分。
 */
import type { AccountProfile, ContentGoal } from "../types";
import type { HotPost } from "../hotposts";
import { clampScore } from "./types";

export interface HotspotInput {
  profile: Pick<AccountProfile, "contentTrack" | "productName" | "targetAudience">;
  goal: ContentGoal;
  /** 关注词（可选），命中会加分 */
  keyword?: string;
  /** 排行榜热帖（可选，来自 /api/hot-posts） */
  hotPosts?: Array<Pick<HotPost, "title" | "heatScore" | "categoryLabel" | "likeCount">>;
  count?: number;
}

export type HeatLevel = "高" | "中" | "基础";

export interface HotspotTopic {
  title: string;
  hook: string;
  goal: ContentGoal;
  /** 内容机会分 0-100 */
  score: number;
  heatLevel: HeatLevel;
  /** 切入角度 */
  angle: string;
  /** 为什么现在值得写 */
  why: string;
  /** 改写自哪条热帖 */
  sourceTitle?: string;
}

export interface HotspotIdeas {
  keyword: string;
  /** 趋势判断要点 */
  trends: string[];
  topics: HotspotTopic[];
}

const ANGLES: Array<{
  angle: string;
  make: (t: string) => string;
  hook: (t: string) => string;
  goals: ContentGoal[];
}> = [
  {
    angle: "新手视角重讲",
    make: (t) => `${t}｜新手版：一篇看懂怎么开始`,
    hook: (t) => `别被劝退，${t}其实入门只要搞懂这一件事`,
    goals: ["教程", "经验分享"],
  },
  {
    angle: "避坑反转",
    make: (t) => `${t}火了，但这几类人真的别跟风`,
    hook: (t) => `先泼冷水：关于${t}，没人说的缺点在这`,
    goals: ["避坑", "测评"],
  },
  {
    angle: "平价平替",
    make: (t) => `${t}太贵？这些平价替代一样能打`,
    hook: (t) => `预算不够也能抄的${t}作业，亲测有效`,
    goals: ["种草", "清单"],
  },
  {
    angle: "实测复盘",
    make: (t) => `跟风${t}一个月，真实变化记录`,
    hook: (t) => `坚持${t}30天，结果有点意外`,
    goals: ["经验分享", "测评"],
  },
  {
    angle: "清单整合",
    make: (t) => `${t}超全清单，照着做就行`,
    hook: (t) => `熬夜整理的${t}清单，建议先收藏`,
    goals: ["清单", "教程"],
  },
];

function hashOf(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) {
    h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function heatLevelOf(score: number): HeatLevel {
  if (score >= 80) return "高";
  if (score >= 60) return "中";
  return "基础";
}

/** 从热帖标题提取可复用主题（去掉数字与修饰，保留核心名词短语）。 */
function coreTheme(title: string): string {
  const cleaned = title.replace(/[｜|].*$/, "").replace(/[！!。？?～~]/g, "").trim();
  const short = cleaned.length > 14 ? cleaned.slice(0, 14) : cleaned;
  return short || title.slice(0, 10);
}

/** 本地确定性热点选题引擎：热帖改写 + 赛道常青机会。 */
export function generateHotspotIdeas(input: HotspotInput): HotspotIdeas {
  const track = input.profile.contentTrack || "综合";
  const product = input.profile.productName.trim();
  const keyword = (input.keyword ?? "").trim() || track;
  const count = Math.max(3, Math.min(12, input.count ?? 6));
  const topics: HotspotTopic[] = [];
  const seen = new Set<string>();

  const posts = [...(input.hotPosts ?? [])].sort((a, b) => b.heatScore - a.heatScore);

  // 1) 热帖改写：热度越高越靠前，角度轮换避免同质
  let angleIdx = hashOf(keyword) % ANGLES.length;
  for (const post of posts) {
    if (topics.length >= Math.ceil(count / 2)) break;
    const theme = coreTheme(post.title);
    const candidates = [ANGLES[angleIdx % ANGLES.length], ANGLES[(angleIdx + 1) % ANGLES.length]];
    angleIdx += 1;
    for (const a of candidates) {
      if (topics.length >= Math.ceil(count / 2)) break;
      const title = a.make(theme);
      if (seen.has(title)) continue;
      seen.add(title);
      const base = 55 + Math.min(35, Math.round(Math.log10(Math.max(10, post.heatScore)) * 8));
      const bonus = a.goals.includes(input.goal) ? 8 : 0;
      const kwBonus = keyword && post.title.includes(keyword) ? 5 : 0;
      const score = clampScore(base + bonus + kwBonus);
      topics.push({
        title,
        hook: a.hook(theme),
        goal: a.goals[0],
        score,
        heatLevel: heatLevelOf(score),
        angle: a.angle,
        why: `监测榜同类内容热度 ${post.heatScore}，需求已被验证，用「${a.angle}」角度差异化切入`,
        sourceTitle: post.title,
      });
    }
  }

  // 2) 赛道常青机会：不依赖榜单也有稳定搜索需求
  const evergreen: Array<{ t: string; hook: string; goal: ContentGoal; why: string }> = [
    {
      t: `${keyword}避坑指南`,
      hook: `${keyword}这5个坑，90%的人都踩过`,
      goal: "避坑",
      why: "避坑类是常青搜索需求，收藏率稳定",
    },
    {
      t: product ? `${product}真实测评` : `${keyword}好物实测`,
      hook: product ? `${product}到底值不值？用了一个月说真话` : `${keyword}实测对比，看完不纠结`,
      goal: "测评",
      why: "决策型搜索词流量稳定，转化路径短",
    },
    {
      t: `${keyword}新手入门`,
      hook: `${keyword}从零开始，看这一篇就够了`,
      goal: "教程",
      why: "新手向教程长尾流量强，适合攒收藏",
    },
    {
      t: `${keyword}清单合集`,
      hook: `${keyword}全攻略清单，直接照抄`,
      goal: "清单",
      why: "清单型内容收藏率高，利于账号权重",
    },
    {
      t: product ? `${product}使用心得` : `${keyword}一个月变化`,
      hook: product ? `坚持用${product}一个月，变化肉眼可见` : `${keyword}30天打卡，前后对比太真实`,
      goal: "种草",
      why: "时间线记录自带真实感，完播和互动都高",
    },
    {
      t: `${keyword}平价替代`,
      hook: `${keyword}大牌平替整理，学生党闭眼入`,
      goal: "种草",
      why: "「平替」是站内高转化搜索词，适合带货",
    },
    {
      t: `${keyword}经验总结`,
      hook: `做了半年${keyword}，总结出这6条经验`,
      goal: "经验分享",
      why: "过来人视角建立信任感，涨粉效率高",
    },
  ];
  for (const e of evergreen) {
    if (topics.length >= count) break;
    if (seen.has(e.t)) continue;
    seen.add(e.t);
    const score = clampScore(62 + (hashOf(e.t) % 15) + (e.goal === input.goal ? 6 : 0));
    topics.push({
      title: e.t,
      hook: e.hook,
      goal: e.goal,
      score,
      heatLevel: heatLevelOf(score),
      angle: "常青需求",
      why: e.why,
    });
  }

  topics.sort((a, b) => b.score - a.score);

  const trends = [
    posts.length > 0
      ? `监测榜 Top3 均值热度 ${Math.round(posts.slice(0, 3).reduce((s, p) => s + p.heatScore, 0) / Math.min(3, posts.length))}，${track}赛道当前处于可跟进区间`
      : `未接入榜单数据：按${track}赛道的常青搜索需求给出选题，接入排行榜后可叠加实时热度`,
    `「${keyword}」相关内容以教程/避坑两类互动最稳，纯晒图类完播低`,
    "同一热点建议在 3 天内跟进，超过一周进入衰退期",
  ];

  return { keyword, trends, topics: topics.slice(0, count) };
}

/** LLM 返回归一化。 */
export function normalizeHotspotIdeas(raw: unknown, input: HotspotInput): HotspotIdeas {
  const base = generateHotspotIdeas(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;

  const topics: HotspotTopic[] = [];
  if (Array.isArray(o.topics)) {
    for (const t of o.topics) {
      if (typeof t === "string") {
        const score = clampScore(60 + (hashOf(t) % 25));
        topics.push({
          title: t.trim(),
          hook: "",
          goal: input.goal,
          score,
          heatLevel: heatLevelOf(score),
          angle: "模型推荐",
          why: "结合账号定位与当前热点综合判断",
        });
        continue;
      }
      if (typeof t !== "object" || t === null) continue;
      const to = t as Record<string, unknown>;
      if (typeof to.title !== "string" || !to.title.trim()) continue;
      const score = clampScore(Number(to.score) || 65);
      topics.push({
        title: to.title.trim(),
        hook: typeof to.hook === "string" ? to.hook : "",
        goal: (typeof to.goal === "string" ? to.goal : input.goal) as ContentGoal,
        score,
        heatLevel: heatLevelOf(score),
        angle: typeof to.angle === "string" ? to.angle : "模型推荐",
        why: typeof to.why === "string" ? to.why : "结合账号定位与当前热点综合判断",
        sourceTitle: typeof to.sourceTitle === "string" ? to.sourceTitle : undefined,
      });
    }
  }
  if (topics.length === 0) return base;

  const trends =
    Array.isArray(o.trends) && o.trends.every((x) => typeof x === "string")
      ? (o.trends as string[])
      : base.trends;

  topics.sort((a, b) => b.score - a.score);
  return {
    keyword: typeof o.keyword === "string" && o.keyword.trim() ? o.keyword.trim() : base.keyword,
    trends,
    topics: topics.slice(0, 12),
  };
}
