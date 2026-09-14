/**
 * xhs-cover 封面制作：提炼核心卖点、推荐视觉风格、给出首图点击率要点。
 * 输出可直接交给设计/绘图的封面方案。
 */
import type { ContentGoal } from "../types";
import { clampScore } from "./types";

export interface CoverInput {
  /** 笔记标题或主题 */
  title: string;
  goal: ContentGoal;
  track: string;
  /** 已有封面文案（可选，用于优化而非另起） */
  coverText?: string;
  productName?: string;
}

export interface CoverStyle {
  name: string;
  description: string;
  /** 版式说明 */
  layout: string;
  bgColors: string[];
  textColor: string;
  elements: string[];
  fit: string;
  matchScore: number;
}

export interface CoverPlan {
  /** 核心卖点一句话 */
  sellingPoint: string;
  /** 封面主文案候选（≤10 字） */
  headlineOptions: string[];
  /** 副文案候选 */
  subheadlines: string[];
  /** 推荐视觉风格（按匹配度排序） */
  styles: CoverStyle[];
  layoutTips: string[];
  ctrTips: string[];
}

const GOAL_STYLES: Record<ContentGoal, Array<{ name: string; description: string; layout: string; bg: string[]; text: string; elements: string[]; fit: string; base: number }>> = {
  种草: [
    { name: "产品实拍大字报", description: "真实产品图 + 大字卖点，最直接的种草首图", layout: "产品占画面 2/3，文案压在留白处", bg: ["#FFF1E8", "#FDE8D0"], text: "#B4552D", elements: ["产品特写", "手持场景", "价格标签贴纸"], fit: "单品种草、好物分享", base: 92 },
    { name: "前后对比拼图", description: "左右分屏对比，反差制造点击欲", layout: "左右 5:5 分屏，中间竖线分隔 + 箭头", bg: ["#F6F6F4"], text: "#333333", elements: ["使用前", "使用后", "对比箭头"], fit: "效果类产品、改造类内容", base: 88 },
  ],
  教程: [
    { name: "步骤预览九宫格", description: "小图预览步骤，暗示信息密度高", layout: "上标题下 3×N 步骤缩略图", bg: ["#EEF4FF", "#E8F0FE"], text: "#2C4A8A", elements: ["步骤编号", "序号圆点", "成果小图"], fit: "手把手教程、攻略合集", base: 90 },
    { name: "笔记手账风", description: "手写体 + 荧光笔标注，亲切有干货感", layout: "横线本底纹，重点词荧光笔高亮", bg: ["#FDFBF2", "#FFFDE7"], text: "#5B5340", elements: ["手写标题", "荧光标记", "胶带贴纸"], fit: "学习方法、经验整理", base: 84 },
  ],
  避坑: [
    { name: "警示红黑榜", description: "红色警示符号 + 黑名单排版，情绪冲击强", layout: "顶部警示条，下方红黑并列", bg: ["#FFF0F0", "#FFE8E8"], text: "#C0392B", elements: ["⚠️ 符号", "❌ 打叉", "红线划除"], fit: "避坑、劝退、智商税盘点", base: 91 },
    { name: "素色质问式", description: "纯底色 + 一句质问，靠文案本身抓人", layout: "居中大字，上下留白", bg: ["#F5F5F0"], text: "#222222", elements: ["一句质问", "小字补充"], fit: "观点型避坑、行业真相", base: 83 },
  ],
  测评: [
    { name: "数据表格风", description: "表格/评分卡呈现，专业可信", layout: "顶部产品图，下方评分表", bg: ["#F0F4F1", "#EDF2EF"], text: "#2F5245", elements: ["星级评分", "维度标签", "推荐指数"], fit: "横向测评、选购指南", base: 89 },
    { name: "全家福阵列", description: "多产品平铺陈列，暗示横向对比", layout: "产品平铺满铺，角落放结论标签", bg: ["#FAFAFA"], text: "#444444", elements: ["产品阵列", "编号角标", "结论贴纸"], fit: "多款对比、集合测评", base: 85 },
  ],
  清单: [
    { name: "清单卡片风", description: "清单条目直接外显，收藏动机强", layout: "标题在上，勾选框列表在下", bg: ["#F3F0FA", "#EDE9F7"], text: "#4A3B7C", elements: ["✅ 勾选框", "序号", "分类标签"], fit: "好物清单、攻略合集", base: 93 },
    { name: "目录索引风", description: "像杂志目录一样列出看点", layout: "左标题右条目，行间虚线分隔", bg: ["#FBF7EF"], text: "#6B5637", elements: ["目录编号", "虚线分隔", "页码感数字"], fit: "长文导读、合集导航", base: 82 },
  ],
  探店: [
    { name: "氛围大图压字", description: "高质量场景图 + 底部渐变压字", layout: "整图铺满，下 1/3 渐变黑底白字", bg: ["#2B2B33"], text: "#FFFFFF", elements: ["场景大图", "人均价格角标", "定位标签"], fit: "探店打卡、旅行目的地", base: 90 },
    { name: "拍立得拼贴", description: "多张小图拼贴，生活感强", layout: "3-4 张拍立得斜排，手写体标注", bg: ["#FFF9F0"], text: "#7A6A55", elements: ["拍立得相框", "胶带", "手写标注"], fit: "探店合集、周末行程", base: 84 },
  ],
  经验分享: [
    { name: "真人出镜故事型", description: "真实人像 + 故事标题，人设感强", layout: "人物占 2/3，标题在留白侧", bg: ["#FDF4F1"], text: "#9C4A38", elements: ["真人表情", "时间线标签", "情绪关键词"], fit: "成长记录、亲身经历", base: 87 },
    { name: "日记时间轴", description: "时间轴排版，暗示长期记录", layout: "纵向时间轴，节点配小图", bg: ["#F4F7F5"], text: "#3E5C50", elements: ["日期节点", "变化小图", "手写批注"], fit: "坚持记录、变化对比", base: 81 },
  ],
};

