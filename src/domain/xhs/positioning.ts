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
    ? `帮${audience}用对${product}的${base.name}，专注${track}的实操与避坑`
    : `${track}领域里最懂${audience}的${base.name}，只分享自己验证过的做法`;

  const persona: PersonaCard = {
    personaName: base.name,
    oneLiner: strength
      ? `靠「${strength}」建立信任，做${audience}最先想到的${track}参考`
      : `以「亲测 + 说缺点」立人设，做${audience}信得过的${track}参考`,
    toneTags: [...base.toneTags, ...((input.tone ?? "").trim() ? [(input.tone ?? "").trim()] : [])],
    bioSuggestion: `${track}重度实践者 ｜ 只发自己验证过的 ｜ 关注我，少走弯路`,
    avatarKeywords: base.avatar,
    doNot: [
      "不要接与定位无关的广告，一次掉粉两次塌房",
      "不要编造体验，翻车成本远高于流量收益",
      "不要追与人群无关的热点，稀释账号标签",
    ],
  };

  const segments: AudienceSegment[] = [
    {
      label: `刚入门的${audience}`,
      painPoint: `不知道${track}从哪开始，怕花冤枉钱`,
      scenario: "刷到攻略就收藏，但迟迟不敢下手",
      contentHook: `"新手别抄老手的作业"，给一份能直接照做的入门路径`,
    },
    {
      label: `已经上手、想进阶的${audience}`,
      painPoint: "卡在瓶颈期，网上信息太碎不成体系",
      scenario: "愿意为效果付费，但需要被说服",
      contentHook: `用前后对比和具体数据说话，证明「这一步才是关键」`,
    },
    {
      label: "观望犹豫型",
      painPoint: product ? `纠结要不要买${product}，怕被割韭菜` : "怕踩雷，想先看真实评价",
      scenario: "搜索关键词做功课，信任真实长文",
      contentHook: `敢说缺点和「不适合谁」，用劝退建立信任`,
    },
  ];

  const pillars: ContentPillar[] = [
    {
      name: "干货教程",
      share: 40,
      goal: "教程",
      purpose: "涨粉主力：解决具体问题，攒收藏和搜索流量",
      exampleTopics: [
        `${track}入门第一步，90%的人做错`,
        `手把手：从零开始搞定${track}`,
      ],
    },
    {
      name: "好物/产品种草",
      share: 25,
      goal: "种草",
      purpose: product ? `变现主线：围绕${product}做真实测评与场景演示` : "变现预演：真实测评积累选品口碑",
      exampleTopics: [
        product ? `${product}真实使用一个月，优缺点都说` : `${track}好物实测，这几点要注意`,
        `同价位横评：到底哪款值得入`,
      ],
    },
    {
      name: "避坑/观点",
      share: 20,
      goal: "避坑",
      purpose: "立人设：敢说真话，制造评论区讨论",
      exampleTopics: [
        `${track}的智商税清单，别再交了`,
        `劝退帖：这几类人真的不适合`,
      ],
    },
    {
      name: "个人故事",
      share: 15,
      goal: "经验分享",
      purpose: "粘性：让粉丝记住「人」而不只是内容",
      exampleTopics: [
        `我做${track}这一年踩过的坑`,
        `坚持30天的真实变化记录`,
      ],
    },
  ];

  const differentiation = [
    strength ? `核心差异：${strength}——每篇内容都要体现这一点` : "差异化建议：选定一个可复用的固定栏目（如每周实测），让人提起某个需求就想到你",
    "表达差异：开头 3 秒直接给结论或反差，不用铺垫",
    "视觉差异：封面统一模板 + 固定色调，主页九宫格即人设",
  ];

  const growthPath: GrowthPhase[] = [
    {
      phase: "第 1 个月 · 冷启动",
      focus: "按内容支柱发满 16-20 篇，跑通选题→发布→复盘闭环",
      weeklyOutput: "4-5 篇（2 教程 + 1 种草 + 1 避坑）",
      milestone: "找到 1-2 篇小爆款（互动明显高于均值），确定主打方向",
    },
    {
      phase: "第 2-3 个月 · 放大验证",
      focus: "复刻爆款结构做成系列，强化账号标签",
      weeklyOutput: "4-5 篇，其中 1 篇热点跟进",
      milestone: "粉丝破千，出现稳定评论区互动",
    },
    {
      phase: "第 4-6 个月 · 变现启动",
      focus: product ? `围绕${product}做转化型内容，接洽同赛道合作` : "开启带货/接广变现，保持干货比例不下降",
      weeklyOutput: "3-4 篇精品 + 1 篇互动型",
      milestone: "形成稳定变现路径，粉丝结构匹配目标人群",
    },
  ];

  const risks = [
    "定位漂移：连续 3 篇偏离主赛道时，及时拉回内容支柱",
    "数据误导：单篇爆不代表方向对，看 10 篇均值再下结论",
    "合规风险：功效、绝对化用语是限流重灾区，发布前跑敏感词检查",
  ];

  return {
    statement,
    positioningFormula: `我是（${base.name}）+ 为（${audience}）+ 提供（${track}${product ? `·${product}` : ""}）+ 差异点（${strength || "亲测说缺点"}）`,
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
