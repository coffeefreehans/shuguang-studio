/**
 * 平台商业算力积分体系（按业务价值计费）
 *
 * 1. 积分面额与商业模型：
 *    - 100 积分 = 1 元人民币（即 1 积分 = 0.01 元 = 1 分钱）
 *    - 新注册用户：赠送 100 积分体验额度（可体验 5 篇完整成稿或 10~20 次灵感策划，体验完毕触发升级付费）
 *    - Pro 专业版：¥39 / 月，包含 1,000 积分 / 月（刚好满足单人创作者全月 30~50 篇发文全链路闭环，次月按期续费）
 *    - Team 团队版：¥199 / 月，包含 6,000 积分 / 月（满足代运营团队高频矩阵发文）
 *
 * 2. 各功能模块价值积分定额（整数扣点）：
 *    - 爆款标题工坊: 5 积分 / 次
 *    - 热点选题挖掘: 10 积分 / 次
 *    - SEO 关键词策划: 10 积分 / 次
 *    - 标杆案例结构拆解: 10 积分 / 次
 *    - 封面卖点与视觉方案: 10 积分 / 次
 *    - 多页 3:4 排版方案: 10 积分 / 次
 *    - AI 配图方案与生图 Prompt: 15 积分 / 次
 *    - 单篇爆款笔记成稿: 20 积分 / 篇
 *    - 账号全案定位方案: 50 积分 / 次
 *    - 一周 7 篇批量流水线: 120 积分 / 批
 *    - 起号总控 / 账号体检 / 笔记复盘 / PNG 渲染: 免费 · 0 积分
 *    - 自建 API Key 模式: 全功能免扣平台积分（0 积分）
 */

export const FEATURE_CREDITS: Record<string, number> = {
  titles: 5,
  hotspot: 10,
  keywords: 10,
  case_extract: 10,
  cover: 10,
  layout: 10,
  imaging: 15,
  writer: 20,
  positioning: 50,
  writer_batch: 120,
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
    name: "起号总控教练",
    category: "策划",
    credits: 0,
    isFree: true,
    unit: "次",
    description: "账号全量健康度与卡点诊断，纯本地确定性规则引擎，0 API 消耗",
    engine: "free",
  },
  {
    id: "positioning",
    name: "账号全案定位",
    category: "策划",
    credits: 50,
    isFree: false,
    unit: "次",
    description: "高价值全案交付：一句话定位、人设四件套、4 大内容支柱与 3 个月增长里程碑",
    engine: "ai",
  },
  {
    id: "hotspot",
    name: "热点选题挖掘",
    category: "策划",
    credits: 10,
    isFree: false,
    unit: "次",
    description: "全网热帖趋势分析、切入角度、机会分计算与差异化选题候选（含热榜联动）",
    engine: "ai",
  },
  {
    id: "keywords",
    name: "关键词 SEO 策划",
    category: "策划",
    credits: 10,
    isFree: false,
    unit: "次",
    description: "8-10 个核心/长尾/场景/人群词全矩阵，含各位置埋词指引与竞争度剖析",
    engine: "ai",
  },
  {
    id: "case_extract",
    name: "标杆爆款案例拆解",
    category: "策划",
    credits: 10,
    isFree: false,
    unit: "次",
    description: "从对标链接或正文提炼高转化骨架、开头钩子与排版结构",
    engine: "ai",
  },

  // 2. 创作阶段
  {
    id: "titles",
    name: "爆款标题工坊",
    category: "创作",
    credits: 5,
    isFree: false,
    unit: "次",
    description: "批量生成 6+ 组候选二极管标题、四维评分与点击钩子深度分析",
    engine: "ai",
  },
  {
    id: "writer",
    name: "爆款笔记成稿",
    category: "创作",
    credits: 20,
    isFree: false,
    unit: "篇",
    description: "核心交付物：黄金 3 秒首句破题、手机端短段呼吸感排版、五感具象细节与首评埋雷",
    engine: "free+ai",
  },
  {
    id: "writer_batch",
    name: "批量生成一周内容 (7篇)",
    category: "创作",
    credits: 120,
    isFree: false,
    unit: "批",
    description: "流水线一键产出一周 7 篇不同选题的完整图文草稿与发布物料",
    engine: "ai",
  },
  {
    id: "writer_manual",
    name: "手动写作与排版",
    category: "创作",
    credits: 0,
    isFree: true,
    unit: "篇",
    description: "创作者自由手写正文、打标签存草稿，不消耗算力",
    engine: "free",
  },

  // 3. 制作阶段
  {
    id: "cover",
    name: "封面卖点与文案设计",
    category: "制作",
    credits: 10,
    isFree: false,
    unit: "次",
    description: "提炼极端抓眼封面大字文案（≤10字）、推荐 2-3 套高点击配色视觉方案",
    engine: "free+ai",
  },
  {
    id: "layout",
    name: "多页 3:4 图文排版",
    category: "制作",
    credits: 10,
    isFree: false,
    unit: "次",
    description: "将长文拆解为 4-10 页瀑布流卡片结构（封面/正文/总结/互动）",
    engine: "free+ai",
  },
  {
    id: "imaging",
    name: "AI 配图方案与绘图 Prompt",
    category: "制作",
    credits: 15,
    isFree: false,
    unit: "次",
    description: "系列视觉风格指南、统一调色盘及 Midjourney/SD 生图提示词",
    engine: "ai",
  },
  {
    id: "render",
    name: "3:4 高清 PNG 封面海报导出",
    category: "制作",
    credits: 0,
    isFree: true,
    unit: "张",
    description: "本地服务端无头 Chromium 渲染 1080×1440 高清图片，免额度导出",
    engine: "free",
  },

  // 4. 诊断与复盘
  {
    id: "audit",
    name: "账号六维体检诊断",
    category: "复盘",
    credits: 0,
    isFree: true,
    unit: "次",
    description: "定位/储备/节奏/执行/数据/合规六维雷达打分与速赢策略，免费执行",
    engine: "free",
  },
  {
    id: "analytics",
    name: "单篇笔记数据复盘",
    category: "复盘",
    credits: 0,
    isFree: true,
    unit: "次",
    description: "对照大盘基准线定位卡点问题（点击率/互动率/完读率），免费执行",
    engine: "free",
  },

  // 5. 通用与外接
  {
    id: "custom_key",
    name: "自建 API Key 模式",
    category: "通用",
    credits: 0,
    isFree: true,
    unit: "永久",
    description: "在账号设置中配置自己的 OpenAI / DeepSeek Key，直连生成，平台 0 扣点",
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
