/**
 * xhs-note-analytics 笔记复盘：拆解单篇数据表现，定位问题，沉淀优化规律。
 * 基于行业参考线（点赞率 3% / 收藏率 3% / 评论率 0.5%）做确定性诊断。
 */
import { interactionCount } from "../metrics";
import type { Note, PerformanceRecord } from "../types";
import type { Severity, ToolId } from "./types";
import { clampScore } from "./types";

export interface AnalyticsInput {
  note: Note | null;
  /** 该笔记的复盘记录（可多条，取累计值） */
  records: PerformanceRecord[];
}

export type ProblemArea = "曝光" | "点击率" | "互动率" | "收藏转化" | "评论互动" | "涨粉";

export interface NoteProblem {
  area: ProblemArea;
  severity: Severity;
  /** 数据证据 */
  evidence: string;
  /** 问题诊断 */
  diagnosis: string;
  /** 改进动作 */
  fix: string;
  /** 建议跳转的工具 */
  toolId: ToolId;
}

export interface Benchmarks {
  likeRate: number;
  favoriteRate: number;
  commentRate: number;
  interactionRate: number;
}

/** 小红书内容参考线（经验值，非官方标准）。 */
export const DEFAULT_BENCHMARKS: Benchmarks = {
  likeRate: 0.03,
  favoriteRate: 0.03,
  commentRate: 0.005,
  interactionRate: 0.05,
};

export interface NoteDiagnosis {
  hasData: boolean;
  totals: {
    views: number;
    likes: number;
    favorites: number;
    comments: number;
    shares: number;
    interaction: number;
    followerGrowth: number;
  };
  rates: {
    likeRate: number | null;
    favoriteRate: number | null;
    commentRate: number | null;
    shareRate: number | null;
    interactionRate: number | null;
  };
  benchmarks: Benchmarks;
  strengths: string[];
  problems: NoteProblem[];
  /** 沉淀下来的可复用规律 */
  rules: string[];
  verdict: string;
  /** 综合表现分 0-100 */
  score: number;
}

function rateOf(n: number, d: number): number | null {
  return d > 0 ? Number((n / d).toFixed(4)) : null;
}

function pct(v: number | null): string {
  return v === null ? "—" : `${(v * 100).toFixed(1)}%`;
}

