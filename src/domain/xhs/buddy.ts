/**
 * xhs-buddy 起号总控：判断当前卡点，路由并串起完整运营工作流。
 * 基于账号全量数据（档案/内容/发布/复盘）做确定性诊断，输出到各工具的跳转路径。
 */
import { checkCompliance } from "../compliance";
import type {
  AccountContextInput,
  Severity,
  ToolId,
} from "./types";
import { clampScore } from "./types";

/** 总控输入 = 账号全量上下文 */
export type BuddyInput = AccountContextInput;

export interface BuddyBlocker {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
}

export interface BuddyAction {
  toolId: ToolId;
  title: string;
  reason: string;
  /** 1 = 最优先 */
  priority: number;
  /** 关联卡点的严重度，用于行动排序 */
  severity?: Severity;
}

export type BuddyStage = "冷启动" | "内容储备" | "发布执行" | "数据验证" | "稳定增长";

export interface BuddyReport {
  stage: BuddyStage;
  stageSummary: string;
  /** 档案完整度 0-100 */
  readiness: number;
  blockers: BuddyBlocker[];
  /** 按优先级排序的下一步行动（路由到具体工具） */
  actions: BuddyAction[];
}

const STAGE_SUMMARY: Record<BuddyStage, string> = {
  冷启动: "还没有内容。这个阶段最忌「想清楚再动手」——先按定位产出第一批选题，边发边校准。",
  内容储备: "有草稿但还没发布。草稿不产生任何数据，先把存量内容排期发出去。",
  发布执行: "已开始发布但数据没回填。没有回填就没有复盘，复盘缺位会让后续创作变成盲打。",
  数据验证: "数据开始回流。用单篇诊断找出问题环节，把有效结构沉淀成模板复用。",
  稳定增长: "定位、储备、数据都在正轨。进入放大阶段：复刻爆款结构、固定更新节奏。",
};

