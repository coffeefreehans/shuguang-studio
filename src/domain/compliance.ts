export interface ComplianceIssue {
  word: string;
  suggestion: string;
  replacement?: string;
  level?: "error" | "warn";
  category?: string;
  count?: number;
}

export interface ComplianceRule {
  word: string;
  suggestion: string;
  replacement: string;
  level: "error" | "warn";
  category: string;
}

/**
 * 小红书与新广告法核心敏感/风险词库。
 * 覆盖：新广告法极限词、医疗功效夸大、虚假背书、站外违规导流与营销违规。
 */
export const COMPLIANCE_RULES: ComplianceRule[] = [
  // 1. 绝对化 / 极限词
  { word: "最", suggestion: "避免绝对化用语，改为「更」或具体体验描述", replacement: "更", level: "warn", category: "新广告法极限词" },
  { word: "第一", suggestion: "避免绝对化排名，改为「口碑好」「自用常备」", replacement: "常备", level: "error", category: "新广告法极限词" },
  { word: "顶级", suggestion: "改为「高品质」「质感出众」等客观描述", replacement: "高品质", level: "warn", category: "新广告法极限词" },
  { word: "绝对", suggestion: "改为「比较稳妥」「相对实用」等留有余地的表述", replacement: "相对", level: "warn", category: "新广告法极限词" },
  { word: "永久", suggestion: "改为「长期」「长效」", replacement: "长期", level: "warn", category: "新广告法极限词" },
  { word: "百分百", suggestion: "改为「几乎」「大部分」或直接陈述体验", replacement: "几乎", level: "error", category: "新广告法极限词" },
  { word: "100%", suggestion: "改为客观事实数据或比例描述", replacement: "多数", level: "error", category: "新广告法极限词" },
  { word: "万能", suggestion: "删除夸张表述，改为「多场景适用」", replacement: "多场景适用", level: "warn", category: "新广告法极限词" },
  { word: "唯一", suggestion: "改为「少见」「少数」", replacement: "少数", level: "error", category: "新广告法极限词" },
  { word: "全网首家", suggestion: "涉及无法证明的排他证明，建议修改", replacement: "诚意推荐", level: "error", category: "新广告法极限词" },
  { word: "全网第一", suggestion: "涉嫌虚假排位，建议修改", replacement: "深受喜爱", level: "error", category: "新广告法极限词" },
  { word: "独家秘方", suggestion: "夸大宣传风险，改为「个人使用技巧」", replacement: "个人私藏技巧", level: "warn", category: "新广告法极限词" },
  { word: "终极", suggestion: "避免极限词，改为「综合」", replacement: "综合", level: "warn", category: "新广告法极限词" },
  { word: "绝无仅有", suggestion: "改为「十分难得」「小众特别」", replacement: "十分难得", level: "error", category: "新广告法极限词" },

  // 2. 医疗 / 功效夸大
  { word: "根治", suggestion: "功效类内容避免绝对化承诺，改为「日常缓解」「改善」", replacement: "舒缓改善", level: "error", category: "医疗功效风险" },
  { word: "疗效", suggestion: "普通食品/化妆品不得宣称药用疗效，改为「使用体验」", replacement: "使用体会", level: "error", category: "医疗功效风险" },
  { word: "暴瘦", suggestion: "身材焦虑与虚假承诺违规词，改为「健康轻盈」", replacement: "轻盈体态", level: "error", category: "医疗功效风险" },
  { word: "神药", suggestion: "严重夸大宣传违规词，严禁使用", replacement: "宝藏好物", level: "error", category: "医疗功效风险" },
  { word: "立竿见影", suggestion: "虚假夸大即时功效，改为「持续使用更有体会」", replacement: "渐渐看到改变", level: "warn", category: "医疗功效风险" },
  { word: "包治", suggestion: "医疗虚假宣传，禁止使用", replacement: "辅助缓解", level: "error", category: "医疗功效风险" },
  { word: "排毒养颜", suggestion: "涉嫌伪科学夸大，改为「规律作息，焕发好气色」", replacement: "养出好气色", level: "warn", category: "医疗功效风险" },
  { word: "返老还童", suggestion: "虚假逆龄宣传，改为「保持年轻状态」", replacement: "保持年轻态", level: "error", category: "医疗功效风险" },

  // 3. 权威欺诈 / 虚假背书
  { word: "国家级", suggestion: "严禁使用国家机关/国家级等权威背书表述", replacement: "行业前沿", level: "error", category: "虚假背书" },
  { word: "央视推荐", suggestion: "未获官方商业授权的媒体背书属侵权夸大，建议删除", replacement: "热门媒体关注", level: "error", category: "虚假背书" },
  { word: "特供", suggestion: "属于国家明令禁止用于广告宣传的词汇", replacement: "专属定制", level: "error", category: "虚假背书" },
  { word: "专供", suggestion: "属于国家明令禁止用于广告宣传的词汇", replacement: "专享设计", level: "error", category: "虚假背书" },
  { word: "免检", suggestion: "属于国家明令禁止宣传的内容", replacement: "严格质检", level: "error", category: "虚假背书" },

  // 4. 违规导流 / 站外敏感词
  { word: "加微信", suggestion: "站外导流高危词，改为「主页有说明」或「留言互动」", replacement: "主页有惊喜", level: "error", category: "导流违规" },
  { word: "加V", suggestion: "站外引流黑话，极易判定违规，改为「看主页」", replacement: "看主页", level: "error", category: "导流违规" },
  { word: "V信", suggestion: "变相谐音导流，会被算法识别过滤", replacement: "主页", level: "error", category: "导流违规" },
  { word: "VX", suggestion: "站外导流缩写，容易被吞贴", replacement: "主页", level: "error", category: "导流违规" },
  { word: "私信领", suggestion: "容易触发诱导私信限流，改为「留言分享」", replacement: "留言分享", level: "warn", category: "导流违规" },
  { word: "私我", suggestion: "诱导私信高频词，建议改为「评论区留言」", replacement: "评论区交流", level: "warn", category: "导流违规" },
  { word: "点击链接", suggestion: "外部链接导流风险高，建议删除", replacement: "查看详情", level: "error", category: "导流违规" },
  { word: "免费领取", suggestion: "营销导流用语，易被判定营销低质，建议弱化", replacement: "打包整理了资料", level: "warn", category: "导流违规" },
  { word: "好评返现", suggestion: "电商平台严打操纵评价行为，禁止提及", replacement: "分享使用感受", level: "error", category: "营销违规" },
  { word: "返现", suggestion: "涉嫌诱导交易与刷单，建议删除", replacement: "福利优惠", level: "error", category: "营销违规" },
  { word: "刷单", suggestion: "平台严厉打击违法违规行为，严禁提及", replacement: "体验评价", level: "error", category: "营销违规" },
  { word: "兼职赚钱", suggestion: "涉嫌灰产兼职/黑灰产引流，极易封号", replacement: "技能副业提升", level: "error", category: "营销违规" },
  { word: "躺赚", suggestion: "涉嫌夸大赚钱诱导，建议删除", replacement: "建立可持续被动收益", level: "error", category: "营销违规" },
  { word: "扫码进群", suggestion: "站外导流社群高风险，建议删除", replacement: "交流讨论", level: "error", category: "导流违规" },
  { word: "拼多多", suggestion: "站外竞品电商平台，公域敏感，建议改称「某拼」或「电商平台」", replacement: "电商平台", level: "warn", category: "导流违规" },
  { word: "淘宝", suggestion: "站外电商敏感词，公域建议隐去具体平台", replacement: "橙色软件", level: "warn", category: "导流违规" },
];