/** 本地确定性诊断引擎。 */
export function generateNoteDiagnosis(input: AnalyticsInput): NoteDiagnosis {
  const records = input.records;
  const views = records.reduce((s, r) => s + r.viewCount, 0);
  const likes = records.reduce((s, r) => s + r.likeCount, 0);
  const favorites = records.reduce((s, r) => s + r.favoriteCount, 0);
  const comments = records.reduce((s, r) => s + r.commentCount, 0);
  const shares = records.reduce((s, r) => s + r.shareCount, 0);
  const followerGrowth = records.reduce((s, r) => s + r.followerGrowth, 0);
  const interaction = records.reduce((s, r) => s + interactionCount(r), 0);

  const rates = {
    likeRate: rateOf(likes, views),
    favoriteRate: rateOf(favorites, views),
    commentRate: rateOf(comments, views),
    shareRate: rateOf(shares, views),
    interactionRate: rateOf(interaction, views),
  };

  if (records.length === 0 || views === 0) {
    return {
      hasData: false,
      totals: { views, likes, favorites, comments, shares, interaction, followerGrowth },
      rates,
      benchmarks: DEFAULT_BENCHMARKS,
      strengths: [],
      problems: [],
      rules: [],
      verdict:
        input.note
          ? `「${input.note.selectedTitle}」还没有回填数据。发布 48 小时后回填曝光/互动数据，即可生成诊断。`
          : "选择一篇已发布并回填过数据的笔记开始复盘。",
      score: 0,
    };
  }

  const b = DEFAULT_BENCHMARKS;
  const strengths: string[] = [];
  const problems: NoteProblem[] = [];
  const rules: string[] = [];

  // 点击/兴趣层：点赞率
  if ((rates.likeRate ?? 0) >= b.likeRate) {
    strengths.push(`点赞率 ${pct(rates.likeRate)} 高于 ${pct(b.likeRate)} 参考线，选题与封面吸引了精准人群`);
    rules.push(`「${input.note?.goal ?? "该类型"}」类内容的开头钩子有效，可复用同款结构`);
  } else {
    problems.push({
      area: "点击率",
      severity: (rates.likeRate ?? 0) < b.likeRate / 2 ? "critical" : "warning",
      evidence: `点赞率仅 ${pct(rates.likeRate)}，低于 ${pct(b.likeRate)} 参考线`,
      diagnosis: "首图/标题吸引力不足或人群不准：用户没点进来，或进来后不认账",
      fix: "重做封面大字与标题钩子；对照爆款标题库换一版重新测试",
      toolId: "titles",
    });
  }

  // 收藏转化
  if ((rates.favoriteRate ?? 0) >= b.favoriteRate) {
    strengths.push(`收藏率 ${pct(rates.favoriteRate)} 达标，内容有「下次要用」的价值`);
    rules.push("工具型/清单型表达对该账号有效，干货密度可以再提高");
  } else {
    problems.push({
      area: "收藏转化",
      severity: "warning",
      evidence: `收藏率 ${pct(rates.favoriteRate)}，低于 ${pct(b.favoriteRate)} 参考线`,
      diagnosis: "内容偏情绪/观点型，缺少可收藏的干货模块",
      fix: "正文增加清单、步骤、参数表等可收藏模块，并在结尾提示收藏",
      toolId: "writer",
    });
  }

  // 评论互动
  if ((rates.commentRate ?? 0) < b.commentRate) {
    problems.push({
      area: "评论互动",
      severity: "info",
      evidence: `评论率 ${pct(rates.commentRate)}，低于 ${pct(b.commentRate)} 参考线`,
      diagnosis: "缺少讨论点或互动引导",
      fix: "结尾加开放式提问；发布后前 1 小时主动回复并追问，撬动二次推流",
      toolId: "writer",
    });
  } else {
    strengths.push(`评论率 ${pct(rates.commentRate)} 达标，话题有讨论度`);
  }

  // 整体互动
  const interactionOk = (rates.interactionRate ?? 0) >= b.interactionRate;
  if (!interactionOk && problems.length >= 2) {
    problems.push({
      area: "互动率",
      severity: "critical",
      evidence: `综合互动率 ${pct(rates.interactionRate)}，低于 ${pct(b.interactionRate)} 参考线`,
      diagnosis: "多项指标同时偏低，问题在内容-人群匹配而非单一环节",
      fix: "回到定位：核对目标人群设定，用体检工具整体排查后再铺量",
      toolId: "audit",
    });
  }

  // 涨粉
  if (followerGrowth <= 0 && interaction > 20) {
    problems.push({
      area: "涨粉",
      severity: "info",
      evidence: `互动 ${interaction} 但涨粉 ${followerGrowth}`,
      diagnosis: "内容被认可但「人」没有记忆点，用户看完即走",
      fix: "固定个人栏目与固定封面模板，结尾预告下期内容",
      toolId: "cover",
    });
  }

  // 沉淀规律
  if (shares > 0 && rates.shareRate !== null && rates.shareRate >= 0.01) {
    rules.push("分享率 ≥1%：内容具备社交货币属性，适合做成系列");
  }
  if (favorites > likes) {
    rules.push("收藏 > 点赞：这是工具型内容的典型特征，优先扩大此类选题占比");
  }
  rules.push(
    `本篇综合表现分 ${clampScore(
      Math.min(50, (rates.likeRate ?? 0) * 1000) +
        Math.min(30, (rates.favoriteRate ?? 0) * 600) +
        Math.min(20, (rates.commentRate ?? 0) * 400),
    )} 分——把每篇的分数记进复盘榜，10 篇后再看均值趋势`,
  );

  const score = clampScore(
    Math.min(50, (rates.likeRate ?? 0) * 1000) +
      Math.min(30, (rates.favoriteRate ?? 0) * 600) +
      Math.min(20, (rates.commentRate ?? 0) * 400),
  );

  const verdict =
    problems.length === 0
      ? `「${input.note?.selectedTitle ?? "该笔记"}」各项指标全部达标（${score} 分），把这篇的结构沉淀为模板复用。`
      : `「${input.note?.selectedTitle ?? "该笔记"}」得分 ${score} 分，最需要先解决「${problems[0].area}」：${problems[0].fix}`;

  return {
    hasData: true,
    totals: { views, likes, favorites, comments, shares, interaction, followerGrowth },
    rates,
    benchmarks: b,
    strengths,
    problems,
    rules,
    verdict,
    score,
  };
}

/** LLM 返回归一化：数值以本地计算为准，LLM 补充诊断文字。 */
export function normalizeNoteDiagnosis(raw: unknown, input: AnalyticsInput): NoteDiagnosis {
  const base = generateNoteDiagnosis(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

  const plan: NoteDiagnosis = { ...base };
  if (typeof o.verdict === "string" && o.verdict.trim()) plan.verdict = o.verdict.trim();
  if (strArr(o.rules).length) plan.rules = strArr(o.rules);

  if (Array.isArray(o.problems) && o.problems.length > 0 && base.hasData) {
    const validAreas: ProblemArea[] = ["曝光", "点击率", "互动率", "收藏转化", "评论互动", "涨粉"];
    const merged: NoteProblem[] = [];
    for (const p of o.problems) {
      if (typeof p !== "object" || p === null) continue;
      const po = p as Record<string, unknown>;
      if (typeof po.area !== "string" || !validAreas.includes(po.area as ProblemArea)) continue;
      const localMatch = base.problems.find((b) => b.area === po.area);
      merged.push({
        area: po.area as ProblemArea,
        severity: (["critical", "warning", "info"] as const).includes(po.severity as Severity)
          ? (po.severity as Severity)
          : (localMatch?.severity ?? "warning"),
        evidence: typeof po.evidence === "string" && po.evidence.trim() ? po.evidence : (localMatch?.evidence ?? ""),
        diagnosis: typeof po.diagnosis === "string" && po.diagnosis.trim() ? po.diagnosis : (localMatch?.diagnosis ?? ""),
        fix: typeof po.fix === "string" && po.fix.trim() ? po.fix : (localMatch?.fix ?? ""),
        toolId: (typeof po.toolId === "string" ? po.toolId : localMatch?.toolId ?? "titles") as ToolId,
      });
    }
    // 本地发现但 LLM 遗漏的问题保留
    for (const bp of base.problems) {
      if (!merged.some((m) => m.area === bp.area)) merged.push(bp);
    }
    if (merged.length > 0) plan.problems = merged;
  }

  return plan;
}
