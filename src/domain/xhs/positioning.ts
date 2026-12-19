/**
 * xhs-positioning 账号定位：拆解赛道、人设、内容支柱，给出长期增长方向。
 * 本地引擎按「赛道 + 人群 + 差异化」确定性产出定位方案；LLM 通道经 normalize 兜底。
 */
import type { ContentGoal } from "../types";
import { clampScore } from "./types";

export interface PositioningInput {
  track: string;
  accountName?: string;
  /** 目标人群描述 */
  audience?: string;
  /** 差异化优势 / 人设素材 */
  strength?: string;
  /** 变现产品 */
  product?: string;
  /** 期望调性 */
  tone?: string;
}

export interface PersonaCard {
  personaName: string;
  oneLiner: string;
  toneTags: string[];
  bioSuggestion: string;
  avatarKeywords: string[];
  doNot: string[];
}

export interface AudienceSegment {
  label: string;
  painPoint: string;
  scenario: string;
  contentHook: string;
}

export interface ContentPillar {
  name: string;
  /** 内容占比 %，全部 pillar 合计为 100 */
  share: number;
  goal: ContentGoal;
  purpose: string;
  exampleTopics: string[];
}

export interface GrowthPhase {
  phase: string;
  focus: string;
  weeklyOutput: string;
  milestone: string;
}

export interface PositioningPlan {
  statement: string;
  positioningFormula: string;
  persona: PersonaCard;
  segments: AudienceSegment[];
  pillars: ContentPillar[];
  differentiation: string[];
  growthPath: GrowthPhase[];
  risks: string[];
}

const TRACK_PERSONAS: Record<string, { name: string; toneTags: string[]; avatar: string[] }> = {
  美妆个护: { name: "懂行闺蜜", toneTags: ["真诚实测", "成分党", "不恰烂饭"], avatar: ["干净妆面", "暖光", "生活感书桌"] },
  家居生活: { name: "会过日子的改造控", toneTags: ["动手派", "预算敏感", "细节控"], avatar: ["居家场景", "自然光", "收纳一角"] },
  母婴育儿: { name: "过来人妈妈", toneTags: ["亲历分享", "安全第一", "情绪稳"], avatar: ["亲子互动", "柔和色调", "真实客厅"] },
  职场教育: { name: "踩坑过来的前辈", toneTags: ["方法论", "效率优先", "说人话"], avatar: ["工位场景", "简洁背景", "笔记本"] },
  旅行探店: { name: "会玩的本地通", toneTags: ["避雷负责", "性价比", "氛围感"], avatar: ["出片机位", "手持咖啡", "路上随拍"] },
  穿搭: { name: "衣柜里的搭配师", toneTags: ["实穿主义", "身材友好", "性价比"], avatar: ["全身镜前", "自然光", "单品平铺"] },
  美食: { name: "嘴刁的干饭人", toneTags: ["真实测评", "不吹不黑", "本地通"], avatar: ["餐桌俯拍", "热气腾腾", "街边小店"] },
  影视娱乐: { name: "不剧透的影评人", toneTags: ["观感优先", "有理有据", "追更党"], avatar: ["影院座位", "暗调氛围", "屏幕微光"] },
  游戏: { name: "技术流玩咖", toneTags: ["硬核实测", "上手指南", "开黑搭子"], avatar: ["设备桌面", "RGB 氛围", "游戏画面"] },
  健身运动: { name: "练出来的自律者", toneTags: ["亲测有效", "循序渐进", "不贩卖焦虑"], avatar: ["健身房", "运动后的汗", "训练计划本"] },
  情感生活: { name: "清醒的观察者", toneTags: ["过来人视角", "不评判", "温柔直接"], avatar: ["暖光室内", "手写笔记", "一杯茶"] },
};

function personaFor(track: string): { name: string; toneTags: string[]; avatar: string[] } {
  return (
    TRACK_PERSONAS[track] ?? {
      name: "靠谱分享者",
      toneTags: ["真实体验", "有据可依", "先说缺点"],
      avatar: ["真人出镜", "统一色调", "固定场景"],
    }
  );
}

