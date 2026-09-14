/**
 * xhs-keywords 关键词埋词：布局搜索关键词，让笔记持续吃到搜索流量。
 * 小红书 60% 以上流量来自搜索与推荐双通道：标题/首句/正文/标签/评论区
 * 五个位置的自然埋词决定了「搜得到」的下限。
 * 本地确定性引擎 + LLM 补充，同一结构双通道产出。
 */
import type { ContentGoal } from "../types";
import { clampScore } from "./types";

export interface KeywordInput {
  topic: string;
  goal: ContentGoal;
  track?: string;
  audience?: string;
  product?: string;
}

export type KeywordType = "核心词" | "长尾词" | "场景词" | "人群词";
export type KeywordPlacement = "标题" | "首句" | "正文" | "标签" | "评论区";

export interface KeywordItem {
  word: string;
  type: KeywordType;
  /** 搜索需求强度 0-100 */
  demand: number;
  /** 竞争度 0-100，越低越容易出排名 */
  competition: number;
  /** 建议埋放位置 */
  placement: KeywordPlacement[];
  reason: string;
}

export interface KeywordPlan {
  topic: string;
  /** 主打核心词：标题必须自然包含 */
  coreWord: string;
  keywords: KeywordItem[];
  /** 含核心词的可直接使用标题句式 */
  titlePatterns: string[];
  /** 正文埋词操作说明 */
  bodyPlacement: string;
  /** 标签组合：大词 + 精准词 + 长尾词 */
  tagSuggestions: string[];
  /** 评论区截流词（用户会搜的词，用于自评/引导提问） */
  commentKeywords: string[];
  tips: string[];
}

/** 从选题中提取核心词：去掉常用前后缀修饰词后取剩余主干。 */
export function extractCoreWord(topic: string): string {
  let t = topic.trim().replace(/[，,。！!？?\s、|｜·]+/g, "");
  const PREFIXES = [
    "平价", "大牌", "小众", "宝藏", "学生党", "新手", "入门", "顶级", "公认",
    "无敌", "绝了", "天花板", "闭眼入", "亲测", "真实", "深度", "保姆级", "超全",
  ];
  const SUFFIXES = [
    "实测", "测评", "避坑", "避雷", "推荐", "合集", "清单", "攻略", "指南",
    "教程", "心得", "总结", "分享", "排行", "排名", "对比", "怎么选", "如何选",
    "一个月", "30天", "三十天", "变化", "体验", "日记", "vlog", "记录", "实操",
  ];
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of PREFIXES) {
      if (t.startsWith(p)) {
        t = t.slice(p.length);
        changed = true;
      }
    }
    for (const s of SUFFIXES) {
      if (t.endsWith(s)) {
        t = t.slice(0, -s.length);
        changed = true;
      }
    }
  }
  return t || topic.trim().slice(0, 6);
}

