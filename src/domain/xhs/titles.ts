/**
 * xhs-title 爆款标题：批量生成候选 + 确定性评分筛选。
 * 评分四维：钩子强度 / 长度合适 / 情绪唤起 / 具体性，纯函数可测试。
 */
import type { ContentGoal } from "../types";
import { clampScore } from "./types";

export interface TitleInput {
  topic: string;
  goal: ContentGoal;
  track: string;
  audience?: string;
  product?: string;
  count?: number;
}

export interface TitleScoreBreakdown {
  /** 钩子强度 0-30 */
  hook: number;
  /** 长度合适 0-20 */
  length: number;
  /** 情绪唤起 0-25 */
  emotion: number;
  /** 具体性（数字/细节）0-25 */
  specificity: number;
}

export type TitleGrade = "S" | "A" | "B" | "C";

export interface TitleCandidate {
  text: string;
  /** 0-100 */
  score: number;
  grade: TitleGrade;
  breakdown: TitleScoreBreakdown;
  /** 标题风格，如「悬念提问型」 */
  style: string;
  /** 一条最优先的改进建议 */
  suggestion: string;
}

export interface TitleBatch {
  topic: string;
  candidates: TitleCandidate[];
  tips: string[];
}

const HOOK_WORDS = ["为什么", "怎么", "凭什么", "到底", "竟然", "居然", "原来", "才发现", "才知道", "谁懂"];
const CONTRAST_WORDS = ["别", "劝退", "后悔", "真相", "实话", "没人说", "不吹", "真话", "避坑", "踩雷", "智商税"];
const EMOTION_WORDS = ["爆", "哭", "救命", "绝了", "太香", "上头", "封神", "后悔", "吐血", "疯狂", "狠狠", "破防", "香疯"];
const LIST_MEASURES = ["个", "招", "步", "条", "款", "件", "点", "句"];
const TIME_WORDS = ["天", "周", "月", "小时", "分钟", "年"];

function countHits(text: string, words: string[]): number {
  let n = 0;
  for (const w of words) {
    if (text.includes(w)) n += 1;
  }
  return n;
}

export function gradeOf(score: number): TitleGrade {
  if (score >= 80) return "S";
  if (score >= 70) return "A";
  if (score >= 55) return "B";
  return "C";
}

/** 纯函数：对任意标题打分并给出最优先改进建议。 */
export function scoreTitle(text: string): {
  score: number;
  breakdown: TitleScoreBreakdown;
  suggestion: string;
} {
  const t = text.trim();
  const len = [...t].length;

  let hook = 0;
  const hookHits = countHits(t, HOOK_WORDS);
  const contrastHits = countHits(t, CONTRAST_WORDS);
  if (hookHits > 0) hook += 10;
  if (contrastHits > 0) hook += 10;
  if (/^\d/.test(t) || /[（(]\d/.test(t)) hook += 5;
  if (t.includes("我")) hook += 5;

  let length = 0;
  if (len >= 8 && len <= 20) length = 20;
  else if (len >= 6 && len <= 23) length = 12;
  else length = 5;

  let emotion = 0;
  if (countHits(t, EMOTION_WORDS) > 0) emotion += 12;
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(t)) emotion += 6;
  if (t.includes("!") || t.includes("！")) emotion += 4;
  if (t.includes("你")) emotion += 3;

  let specificity = 0;
  if (/\d/.test(t)) specificity += 10;
  if (countHits(t, LIST_MEASURES) > 0) specificity += 8;
  if (countHits(t, TIME_WORDS) > 0) specificity += 7;

  const breakdown: TitleScoreBreakdown = {
    hook: Math.min(30, hook),
    length: Math.min(20, length),
    emotion: Math.min(25, emotion),
    specificity: Math.min(25, specificity),
  };
  const score = clampScore(
    breakdown.hook + breakdown.length + breakdown.emotion + breakdown.specificity,
  );

  let suggestion = "结构完整，可直接投放测试";
  if (breakdown.length < 20) {
    suggestion =
      len > 20 ? "超过 20 字会被折叠，删掉铺垫词保留钩子" : "太短信息量不足，补一个数字或利益点";
  } else if (breakdown.specificity < 10) {
    suggestion = "缺具体性，加数字（几天/几步/几元）提升可信度";
  } else if (breakdown.hook < 10) {
    suggestion = "缺钩子，加悬念词（为什么/原来/别再）或反差表述";
  } else if (breakdown.emotion < 8) {
    suggestion = "情绪偏平，加一个情绪词或 emoji 提升点击欲";
  }
  return { score, breakdown, suggestion };
}