/** 本地确定性定位引擎。 */
export function generatePositioningPlan(input: PositioningInput): PositioningPlan {
  const track = input.track.trim() || "综合分享";
  const audience = (input.audience ?? "").trim() || `对${track}感兴趣的新手`;
  const product = (input.product ?? "").trim();
  const strength = (input.strength ?? "").trim();
  const base = personaFor(track);

  const statement = product
    ? `${track}｜帮${audience}选对用好${product}`
    : `${track}｜服务${audience}的实战分享`;

  const persona: PersonaCard = {
    personaName: base.name,
    oneLiner: strength ? `凭借「${strength}」输出真实可抄的${track}参考` : `只发亲测与避坑，做${audience}信任的${track}参考`,
    toneTags: [...base.toneTags, ...((input.tone ?? "").trim() ? [(input.tone ?? "").trim()] : [])],
    bioSuggestion: `${track}实践者 ｜ 只分享验证过的做法 ｜ 关注少走弯路`,
    avatarKeywords: base.avatar,
    doNot: [
      "不接与定位无关的广子",
      "不编造亲测体验",
      "不追无关人群热点",
    ],
  };

  const segments: AudienceSegment[] = [
    {
      label: `新手${audience}`,
      painPoint: "怕踩坑花冤枉钱",
      scenario: "搜入门攻略",
      contentHook: "直接给可照抄的入门步骤",
    },
    {
      label: `进阶${audience}`,
      painPoint: "卡在瓶颈缺方法",
      scenario: "对比方案找提效",
      contentHook: "用前后对比和实测数据说话",
    },
    {
      label: "观望决策型",
      painPoint: product ? `犹豫要不要买${product}` : "担心被割韭菜",
      scenario: "搜真实优缺点",
      contentHook: "先讲缺点和劝退人群",
    },
  ];

  const pillars: ContentPillar[] = [
    {
      name: "干货教程",
      share: 40,
      goal: "教程",
      purpose: "涨粉主力，吃搜索和收藏",
      exampleTopics: [`${track}新手少走弯路指南`, `从零搞定${track}核心步骤`],
    },
    {
      name: "实测种草",
      share: 25,
      goal: "种草",
      purpose: product ? `围绕${product}做实测转化` : "积累选品与种草口碑",
      exampleTopics: [product ? `${product}实测：优点与缺点` : `${track}好物真实横评`],
    },
    {
      name: "避坑观点",
      share: 20,
      goal: "避坑",
      purpose: "立人设、拉评论互动",
      exampleTopics: [`${track}别交这些智商税`],
    },
    {
      name: "个人经验",
      share: 15,
      goal: "经验分享",
      purpose: "强化个人记忆点与信任",
      exampleTopics: [`做${track}以来踩过的坑`],
    },
  ];

  const differentiation = [
    strength ? `突出「${strength}」优势，每篇落到具体细节` : "固定一个特色栏目（如每周实测）",
    "前 3 秒直接给结论或反差",
    "封面统一版式与色调",
  ];

  const growthPath: GrowthPhase[] = [
    {
      phase: "第 1 月 · 冷启动",
      focus: "发满 16 篇测出正反馈方向",
      weeklyOutput: "4 篇（2 教程 + 1 种草 + 1 避坑）",
      milestone: "跑出 1-2 篇小爆款",
    },
    {
      phase: "第 2-3 月 · 放大",
      focus: "复刻爆款结构成系列",
      weeklyOutput: "4 篇（含 1 篇热点跟进）",
      milestone: "粉丝破千、评论稳定互动",
    },
    {
      phase: "第 4-6 月 · 变现",
      focus: product ? `承接${product}转化` : "开启带货或接广合作",
      weeklyOutput: "3 篇精品 + 1 篇互动",
      milestone: "跑通稳定变现闭环",
    },
  ];

  const risks = [
    "少跨赛道乱发，避免标签稀释",
    "看 10 篇均值，不被单篇数据带偏",
    "发布前跑违禁词检查",
  ];

  return {
    statement,
    positioningFormula: `${base.name} × ${audience} × ${track}${product ? `(${product})` : ""}`,
    persona,
    segments,
    pillars,
    differentiation,
    growthPath,
    risks,
  };
}

