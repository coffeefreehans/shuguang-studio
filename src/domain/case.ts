import type { ContentGoal } from "./types";

/**
 * 案例：把「结构（骨架）」「写法（技能）」「案例拆解」三者合并。
 * 一个案例 = 怎么写开头 + 正文骨架 + 写法提示 + 为什么爆 + 可复用/别照搬 + 热度。
 * 系统预置 + 用户自建。
 */
export interface CaseTemplate {
  id: string;
  name: string;
  description: string;
  /** 示例标题（真实案例感，供参考） */
  exampleTitle: string;
  /** 示例赛道 */
  track: string;
  /** 开头钩子模板（含 {product}/{audience} 占位） */
  hook: string;
  /** 正文骨架（含占位） */
  outline: string[];
  /** 写法提示（原「技能」合并进来） */
  writingTips: string;
  why: string;
  reusable: string;
  avoid: string;
  goals: ContentGoal[];
  /** 热度权重（用于热度排行榜，人工经验值） */
  heat: number;
  builtin: boolean;
  /** 来源文章标题（从排行榜文章提炼的案例有值） */
  sourceTitle?: string;
  /** 来源文章原文链接 */
  sourceUrl?: string;
  /** 来源文章作者昵称 */
  sourceAuthor?: string;
  /** 来源文章互动量或热度 */
  sourceHeat?: number;
  /** 来源热榜笔记 ID（用于跳回热榜定位） */
  sourceNoteId?: string;
  /** 来源热榜分类 ID */
  sourceCategory?: string;
}

export type CaseSourceKind = "builtin" | "hot" | "custom";

/** 判断案例来源分类：默认模板 / 热榜拆解 / 自定义 */
export function getCaseCategory(c: CaseTemplate): CaseSourceKind {
  if (c.builtin) return "builtin";
  if (
    Boolean(
      c.sourceTitle ||
        c.sourceUrl ||
        c.sourceNoteId ||
        c.id.startsWith("extracted-"),
    )
  ) {
    return "hot";
  }
  return "custom";
}