export function checkCompliance(text: string): ComplianceIssue[] {
  const hits: ComplianceIssue[] = [];
  const seen = new Set<string>();

  for (const rule of COMPLIANCE_RULES) {
    if (text.includes(rule.word) && !seen.has(rule.word)) {
      seen.add(rule.word);
      // 计算命中频次
      const regex = new RegExp(escapeRegExp(rule.word), "g");
      const matches = text.match(regex);
      const count = matches ? matches.length : 1;

      hits.push({
        word: rule.word,
        suggestion: rule.suggestion,
        replacement: rule.replacement,
        level: rule.level,
        category: rule.category,
        count,
      });
    }
  }

  return hits;
}

/**
 * 将命中违规词单项一键替换为合规推荐词
 */
export function replaceComplianceIssue(text: string, word: string, replacement: string): string {
  if (!text || !word) return text;
  return text.split(word).join(replacement);
}

/**
 * 一键合规自动修稿：将所有命中的违规词批量替换为推荐安全词
 */
export function autoFixCompliance(text: string): { fixedText: string; replacedCount: number } {
  let result = text;
  let count = 0;

  for (const rule of COMPLIANCE_RULES) {
    if (result.includes(rule.word)) {
      result = result.split(rule.word).join(rule.replacement);
      count++;
    }
  }

  return { fixedText: result, replacedCount: count };
}

function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