/** 标题风格模板：按内容目标给出不同句式骨架。 */
const STYLE_TEMPLATES: Array<{ style: string; make: (ctx: { topic: string; product: string; audience: string }) => string }> = [
  {
    style: "数字清单型",
    make: ({ topic }) => `关于${topic}的${pickDigit(topic + "n", 4, 6)}个关键点，第${pickDigit(topic + "k", 2, 3)}个最容易被忽略`,
  },
  {
    style: "悬念提问型",
    make: ({ topic }) => `为什么你的${topic}总是没效果？问题可能出在这一步`,
  },
  {
    style: "反差劝退型",
    make: ({ topic, product }) => `别再盲目跟风${product || topic}了，先看完这篇再说`,
  },
  {
    style: "亲测结果型",
    make: ({ topic }) => `亲测${topic}30天，结果比我预想的还好`,
  },
  {
    style: "身份圈定型",
    make: ({ topic, audience }) => `${audience}必看：${topic}这样搞才不浪费时间`,
  },
  {
    style: "干货保姆型",
    make: ({ topic }) => `${topic}保姆级攻略，从入门到上手一篇讲透`,
  },
  {
    style: "避坑省钱型",
    make: ({ topic, product }) => `买${product || topic}前先看这篇，能帮你省下不少冤枉钱`,
  },
  {
    style: "真相揭秘型",
    make: ({ topic }) => `关于${topic}，没人愿意告诉你的实话都在这`,
  },
];

function hashOf(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) {
    h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/** 基于主题的确定性数字，保证同输入同输出 */
function pickDigit(seed: string, a: number, b: number): number {
  return a + (hashOf(seed) % (b - a + 1));
}

function topicKeyword(topic: string, fallback: string): string {
  const cleaned = topic.replace(/[，。！？!?,.:：""''（）()#]/g, " ").trim();
  const first = cleaned.split(/\s+/).filter(Boolean)[0];
  return first || fallback;
}

/**
 * 本地确定性标题工厂：围绕主题生成多风格候选并按分排序。
 * 相同输入产出相同结果（模板顺序固定，评分纯函数）。
 */
export function generateTitleBatch(input: TitleInput): TitleBatch {
  const topic = input.topic.trim() || input.track;
  const product = (input.product ?? "").trim();
  const audience = (input.audience ?? "").trim() || "新手";
  const count = Math.max(3, Math.min(12, input.count ?? 6));

  const candidates: TitleCandidate[] = [];
  const seen = new Set<string>();
  for (const tpl of STYLE_TEMPLATES) {
    if (candidates.length >= count) break;
    const text = tpl.make({ topic: topicKeyword(topic, input.track), product, audience });
    if (seen.has(text)) continue;
    seen.add(text);
    const { score, breakdown, suggestion } = scoreTitle(text);
    candidates.push({ text, score, grade: gradeOf(score), breakdown, style: tpl.style, suggestion });
  }

  // 用户主题本身也参与评分，便于对比
  if (!seen.has(topic)) {
    const { score, breakdown, suggestion } = scoreTitle(topic);
    candidates.unshift({
      text: topic,
      score,
      grade: gradeOf(score),
      breakdown,
      style: "原始主题",
      suggestion,
    });
  }

  candidates.sort((a, b) => b.score - a.score);

  const tips = [
    "小红书标题上限 20 字，超出会被折叠，钩子尽量放前 10 字。",
    "数字 + 利益点 + 悬念是最稳的组合，先跑 S/A 级再做小样本对比。",
    "同一选题建议准备 2-3 个不同风格标题，发布后用点击数据反推有效风格。",
  ];

  return { topic, candidates, tips };
}

/** LLM 返回结果归一化：逐字段校验，缺失/非法时回退本地评分。 */
export function normalizeTitleBatch(raw: unknown, input: TitleInput): TitleBatch {
  const baseline = generateTitleBatch(input);
  if (typeof raw !== "object" || raw === null) return baseline;
  const o = raw as Record<string, unknown>;
  const rawList = Array.isArray(o.candidates) ? o.candidates : [];
  const candidates: TitleCandidate[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    const text =
      typeof item === "string"
        ? item
        : typeof (item as Record<string, unknown>)?.text === "string"
          ? ((item as Record<string, unknown>).text as string)
          : "";
    const clean = text.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    const scored = scoreTitle(clean);
    const style =
      typeof item === "object" && item !== null && typeof (item as Record<string, unknown>).style === "string"
        ? ((item as Record<string, unknown>).style as string)
        : "模型候选";
    candidates.push({
      text: clean,
      score: scored.score,
      grade: gradeOf(scored.score),
      breakdown: scored.breakdown,
      style,
      suggestion: scored.suggestion,
    });
  }
  if (candidates.length === 0) return baseline;
  candidates.sort((a, b) => b.score - a.score);
  return {
    topic: typeof o.topic === "string" && o.topic.trim() ? o.topic.trim() : baseline.topic,
    candidates: candidates.slice(0, 12),
    tips: baseline.tips,
  };
}