/** 本地确定性总控引擎：判断阶段 → 找卡点 → 路由行动。 */
export function generateBuddyReport(input: AccountContextInput): BuddyReport {
  const { profile, notes, records, packages } = input;

  // 档案完整度
  const fields = [
    profile.accountPosition,
    profile.targetAudience,
    profile.productName || profile.productSellingPoints,
    profile.conversionGoal,
    profile.accountName && profile.accountName !== "我的小红书账号" ? profile.accountName : "",
  ];
  const readiness = clampScore((fields.filter((f) => f.trim()).length / fields.length) * 100);

  const publishedNotes = notes.filter((n) => n.status === "published");
  const readyNotes = notes.filter((n) => n.status === "ready");
  const scheduledCount = Object.values(packages).filter(
    (p) => p.status === "pending" && p.scheduledAt,
  ).length;

  // 阶段判定
  let stage: BuddyStage;
  if (notes.length === 0) stage = "冷启动";
  else if (publishedNotes.length === 0 && scheduledCount === 0) stage = "内容储备";
  else if (records.length === 0) stage = "发布执行";
  else if (records.length < 10) stage = "数据验证";
  else stage = "稳定增长";

  const blockers: BuddyBlocker[] = [];
  const actions: BuddyAction[] = [];
  let priority = 1;

  // 行动按「关联卡点严重度 → 插入顺序」排序：严重卡点的行动永远排在前面。
  const addAction = (toolId: ToolId, title: string, reason: string, severity: Severity = "info") => {
    if (actions.some((a) => a.toolId === toolId)) return;
    actions.push({ toolId, title, reason, priority: priority++, severity });
  };

  // 卡点 1：档案不完整
  if (readiness < 100) {
    blockers.push({
      id: "profile-incomplete",
      severity: readiness < 60 ? "critical" : "warning",
      title: `账号档案完整度 ${readiness}%`,
      detail:
        "定位/人群/产品/转化目标是所有生成功能的输入，缺失会导致生成内容泛化、不像「你的账号」。",
    });
    addAction("positioning", "完善账号定位", "先补齐定位要素，再开始批量产出",
      readiness < 60 ? "critical" : "warning");
  }

  // 卡点 2：无内容
  if (notes.length === 0) {
    blockers.push({
      id: "no-content",
      severity: "critical",
      title: "还没有任何内容",
      detail: "起号期建议一次备好 5-10 篇再开更，避免断更；先用热点选题找方向。",
    });
    addAction("hotspot", "生成首批选题", "从热点与常青需求里挑 5 个可写方向", "critical");
    addAction("writer", "写出第一篇笔记", "选一个选题直接成稿", "critical");
  } else if (notes.length < 5) {
    blockers.push({
      id: "low-reserve",
      severity: "warning",
      title: `内容储备仅 ${notes.length} 篇`,
      detail: "起号期每周 3-5 更，储备不足容易断更掉权重。",
    });
    addAction("hotspot", "补充选题库", "批量生成本周可写的选题", "warning");
  }

  // 卡点 3：有稿未发
  if (readyNotes.length > 0 && scheduledCount === 0 && publishedNotes.length === 0) {
    const notPublishingSeverity: Severity = readyNotes.length >= 3 ? "critical" : "warning";
    blockers.push({
      id: "not-publishing",
      severity: notPublishingSeverity,
      title: `${readyNotes.length} 篇待发布内容没有排期`,
      detail: "把待发布内容排上固定时间段，稳定更新比爆发更重要。",
    });
    addAction("layout", "制作图文排版", "把待发笔记拆成 3:4 多页图文再发布", notPublishingSeverity);
  }

  // 卡点 4：发了但没回填数据
  if (publishedNotes.length > 0 && records.length === 0) {
    blockers.push({
      id: "no-records",
      severity: "critical",
      title: "已发布内容的数据还没有回填",
      detail: "发布 48 小时后回填曝光/互动数据，复盘引擎才能定位问题。",
    });
    addAction("analytics", "回填并诊断首篇数据", "知道哪一环掉了，才知道往哪优化", "critical");
  }

  // 卡点 5：数据回流后的指标问题
  if (records.length > 0) {
    const views = records.reduce((s, r) => s + r.viewCount, 0);
    const likes = records.reduce((s, r) => s + r.likeCount, 0);
    const favs = records.reduce((s, r) => s + r.favoriteCount, 0);
    const comments = records.reduce((s, r) => s + r.commentCount, 0);
    const likeRate = views > 0 ? likes / views : 0;
    const favRate = views > 0 ? favs / views : 0;
    const cmtRate = views > 0 ? comments / views : 0;

    if (likeRate < 0.03) {
      const likeSeverity: Severity = likeRate < 0.015 ? "critical" : "warning";
      blockers.push({
        id: "low-like-rate",
        severity: likeSeverity,
        title: `点赞率 ${(likeRate * 100).toFixed(1)}%，低于 3% 参考线`,
        detail: "点击吸引力不足：标题和封面是第一优先级。",
      });
      addAction("titles", "重做爆款标题", "对低互动笔记换钩子重新测试", likeSeverity);
      addAction("cover", "优化封面方案", "首图决定 80% 的点击", likeSeverity);
    }
    if (favRate < 0.03) {
      blockers.push({
        id: "low-fav-rate",
        severity: "warning",
        title: `收藏率 ${(favRate * 100).toFixed(1)}%，低于 3% 参考线`,
        detail: "内容缺少「下次要用」的价值模块。",
      });
      addAction("writer", "增加可收藏干货结构", "清单/步骤/参数表是收藏主力", "warning");
    }
    if (cmtRate < 0.005) {
      blockers.push({
        id: "low-cmt-rate",
        severity: "info",
        title: `评论率 ${(cmtRate * 100).toFixed(2)}%，低于 0.5% 参考线`,
        detail: "结尾加开放式提问，发布后前 1 小时主动回复撬动二次推流。",
      });
    }

    // 数据量足够时引导体检
    if (records.length >= 3) {
      addAction("audit", "做一次账号体检", "多项数据回流后，整体排查比逐篇优化更高效");
    }
  }

  // 卡点 6：合规风险
  let complianceHits = 0;
  for (const n of notes.slice(0, 20)) {
    complianceHits += checkCompliance(`${n.selectedTitle}\n${n.bodyText}`).length;
  }
  if (complianceHits > 0) {
    const complianceSeverity: Severity = complianceHits > 5 ? "critical" : "warning";
    blockers.push({
      id: "compliance",
      severity: complianceSeverity,
      title: `${complianceHits} 处敏感词待处理`,
      detail: "绝对化用语与导流词是限流重灾区，发布前必须清一遍。",
    });
    addAction("analytics", "复盘定位问题笔记", "结合数据优先处理高曝光的问题内容", complianceSeverity);
  }

  // 无卡点时的增长动作
  if (blockers.length === 0) {
    addAction("hotspot", "跟进本周热点", "基础盘稳固后，热点是涨粉杠杆");
    addAction("imaging", "升级系列视觉", "统一视觉模板强化账号记忆点");
  } else if (stage === "冷启动") {
    // 冷启动兜底：即使档案不全也给出可执行动作
    addAction("hotspot", "生成首批选题", "从热点与常青需求里挑 5 个可写方向");
  }

  actions.sort(
    (a, b) =>
      SEVERITY_RANK[a.severity ?? "info"] - SEVERITY_RANK[b.severity ?? "info"] ||
      a.priority - b.priority,
  );

  return {
    stage,
    stageSummary: STAGE_SUMMARY[stage],
    readiness,
    blockers: blockers.sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity],
    ),
    actions: actions.slice(0, 4),
  };
}

const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/** LLM 返回归一化：阶段/分数以本地计算为准，LLM 补充解读文字。 */
export function normalizeBuddyReport(raw: unknown, input: AccountContextInput): BuddyReport {
  const base = generateBuddyReport(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

  const report: BuddyReport = { ...base };
  if (typeof o.stageSummary === "string" && o.stageSummary.trim()) {
    report.stageSummary = o.stageSummary.trim();
  }
  if (strArr(o.blockerNotes).length) {
    // LLM 的补充说明合并进对应卡点 detail
    const notes = strArr(o.blockerNotes);
    report.blockers = base.blockers.map((b, i) =>
      notes[i] ? { ...b, detail: `${b.detail}（补充：${notes[i]}）` } : b,
    );
  }
  return report;
}
