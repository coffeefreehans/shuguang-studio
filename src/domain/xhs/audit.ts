/**
 * xhs-account-audit 账号体检：分析定位、内容表现与增长卡点。
 * 六个维度打分（定位/储备/节奏/执行/数据/合规），输出风险与速赢动作。
 */
import { checkCompliance } from "../compliance";
import type { AccountContextInput, ToolId } from "./types";
import { clampScore } from "./types";

/** 体检输入 = 账号全量上下文 */
export type AuditInput = AccountContextInput;

export type AuditStatus = "good" | "warn" | "bad";

export interface AuditDimension {
  key: string;
  label: string;
  /** 0-100 */
  score: number;
  weight: number;
  status: AuditStatus;
  findings: string[];
  suggestions: string[];
}

export interface AuditReport {
  overallScore: number;
  grade: string;
  summary: string;
  dimensions: AuditDimension[];
  topRisks: string[];
  quickWins: string[];
  /** 最优先行动工具 */
  nextToolId: ToolId;
}

function statusOf(score: number): AuditStatus {
  if (score >= 75) return "good";
  if (score >= 45) return "warn";
  return "bad";
}

/** 本地确定性体检引擎：全部基于账号真实数据计算。 */
export function generateAuditReport(input: AccountContextInput): AuditReport {
  const { profile, notes, records, packages } = input;
  const dimensions: AuditDimension[] = [];

  // 1. 定位清晰度
  const posFields = [
    profile.accountPosition.trim(),
    profile.targetAudience.trim(),
    profile.productName.trim() || profile.productSellingPoints.trim(),
    profile.conversionGoal.trim(),
  ];
  const posFilled = posFields.filter((f) => f.length > 0).length;
  const posScore = clampScore((posFilled / posFields.length) * 100);
  dimensions.push({
    key: "positioning",
    label: "定位清晰度",
    score: posScore,
    weight: 0.2,
    status: statusOf(posScore),
    findings:
      posScore >= 100
        ? ["档案信息完整，定位要素齐全"]
        : [
            `档案缺 ${posFields.length - posFilled} 项关键信息${
              !profile.accountPosition.trim() ? "（账号定位）" : ""
            }${!profile.targetAudience.trim() ? "（目标人群）" : ""}${
              !(profile.productName.trim() || profile.productSellingPoints.trim()) ? "（产品/卖点）" : ""
            }${!profile.conversionGoal.trim() ? "（转化目标）" : ""}`,
          ],
    suggestions:
      posScore >= 75
        ? ["保持定位稳定，避免内容漂移"]
        : ["补全账号档案后重新生成内容，定位是所有生成的输入"],
    });

  // 2. 内容储备
  const noteCount = notes.length;
  const reserveScore = clampScore(Math.min(100, (noteCount / 20) * 100));
  const draftCount = notes.filter((n) => n.status === "draft").length;
  dimensions.push({
    key: "reserve",
    label: "内容储备",
    score: reserveScore,
    weight: 0.15,
    status: statusOf(reserveScore),
    findings: [
      `共 ${noteCount} 篇内容（草稿 ${draftCount} 篇）`,
      noteCount < 5 ? "储备不足 5 篇，难以形成账号标签" : noteCount < 20 ? "储备中等，建议保持每周 3-5 篇" : "储备充足",
    ],
    suggestions:
      noteCount < 10
        ? ["先用热点选题工具批量产出选题，再批量成稿"]
        : ["淘汰连续低互动方向，把精力集中在已验证结构"],
  });

  // 3. 更新节奏（按创建时间估算）
  let cadenceScore = 0;
  let cadenceFinding = "还没有内容，无法评估更新节奏";
  if (notes.length >= 2) {
    const times = notes.map((n) => n.createdAt).sort((a, b) => a - b);
    const spanDays = Math.max(1, (times[times.length - 1] - times[0]) / 86400000);
    const perWeek = (notes.length / spanDays) * 7;
    cadenceScore = clampScore(Math.min(100, perWeek * 25)); // 每周 4 篇 = 满分
    cadenceFinding = `按现有数据约每周 ${perWeek.toFixed(1)} 篇`;
    if (perWeek < 2) cadenceFinding += "，低于起号期建议的每周 3-5 篇";
    else if (perWeek <= 6) cadenceFinding += "，节奏健康";
    else cadenceFinding += "，注意质量优先于数量";
  }
  dimensions.push({
    key: "cadence",
    label: "更新节奏",
    score: cadenceScore,
    weight: 0.15,
    status: statusOf(cadenceScore),
    findings: [cadenceFinding],
    suggestions:
      cadenceScore >= 60
        ? ["固定发布时间段，培养粉丝预期"]
        : ["定一个能坚持的最低周更数（哪怕 2 篇），稳定比爆发重要"],
  });

  // 4. 发布执行
  const publishedCount = notes.filter((n) => n.status === "published").length;
  const readyCount = notes.filter((n) => n.status === "ready").length;
  const scheduledCount = Object.values(packages).filter(
    (p) => p.status === "pending" && p.scheduledAt,
  ).length;
  const execScore = clampScore(
    notes.length === 0 ? 0 : ((publishedCount + scheduledCount * 0.5) / Math.max(1, notes.length)) * 100,
  );
  dimensions.push({
    key: "execution",
    label: "发布执行",
    score: execScore,
    weight: 0.15,
    status: statusOf(execScore),
    findings: [
      `已发布 ${publishedCount} 篇，待发布 ${readyCount} 篇，排期中 ${scheduledCount} 篇`,
      readyCount > 3 ? "积压较多待发布内容，尽快排期发出" : "发布流转正常",
    ],
    suggestions:
      publishedCount === 0
        ? ["草稿不会带来任何数据，先发出去再优化"]
        : ["用发布中心的排期能力锁定固定更新时间"],
  });

  // 5. 数据表现
  let dataScore = 0;
  const dataFindings: string[] = [];
  const dataSuggestions: string[] = [];
  if (records.length > 0) {
    const views = records.reduce((s, r) => s + r.viewCount, 0);
    const likes = records.reduce((s, r) => s + r.likeCount, 0);
    const favs = records.reduce((s, r) => s + r.favoriteCount, 0);
    const comments = records.reduce((s, r) => s + r.commentCount, 0);
    const likeRate = views > 0 ? likes / views : 0;
    const favRate = views > 0 ? favs / views : 0;
    const cmtRate = views > 0 ? comments / views : 0;
    dataScore = clampScore(
      Math.min(50, likeRate * 1000) + Math.min(30, favRate * 600) + Math.min(20, cmtRate * 400),
    );
    dataFindings.push(
      `总曝光 ${views}，点赞率 ${(likeRate * 100).toFixed(1)}%（参考线 3%），收藏率 ${(favRate * 100).toFixed(1)}%（参考线 3%），评论率 ${(cmtRate * 100).toFixed(2)}%`,
    );
    if (likeRate < 0.03) dataSuggestions.push("点赞率偏低：优先优化标题与封面（点击吸引力）");
    if (favRate < 0.03) dataSuggestions.push("收藏率偏低：增加清单/教程类可收藏内容");
    if (cmtRate < 0.005) dataSuggestions.push("评论率偏低：正文结尾加开放式提问");
    if (dataSuggestions.length === 0) dataSuggestions.push("各项指标健康，保持当前内容方向");
  } else {
    dataFindings.push("还没有回填过发布数据，无法评估内容表现");
    dataSuggestions.push("发布后回填数据，复盘引擎才能给出针对性诊断");
  }
  dimensions.push({
    key: "data",
    label: "数据表现",
    score: dataScore,
    weight: 0.25,
    status: statusOf(dataScore),
    findings: dataFindings,
    suggestions: dataSuggestions,
  });

  // 6. 内容合规
  let hits = 0;
  for (const n of notes) {
    hits += checkCompliance(`${n.selectedTitle}\n${n.bodyText}`).length;
  }
  const complianceScore = clampScore(100 - hits * 12);
  dimensions.push({
    key: "compliance",
    label: "内容合规",
    score: complianceScore,
    weight: 0.1,
    status: statusOf(complianceScore),
    findings: [hits === 0 ? "未检出敏感词" : `在 ${hits} 处检出敏感/风险词`],
    suggestions:
      hits > 0
        ? ["到内容库逐篇处理敏感词提示，绝对化用语是限流重灾区"]
        : ["继续保持发布前跑一遍敏感词检查"],
  });

  const overallScore = clampScore(
    dimensions.reduce((s, d) => s + d.score * d.weight, 0),
  );
  const grade =
    overallScore >= 85 ? "优" : overallScore >= 70 ? "良" : overallScore >= 50 ? "中" : "待改进";

  const worst = [...dimensions].sort((a, b) => a.score * a.weight - b.score * b.weight)[0];
  const nextTool: ToolId =
    worst.key === "positioning"
      ? "positioning"
      : worst.key === "reserve"
        ? "hotspot"
        : worst.key === "cadence"
          ? "writer"
          : worst.key === "execution"
            ? "layout"
            : worst.key === "data"
              ? records.length === 0
                ? "analytics"
                : "titles"
              : "analytics";

  const topRisks = dimensions
    .filter((d) => d.status !== "good")
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((d) => `${d.label}（${d.score} 分）：${d.findings[0]}`);

  const quickWins = dimensions
    .filter((d) => d.status !== "good")
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .flatMap((d) => d.suggestions.slice(0, 1));

  const summary =
    overallScore >= 70
      ? `账号整体${grade}（${overallScore} 分），短板在「${worst.label}」，其余维度运转正常。`
      : `账号当前${grade}（${overallScore} 分），最大卡点是「${worst.label}」，建议先集中解决这一项再铺量。`;

  return {
    overallScore,
    grade,
    summary,
    dimensions,
    topRisks: topRisks.length ? topRisks : ["暂无明显风险项"],
    quickWins: quickWins.length ? quickWins : ["保持当前节奏，持续复盘迭代"],
    nextToolId: nextTool,
  };
}

