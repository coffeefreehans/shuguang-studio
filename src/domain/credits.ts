/**
 * 平台商业算力积分体系（按业务价值分层定价）
 *
 * 1. 积分面额与商业模型：
 *    - 100 积分 = 1 元人民币（即 1 积分 = 0.01 元 = 1 分钱）
 *    - 新注册用户：赠送 100 积分体验额度（可写 6 篇 AI 笔记或体验约 3 篇全流程创作）
 *    - Pro 专业版：¥39 / 月，包含 1,000 积分 / 月（可写约 66 篇 AI 笔记或 35+ 篇全链路精雕笔记）
 *    - Team 团队版：¥199 / 月，包含 6,000 积分 / 月（满足团队高频矩阵发文）
 *
 * 2. 各功能模块价值积分定额（四档分层，整数扣点）：
 *    - 免费基础 (0 积分)：账号诊断 / 账号体检 / 笔记复盘 / 本地模板与拆词 / 手动创作 / PNG 导出 / 自建 Key
 *    - 轻量辅助 (5 积分)：爆款标题 / AI 热点选题 / AI 搜索拓词 / AI 案例拆解 / AI 封面方案
 *    - 结构方案 (10 积分)：AI 账号定位与简介 / AI 多页 3:4 排版 / AI 系列配图方案
 *    - 核心成稿 (15 积分)：单篇 AI 爆款笔记成稿（一周 7 篇批量流水线 90 积分）
 */

export const FEATURE_CREDITS: Record<string, number> = {
  titles: 5,
  hotspot: 5,
  topics: 5,
  keywords: 5,
  case_extract: 5,
  cover: 5,
  positioning: 10,
  layout: 10,
  imaging: 10,
  writer: 15,
  writer_batch: 90,
  buddy: 0,
  audit: 0,
  analytics: 0,
  render: 0,
  writer_manual: 0,
  custom_key: 0,
};

export interface FeatureCreditRule {
  id: string;
  name: string;
  category: "策划" | "创作" | "制作" | "复盘" | "通用";
  credits: number; // 0 为免费
  isFree: boolean;
  unit: string;
  description: string;
  engine: "free" | "ai" | "free+ai";
}

export const FEATURE_CREDIT_RULES: FeatureCreditRule[] = [
  // 1. 策划阶段
  {
    id: "buddy",
    name: "账号诊断",
    category: "策划",
    credits: 0,
    isFree: true,
    unit: "次",
    description: "结合档案与内容数据判断当前阶段与卡点，纯本地规则引擎",
    engine: "free",
  },
  {
    id: "positioning",
    name: "AI 账号定位与简介",
    category: "策划",
    credits: 10,
    isFree: false,
    unit: "次",
    description: "根据赛道、受众与目标生成一句话定位、主页简介及可直接写的方向（本地模板免费）",
    engine: "free+ai",
  },
  {
    id: "hotspot",
    name: "AI 热点选题挖掘",
    category: "策划",
    credits: 5,
    isFree: false,
    unit: "次",
    description: "结合热帖趋势生成差异化选题候选与开头钩子（本地选题与手动添加免费）",
    engine: "free+ai",
  },
  {
    id: "keywords",
    name: "AI 搜索埋词与拓词",
    category: "策划",
    credits: 5,
    isFree: false,
    unit: "次",
    description: "扩展核心/长尾/场景/人群词并给出标题与正文埋词建议（本地提取免费）",
    engine: "free+ai",
  },
  {
    id: "case_extract",
    name: "AI 爆款案例拆解",
    category: "策划",
    credits: 5,
    isFree: false,
    unit: "次",
    description: "从热榜样本或输入文本中拆解高转化开头钩子与段落骨架",
    engine: "ai",
  },

  // 2. 创作阶段
  {
    id: "titles",
    name: "AI 爆款标题生成",
    category: "创作",
    credits: 5,
    isFree: false,
    unit: "次",
    description: "批量生成多风格标题候选，提供钩子/长度/情绪/具体性四维评分",
    engine: "ai",
  },
  {
    id: "writer",
    name: "AI 爆款笔记成稿",
    category: "创作",
    credits: 15,
    isFree: false,
    unit: "篇",
    description: "产出完整正文、多组候选标题、话题标签、封面文案与首评互动引导",
    engine: "free+ai",
  },
  {
    id: "writer_batch",
    name: "批量生成一周内容 (7篇)",
    category: "创作",
    credits: 90,
    isFree: false,
    unit: "批",
    description: "一次生成 7 篇不同选题的完整图文草稿，比单篇累计更优惠",
    engine: "ai",
  },
  {
    id: "writer_manual",
    name: "手动写作与编辑",
    category: "创作",
    credits: 0,
    isFree: true,
    unit: "篇",
    description: "手动撰写正文、整理标签与保存到内容库，不消耗算力积分",
    engine: "free",
  },

  // 3. 制作阶段
  {
    id: "cover",
    name: "AI 封面卖点与配色方案",
    category: "制作",
    credits: 5,
    isFree: false,
    unit: "次",
    description: "提炼抓眼封面主副文案并推荐视觉配色方案（导出 3:4 图片免费）",
    engine: "free+ai",
  },
  {
    id: "layout",
    name: "AI 多页 3:4 图文排版",
    category: "制作",
    credits: 10,
    isFree: false,
    unit: "次",
    description: "将长文拆解为 4-10 页 3:4 图文卡片结构并支持逐页微调",
    engine: "free+ai",
  },
  {
    id: "imaging",
    name: "AI 系列配图方案与提示词",
    category: "制作",
    credits: 10,
    isFree: false,
    unit: "次",
    description: "生成系列视觉风格指南、统一调色盘与生图提示词",
    engine: "ai",
  },
  {
    id: "render",
    name: "3:4 高清 PNG 图片导出",
    category: "制作",
    credits: 0,
    isFree: true,
    unit: "张",
    description: "渲染导出 1080×1440 高清封面与多页图文卡片，永久免费",
    engine: "free",
  },

  // 4. 诊断与复盘
  {
    id: "audit",
    name: "账号六维体检",
    category: "复盘",
    credits: 0,
    isFree: true,
    unit: "次",
    description: "定位/储备/节奏/执行/数据/合规六维雷达打分与速赢建议",
    engine: "free",
  },
  {
    id: "analytics",
    name: "单篇笔记复盘",
    category: "复盘",
    credits: 0,
    isFree: true,
    unit: "次",
    description: "对照基准线定位点击率、互动率与完读率卡点并沉淀经验",
    engine: "free",
  },
];

/** 获取单个功能的算力积分扣除数 */
export function getFeatureCreditAmount(id: string): number {
  return FEATURE_CREDITS[id] ?? (id.startsWith("writer") ? 20 : 10);
}

/** 获取单个功能的算力积分说明 */
export function getFeatureCredit(id: string): FeatureCreditRule | undefined {
  return FEATURE_CREDIT_RULES.find((f) => f.id === id);
}

/** 格式化显示消耗文案 */
export function formatFeatureCostText(
  featureId: string,
  isCustomKey: boolean = false,
): string {
  if (isCustomKey) return "免扣积分 (自建 Key)";
  const credits = getFeatureCreditAmount(featureId);
  if (credits === 0) return "免费 (0 积分)";
  return `${credits} 积分`;
}