/** 本地确定性封面方案引擎。 */
export function generateCoverPlan(input: CoverInput): CoverPlan {
  const title = input.title.trim() || input.track;
  const product = (input.productName ?? "").trim();
  const existing = (input.coverText ?? "").trim();

  const sellingPoint = product
    ? `${product}：${goalValueLine(input.goal)}`
    : goalValueLine(input.goal);

  const headlineOptions = buildHeadlines(title, input.goal, existing);
  const subheadlines = [
    `亲测${input.track}｜真实体验`,
    "看完再决定，不踩雷",
    "细节都在正文",
  ];

  const styles = GOAL_STYLES[input.goal].map((s) => ({
    name: s.name,
    description: s.description,
    layout: s.layout,
    bgColors: s.bg,
    textColor: s.text,
    elements: s.elements,
    fit: s.fit,
    matchScore: clampScore(s.base),
  }));

  const layoutTips = [
    "主文案不超过 10 字，字号要占画面宽度 70% 以上，手机缩略图下仍可读。",
    "文字与背景对比度 ≥ 4.5:1；浅底深字或深底白字，避免花纹背景压字。",
    "封面统一模板：固定标题位置 + 固定色调，主页九宫格整体即人设。",
  ];

  const ctrTips = [
    "首图决定 80% 的点击：先定封面再写正文，标题与封面文案互补不重复。",
    "加入「身份词」（新手/学生党/打工人）让目标用户一眼对号入座。",
    "数字与价格是天然钩子：「5 个」「百元内」「30 天」直接放大。",
    existing
      ? `你已有封面文案「${existing}」，建议保留核心词，把字数压缩到 10 字内。`
      : "同一篇笔记可准备 2 版封面做 A/B 测试，用点击率数据定稿。",
  ];

  return {
    sellingPoint,
    headlineOptions,
    subheadlines,
    styles,
    layoutTips,
    ctrTips,
  };
}

function goalValueLine(goal: ContentGoal): string {
  switch (goal) {
    case "种草": return "用过才知道值不值，优缺点一次说清";
    case "教程": return "从零到会，一篇讲透";
    case "避坑": return "先看这篇，少交一笔智商税";
    case "测评": return "同价位横评，数据说话";
    case "清单": return "一份清单解决选择困难";
    case "探店": return "真实体验报告，含避雷项";
    case "经验分享": return "亲历者复盘，方法可复制";
  }
}

function buildHeadlines(title: string, goal: ContentGoal, existing: string): string[] {
  const out: string[] = [];
  const push = (s: string) => {
    const clean = s.trim();
    if (clean && !out.includes(clean) && [...clean].length <= 12) out.push(clean);
  };

  if (existing) push(existing);
  push(title.length <= 10 ? title : title.slice(0, 10));

  switch (goal) {
    case "种草":
      push("真的值得入");
      push("用了一个月");
      push("优缺点全说");
      break;
    case "教程":
      push("保姆级教程");
      push("看这1篇就够");
      push("从零开始");
      break;
    case "避坑":
      push("别急着买");
      push("5个坑别踩");
      push("先看完这篇");
      break;
    case "测评":
      push("深度测评");
      push("谁更值得买");
      push("数据说话");
      break;
    case "清单":
      push("照着抄就行");
      push("闭眼入清单");
      push("建议收藏");
      break;
    case "探店":
      push("值得排队吗");
      push("人均只要XX");
      push("真实体验");
      break;
    case "经验分享":
      push("我的真实经验");
      push("30天变化");
      push("踩坑总结");
      break;
  }
  return out.slice(0, 5);
}

/** LLM 返回归一化。 */
export function normalizeCoverPlan(raw: unknown, input: CoverInput): CoverPlan {
  const base = generateCoverPlan(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const isHexColor = (v: string) => /^#[0-9a-fA-F]{3,8}$/.test(v.trim());
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
  const colorArr = (v: unknown, fallback: string[]): string[] => {
    const colors = strArr(v).filter(isHexColor);
    return colors.length ? colors : fallback;
  };

  const plan: CoverPlan = { ...base };
  if (typeof o.sellingPoint === "string" && o.sellingPoint.trim()) {
    plan.sellingPoint = o.sellingPoint.trim();
  }
  if (strArr(o.headlineOptions).length) plan.headlineOptions = strArr(o.headlineOptions).slice(0, 6);
  if (strArr(o.subheadlines).length) plan.subheadlines = strArr(o.subheadlines).slice(0, 5);

  if (Array.isArray(o.styles) && o.styles.length > 0) {
    const styles: CoverStyle[] = [];
    for (const s of o.styles) {
      if (typeof s !== "object" || s === null) continue;
      const so = s as Record<string, unknown>;
      if (typeof so.name !== "string") continue;
      styles.push({
        name: so.name,
        description: typeof so.description === "string" ? so.description : "",
        layout: typeof so.layout === "string" ? so.layout : "",
        bgColors: colorArr(so.bgColors, ["#F7F7F7"]),
        textColor: isHexColor(String(so.textColor ?? "")) ? String(so.textColor).trim() : "#333333",
        elements: strArr(so.elements),
        fit: typeof so.fit === "string" ? so.fit : "",
        matchScore: clampScore(Number(so.matchScore) || 75),
      });
    }
    if (styles.length > 0) plan.styles = styles;
  }

  if (strArr(o.layoutTips).length) plan.layoutTips = strArr(o.layoutTips);
  if (strArr(o.ctrTips).length) plan.ctrTips = strArr(o.ctrTips);
  return plan;
}