function hashOf(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) {
    h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

const GOAL_SCENE: Record<ContentGoal, string> = {
  种草: "好物分享",
  教程: "新手教程",
  避坑: "避坑指南",
  测评: "横向测评",
  清单: "购物清单",
  探店: "探店打卡",
  经验分享: "经验复盘",
};

/** 长尾后缀：模拟搜索下拉词的高频组合 */
const LONGTAIL_SUFFIXES = ["推荐", "测评", "避雷", "排行榜", "怎么选", "平价", "教程", "合集"];
const SCENE_WORDS = ["通勤", "宿舍", "夏季", "秋冬", "旅行", "约会", "上班", "日常"];
const DEMAND_REASONS = [
  "搜索下拉词稳定出现，需求长期存在",
  "决策型搜索词，搜的人带着购买意图",
  "竞争内容以旧笔记为主，新内容有机会进前排",
  "与近期热点关联，短期搜索量上升",
  "话题标签下流量池大，标签命中可进推荐流",
];

/** 本地确定性关键词引擎：核心词提取 + 长尾/场景/人群词组合。 */
export function generateKeywordPlan(input: KeywordInput): KeywordPlan {
  const topic = input.topic.trim() || input.track?.trim() || "好物分享";
  const core = extractCoreWord(topic);
  const audience = (input.audience ?? "").trim();
  const product = (input.product ?? "").trim();
  const seed = hashOf(`${core}|${input.goal}|${audience}`);

  const keywords: KeywordItem[] = [];

  // 核心词
  keywords.push({
    word: core,
    type: "核心词",
    demand: clampScore(80 + (seed % 16)),
    competition: clampScore(60 + ((seed >> 3) % 25)),
    placement: ["标题", "首句", "标签"],
    reason: "赛道大词，决定笔记能不能被搜到；标题必须自然包含一次",
  });

  // 长尾词：核心词 + 高频后缀
  for (let i = 0; i < 4; i += 1) {
    const suffix = LONGTAIL_SUFFIXES[(seed + i * 3) % LONGTAIL_SUFFIXES.length];
    const word = `${core}${suffix}`;
    if (word === core || keywords.some((k) => k.word === word)) continue;
    keywords.push({
      word,
      type: "长尾词",
      demand: clampScore(50 + ((seed >> (i + 2)) % 30)),
      competition: clampScore(25 + ((seed >> (i + 1)) % 30)),
      placement: i % 2 === 0 ? ["正文", "标签"] : ["标题", "正文"],
      reason: DEMAND_REASONS[(seed + i) % DEMAND_REASONS.length],
    });
  }

  // 场景词：给内容加上「什么时候用」的搜索入口
  for (let i = 0; i < 2; i += 1) {
    const scene = SCENE_WORDS[(seed >> (i + 4)) % SCENE_WORDS.length];
    const word = `${scene}${core}`;
    if (keywords.some((k) => k.word === word)) continue;
    keywords.push({
      word,
      type: "场景词",
      demand: clampScore(45 + ((seed >> (i + 5)) % 25)),
      competition: clampScore(20 + ((seed >> i) % 25)),
      placement: ["正文", "标签"],
      reason: "场景组合词竞争小，容易拿到精准搜索排名",
    });
  }

  // 人群词
  if (audience) {
    keywords.push({
      word: `${audience}${core}`,
      type: "人群词",
      demand: clampScore(55 + ((seed >> 6) % 25)),
      competition: clampScore(30 + ((seed >> 2) % 30)),
      placement: ["标题", "正文", "标签"],
      reason: "人群前缀词让算法把内容推给对应标签人群",
    });
  }

  // 产品词
  if (product && product !== core) {
    keywords.push({
      word: product,
      type: "核心词",
      demand: clampScore(60 + ((seed >> 4) % 25)),
      competition: clampScore(40 + ((seed >> 7) % 30)),
      placement: ["正文", "评论区", "标签"],
      reason: "品牌/产品词是转化型搜索，放在正文与评论区承接",
    });
  }

  const titlePatterns = [
    `${audience ? audience : "打工人"}的${core}怎么选？实测后我只留这几样`,
    `一年用空N瓶，${core}避雷+推荐一次说清`,
    `${core}${GOAL_SCENE[input.goal]}｜${audience ? `${audience}亲测` : "自用复盘"}`,
  ];

  const tagSuggestions = dedupe([
    core,
    `${core}推荐`,
    `${core}${GOAL_SCENE[input.goal]}`,
    audience ? `${audience}${core}` : "",
    input.track?.trim() || "",
  ]).slice(0, 6);

  const commentKeywords = dedupe([
    `${core}求推荐`,
    `${core}链接`,
    audience ? `${audience}适合${core}吗` : "",
    `${core}平替`,
  ]).slice(0, 4);

  return {
    topic,
    coreWord: core,
    keywords,
    titlePatterns,
    bodyPlacement:
      `首句必须包含「${core}」（搜索快照抓取的是前 20 字）；` +
      `正文每 150 字左右自然出现一次长尾词，全文埋词 3-5 次；` +
      `结尾一段集中放置场景词与人群词，不要堆砌连排。`,
    tagSuggestions,
    commentKeywords,
    tips: [
      "发布前把核心词输入小红书搜索框，用下拉联想词校准用词（用户搜的不是你叫的）",
      "发布后 1 小时用核心词搜一次自己的笔记，24 小时内再搜一次，能看到排名变化",
      "标题堆词会被判营销：一个标题最多自然出现 2 个关键词，多了必掉排名",
      "标签 3-5 个就够：1 个大词 + 2-3 个精准长尾词，比 10 个泛标签更有用",
    ],
  };
}

function dedupe(arr: Array<string | undefined>): string[] {
  return [...new Set(arr.filter((x): x is string => Boolean(x && x.trim())))];
}

const PLACEMENT_SET: KeywordPlacement[] = ["标题", "首句", "正文", "标签", "评论区"];
const TYPE_SET: KeywordType[] = ["核心词", "长尾词", "场景词", "人群词"];

/** LLM 返回归一化：结构以本地为基线，LLM 的词表校验后覆盖。 */
export function normalizeKeywordPlan(raw: unknown, input: KeywordInput): KeywordPlan {
  const base = generateKeywordPlan(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

  const plan: KeywordPlan = { ...base };
  if (typeof o.coreWord === "string" && o.coreWord.trim()) plan.coreWord = o.coreWord.trim().slice(0, 20);
  if (typeof o.bodyPlacement === "string" && o.bodyPlacement.trim()) {
    plan.bodyPlacement = o.bodyPlacement.trim();
  }

  if (Array.isArray(o.keywords) && o.keywords.length > 0) {
    const items: KeywordItem[] = [];
    for (const k of o.keywords) {
      if (typeof k !== "object" || k === null) continue;
      const ko = k as Record<string, unknown>;
      if (typeof ko.word !== "string" || !ko.word.trim()) continue;
      const type = TYPE_SET.find((t) => t === ko.type) ?? "长尾词";
      const placement = Array.isArray(ko.placement)
        ? (ko.placement.filter((p): p is KeywordPlacement =>
            typeof p === "string" && PLACEMENT_SET.includes(p as KeywordPlacement)) as KeywordPlacement[])
        : [];
      items.push({
        word: ko.word.trim().slice(0, 30),
        type,
        demand: clampScore(Number(ko.demand) || 55),
        competition: clampScore(Number(ko.competition) || 45),
        placement: placement.length ? placement : ["正文"],
        reason: typeof ko.reason === "string" && ko.reason.trim() ? ko.reason.trim() : "结合搜索需求与竞争度综合判断",
      });
      if (items.length >= 12) break;
    }
    if (items.length > 0) plan.keywords = items;
  }

  if (strArr(o.titlePatterns).length) plan.titlePatterns = strArr(o.titlePatterns).slice(0, 4);
  if (strArr(o.tagSuggestions).length) plan.tagSuggestions = strArr(o.tagSuggestions).slice(0, 8);
  if (strArr(o.commentKeywords).length) plan.commentKeywords = strArr(o.commentKeywords).slice(0, 5);
  if (strArr(o.tips).length) plan.tips = strArr(o.tips).slice(0, 6);
  return plan;
}