/** 从文本中提取首个 http/https 链接 */
export function extractUrlFromText(text: string): string | undefined {
  const match = text.match(/https?:\/\/[^\s<>"'）】]+/i);
  return match ? match[0] : undefined;
}

/** 从小红书链接中提取 24 位笔记 ID */
export function extractNoteIdFromUrl(url: string): string | undefined {
  const match = url.match(/\/(?:explore|discovery\/item)\/([0-9a-f]{24})/i);
  return match ? match[1] : undefined;
}

/** 获取案例可跳转的原文链接（优先 sourceUrl，其次用 sourceNoteId 兜底构造） */
export function getCaseSourceUrl(c: CaseTemplate): string | undefined {
  const raw = c.sourceUrl?.trim();
  if (raw) return raw;
  const noteId = c.sourceNoteId?.trim();
  if (noteId) return `https://www.xiaohongshu.com/explore/${noteId}`;
  return undefined;
}

export const BUILTIN_CASES: CaseTemplate[] = [
  {
    id: "pain-point",
    name: "痛点共鸣型",
    description: "第一句戳中痛点，让读者觉得「这说的就是我」",
    exampleTitle: "为什么你化了妆还是显老？问题出在这两步",
    track: "美妆个护",
    hook: "{audience}是不是也被{product}折磨过？先说最要命的几个问题。",
    outline: [
      "· 痛点：{product}最让人头疼的一点",
      "· 踩坑：我当初在这上面吃过亏",
      "· 方案：正确的做法其实很简单",
      "· 效果：改过来之后的变化",
    ],
    writingTips:
      "开头第一句直接抛痛点不要铺垫；口语短句、句子长短交错；结尾加开放式提问引导评论。",
    why: "完播率高：开头精准命中需求，用户不忍划走",
    reusable: "痛点句 + 代价 + 方案，三段式几乎适用所有赛道",
    avoid: "不要堆砌焦虑，痛点要具体、可解决，否则像贩卖焦虑",
    goals: ["种草", "教程", "经验分享", "避坑"],
    heat: 95,
    builtin: true,
  },
  {
    id: "list",
    name: "清单收藏型",
    description: "分点列出，信息密度高，适合收藏",
    exampleTitle: "平价护肤闭眼入清单，照着买不踩雷",
    track: "美妆个护",
    hook: "关于{product}，这一篇直接给你一份清单，照着做就行。",
    outline: [
      "· 必入：{product}的基础款",
      "· 进阶：预算够再上这个",
      "· 配套：这两个小件别忽略",
      "· 避雷：这一款不推荐",
    ],
    writingTips:
      "每条独立可读、带一句理由；标题用「数字 + 利益点 + 悬念」；结尾加收藏引导。",
    why: "收藏率高：清单是「工具性内容」，用户为了下次用而收藏",
    reusable: "把信息拆成 3-7 条并列点，每条独立可读",
    avoid: "条数过多会稀释重点，每点必须有独立价值",
    goals: ["清单", "教程", "种草"],
    heat: 90,
    builtin: true,
  },
  {
    id: "contrast",
    name: "前后对比型",
    description: "用前后对比或好坏对比制造冲击",
    exampleTitle: "同一瓶精华，用对和用错差别这么大",
    track: "美妆个护",
    hook: "同一件{product}，用对和用错，差别真的很大。",
    outline: [
      "· 之前：{product}的错误用法",
      "· 转折：我发现了关键点",
      "· 之后：正确用法下的效果",
      "· 结论：差就差在这一点",
    ],
    writingTips:
      "对比维度要可量化（价格/效果/时间）；开头直接给反差结论，别铺垫。",
    why: "反转带来情绪和停留时长，反差越具体越可信",
    reusable: "对比维度要可量化（价格/效果/时间）",
    avoid: "不要为了反差夸大，前后对比要有依据",
    goals: ["测评", "种草", "经验分享"],
    heat: 88,
    builtin: true,
  },
  {
    id: "avoid",
    name: "避坑信任型",
    description: "泼冷水、提醒坑，建立信任",
    exampleTitle: "这 4 类人别乱买早 C 晚 A",
    track: "美妆个护",
    hook: "先泼个冷水：{product}不是所有人都适合，这几类人别碰。",
    outline: [
      "· 坑一：{product}最容易踩的坑",
      "· 坑二：别被宣传参数带偏",
      "· 适合谁：这些人可以放心入",
      "· 替代：预算有限这样选",
    ],
    writingTips:
      "敢于说「不」建立信任；标题不超过 20 字、不用绝对化词；给建设性替代方案。",
    why: "信任度高：敢于说「不」的内容更显专业、不恰饭",
    reusable: "「不适合谁」比「适合谁」更能建立信任",
    avoid: "不要一味否定，要有建设性的替代方案",
    goals: ["避坑", "测评", "经验分享"],
    heat: 85,
    builtin: true,
  },
  {
    id: "result",
    name: "结果展示型",
    description: "直接晒结果/数据，用结果说服",
    exampleTitle: "坚持精简护肤 30 天，皮肤状态实录",
    track: "美妆个护",
    hook: "坚持{product}一段时间，结果是这样的，不吹不黑。",
    outline: [
      "· 结果：先看最终效果",
      "· 方法：我具体做了什么",
      "· 关键：这一步最重要",
      "· 提醒：效果因人而异",
    ],
    writingTips:
      "结果要可验证、方法要可复制；不虚构结果、不夸大功效；用第一人称真实细节。",
    why: "结果最有说服力，用户为「可复制的路径」买单",
    reusable: "结果要可验证，方法要可复制",
    avoid: "不虚构结果，功效类内容必须规避绝对化承诺",
    goals: ["经验分享", "教程", "种草"],
    heat: 82,
    builtin: true,
  },
  {
    id: "story",
    name: "亲身经历型",
    description: "讲故事，情绪代入强",
    exampleTitle: "烂脸半年后，我才明白护肤的顺序",
    track: "美妆个护",
    hook: "关于{product}，我有段自己的经历，想讲给你听。",
    outline: [
      "· 起因：当初为什么接触{product}",
      "· 冲突：中间遇到的事",
      "· 转折：我的选择",
      "· 现在：结果和感受",
    ],
    writingTips:
      "用具体场景和真实情绪开场；第一人称短句交错；不要流水账、故事要为观点服务。",
    why: "故事有代入感，人设感强，容易涨粉",
    reusable: "故事要有具体细节和真实情绪，不是流水账",
    avoid: "不要编造经历，故事要为观点服务而不是为煽情而煽情",
    goals: ["经验分享", "探店", "种草"],
    heat: 80,
    builtin: true,
  },
];

export function getCase(id: string): CaseTemplate {
  return BUILTIN_CASES.find((c) => c.id === id) ?? BUILTIN_CASES[0];
}

export function recommendCases(goal: ContentGoal, n = 3): CaseTemplate[] {
  return BUILTIN_CASES.filter((c) => c.goals.includes(goal))
    .sort((a, b) => b.heat - a.heat)
    .slice(0, n);
}

export function caseHeatRanking(): CaseTemplate[] {
  return [...BUILTIN_CASES].sort((a, b) => b.heat - a.heat);
}

export function casePromptText(c: CaseTemplate): string {
  return [
    `结构：${c.name}（${c.description}）`,
    `开头钩子：${c.hook}`,
    `正文骨架：${c.outline.join(" → ")}`,
    `写法要求：${c.writingTips}`,
  ].join("\n");
}

/** 根据被拆解的帖子标题/正文生成案例名称（优先直接使用帖子原标题） */
export function resolveExtractedCaseName(
  title: string,
  body = "",
  categoryLabel = "小红书爆款",
): string {
  const trimmedTitle = title.trim();
  if (trimmedTitle) return trimmedTitle;
  const cleanBody = body.replace(/https?:\/\/\S+/gi, "").trim();
  if (cleanBody) return cleanBody.slice(0, 60);
  const trimmedBody = body.trim();
  if (trimmedBody) return trimmedBody.slice(0, 60);
  return `${categoryLabel}爆款案例`;
}

/** 确定性本地案例拆解（免 Key 降级或测试用） */
export function extractCaseLocal(params: {
  title: string;
  body?: string;
  categoryLabel?: string;
  heatScore?: number;
  sourceUrl?: string;
  authorName?: string;
  sourceNoteId?: string;
  sourceCategory?: string;
}): CaseTemplate {
  const {
    title,
    body = "",
    categoryLabel = "小红书爆款",
    heatScore = 88,
    sourceUrl,
    authorName,
    sourceNoteId,
    sourceCategory,
  } = params;
  const fullText = `${title} ${body}`;
  const resolvedUrl = sourceUrl?.trim() || extractUrlFromText(fullText);
  const resolvedNoteId =
    sourceNoteId?.trim() || (resolvedUrl ? extractNoteIdFromUrl(resolvedUrl) : undefined);
  const isQuestion = fullText.includes("？") || fullText.includes("?") || fullText.includes("为什么") || fullText.includes("怎么");
  const isList = /\d+/.test(fullText) || fullText.includes("清单") || fullText.includes("盘点") || fullText.includes("合集");
  const isAvoid = fullText.includes("别") || fullText.includes("避坑") || fullText.includes("后悔") || fullText.includes("劝退");

  const name = resolveExtractedCaseName(title, body, categoryLabel);
  const resolvedSourceTitle = title.trim() || name;
  let description = "精准命中读者痛点与利益点的高互动结构";
  let hook = "{audience}，今天直接说透关于{product}的关键要点，别再走弯路。";
  let outline = [
    "· 痛点引入：直击读者最关心的场景问题",
    "· 核心方案：引出 {product} 的关键价值与解法",
    "· 实操细节：给出具体可执行的 1-2 点建议",
    "· 总结避坑：提醒使用注意事项与适合人群",
  ];
  let why = "标题悬念感强，切中目标人群痛点，结构清晰易读";
  let reusable = "痛点引入 + 价值方案 + 行动建议的三段式结构";
  let avoid = "避免空泛说理，要有具体的场景和对比";
  const goals: ContentGoal[] = ["种草", "经验分享"];

  if (isAvoid) {
    description = "以反常规劝退或避坑切入，快速建立高信任感";
    hook = "先劝退一句：关于{product}这几类人千万别盲目跟风！";
    outline = [
      "· 踩坑警示：很多人在{product}上容易忽略的致命缺点",
      "· 真实剖析：为什么会出现这些问题，别被吹捧带偏",
      "· 适合人群：真正适合用{product}的是哪类人",
      "· 替代方案：预算或需求不同时的正确解法",
    ];
    why = "敢于指出问题能快速建立真实专业人设，激发强共鸣与评论争论";
    reusable = "负面预警 + 原理解析 + 正确归位";
    avoid = "不要恶意抹黑，要有理有据给出建设性替代方案";
    goals.push("避坑", "测评");
  } else if (isList) {
    description = "数字量化、分点推进，极具工具价值和收藏动机";
    hook = "熬夜整理的{product}全套干货清单，建议先收藏再看！";
    outline = [
      "· 必看要点1：新手入门最关键的第一步",
      "· 进阶要点2：提升效果的核心技巧与搭配",
      "· 隐藏用法3：很多人不知道的高阶细节",
      "· 选购建议：{product}这样挑绝不踩雷",
    ];
    why = "信息密度高，数字明确，读者会为了后续查阅而主动收藏转发";
    reusable = "数字 + 清单条目 + 收藏引导";
    avoid = "条数不要超过 5 条，每条必须有实质信息";
    goals.push("清单", "教程");
  } else if (isQuestion) {
    description = "提出普遍困惑，制造认知反差并给出一针见血的答案";
    hook = "为什么你用{product}总觉得没效果？90%的人都搞错了顺序！";
    outline = [
      "· 抛出问题：大多数人最常见的错误习惯",
      "· 揭示真相：造成效果差异的底层逻辑",
      "· 正确做法：手把手教你如何最大化发挥{product}价值",
      "· 互动提问：大家平时都是怎么操作的？",
    ];
    why = "疑问引发好奇心，指出普遍错误让读者产生自查心理，停留时长高";
    reusable = "普遍痛点疑问 + 错误归因 + 纠偏指南";
    avoid = "问题要真实普遍，不要故弄玄虚问伪需求";
    goals.push("教程", "经验分享");
  }

  return {
    id: `extracted-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    description,
    exampleTitle: resolvedSourceTitle,
    track: categoryLabel,
    hook,
    outline,
    writingTips: "第一句直接抛出结论或冲突，口语短句，每段不超过3行，结尾留开放式问题引导评论。",
    why,
    reusable,
    avoid,
    goals: Array.from(new Set(goals)),
    heat: Math.min(100, Math.max(70, Math.round(heatScore > 1000 ? 90 + Math.log10(heatScore) : heatScore))),
    builtin: false,
    sourceTitle: resolvedSourceTitle,
    sourceUrl: resolvedUrl,
    sourceAuthor: authorName,
    sourceHeat: heatScore,
    sourceNoteId: resolvedNoteId,
    sourceCategory: sourceCategory?.trim() || undefined,
  };
}