/** LLM 返回归一化：识别字段逐个覆盖，缺失回退本地结果。 */
export function normalizePositioningPlan(raw: unknown, input: PositioningInput): PositioningPlan {
  const base = generatePositioningPlan(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((s) => s.trim()) : [];

  const plan: PositioningPlan = { ...base };
  if (typeof o.statement === "string" && o.statement.trim()) plan.statement = o.statement.trim();
  if (typeof o.positioningFormula === "string" && o.positioningFormula.trim()) {
    plan.positioningFormula = o.positioningFormula.trim();
  }

  if (typeof o.persona === "object" && o.persona !== null) {
    const p = o.persona as Record<string, unknown>;
    plan.persona = {
      ...base.persona,
      personaName: typeof p.personaName === "string" && p.personaName.trim() ? p.personaName.trim() : base.persona.personaName,
      oneLiner: typeof p.oneLiner === "string" && p.oneLiner.trim() ? p.oneLiner.trim() : base.persona.oneLiner,
      toneTags: strArr(p.toneTags).length ? strArr(p.toneTags) : base.persona.toneTags,
      bioSuggestion: typeof p.bioSuggestion === "string" && p.bioSuggestion.trim() ? p.bioSuggestion.trim() : base.persona.bioSuggestion,
      avatarKeywords: strArr(p.avatarKeywords).length ? strArr(p.avatarKeywords) : base.persona.avatarKeywords,
      doNot: strArr(p.doNot).length ? strArr(p.doNot) : base.persona.doNot,
    };
  }

  if (Array.isArray(o.segments) && o.segments.length > 0) {
    const segs: AudienceSegment[] = [];
    for (const s of o.segments) {
      if (typeof s !== "object" || s === null) continue;
      const so = s as Record<string, unknown>;
      if (typeof so.label !== "string") continue;
      segs.push({
        label: so.label,
        painPoint: typeof so.painPoint === "string" ? so.painPoint : "",
        scenario: typeof so.scenario === "string" ? so.scenario : "",
        contentHook: typeof so.contentHook === "string" ? so.contentHook : "",
      });
    }
    if (segs.length > 0) plan.segments = segs;
  }

  if (Array.isArray(o.pillars) && o.pillars.length > 0) {
    const pillars: ContentPillar[] = [];
    for (const p of o.pillars) {
      if (typeof p !== "object" || p === null) continue;
      const po = p as Record<string, unknown>;
      if (typeof po.name !== "string") continue;
      pillars.push({
        name: po.name,
        share: clampScore(Number(po.share) || 0),
        goal: (typeof po.goal === "string" ? po.goal : "经验分享") as ContentGoal,
        purpose: typeof po.purpose === "string" ? po.purpose : "",
        exampleTopics: strArr(po.exampleTopics),
      });
    }
    // 占比归一化到 100
    const total = pillars.reduce((s, p) => s + p.share, 0);
    if (total > 0) {
      for (const p of pillars) p.share = Math.round((p.share / total) * 100);
    }
    if (pillars.length > 0) plan.pillars = pillars;
  }

  if (strArr(o.differentiation).length) plan.differentiation = strArr(o.differentiation);
  if (strArr(o.risks).length) plan.risks = strArr(o.risks);

  if (Array.isArray(o.growthPath) && o.growthPath.length > 0) {
    const phases: GrowthPhase[] = [];
    for (const g of o.growthPath) {
      if (typeof g !== "object" || g === null) continue;
      const go = g as Record<string, unknown>;
      if (typeof go.phase !== "string") continue;
      phases.push({
        phase: go.phase,
        focus: typeof go.focus === "string" ? go.focus : "",
        weeklyOutput: typeof go.weeklyOutput === "string" ? go.weeklyOutput : "",
        milestone: typeof go.milestone === "string" ? go.milestone : "",
      });
    }
    if (phases.length > 0) plan.growthPath = phases;
  }

  return plan;
}