/** LLM 返回归一化：分数与维度始终以本地计算为准，LLM 只补充文字解读。 */
export function normalizeAuditReport(raw: unknown, input: AccountContextInput): AuditReport {
  const base = generateAuditReport(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

  const plan: AuditReport = { ...base };
  if (typeof o.summary === "string" && o.summary.trim()) plan.summary = o.summary.trim();
  if (strArr(o.topRisks).length) plan.topRisks = strArr(o.topRisks).slice(0, 4);
  if (strArr(o.quickWins).length) plan.quickWins = strArr(o.quickWins).slice(0, 4);

  if (Array.isArray(o.dimensions)) {
    const byKey = new Map<string, { findings?: string[]; suggestions?: string[] }>();
    for (const d of o.dimensions) {
      if (typeof d !== "object" || d === null) continue;
      const dobj = d as Record<string, unknown>;
      if (typeof dobj.key !== "string") continue;
      byKey.set(dobj.key, {
        findings: strArr(dobj.findings),
        suggestions: strArr(dobj.suggestions),
      });
    }
    plan.dimensions = base.dimensions.map((d) => {
      const extra = byKey.get(d.key);
      if (!extra) return d;
      return {
        ...d,
        findings: extra.findings?.length ? extra.findings : d.findings,
        suggestions: extra.suggestions?.length ? extra.suggestions : d.suggestions,
      };
    });
  }

  return plan;
}
