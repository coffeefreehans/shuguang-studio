export interface ComplianceIssue {
  word: string;
  suggestion: string;
  level?: "error" | "warn";
  category?: string;
}

/**
 * 小红书与新广告法核心敏感/风险词库。
 * 分为：极限绝对词、虚假功效/医疗宣传、虚假背书、违规导流/营销诱导。
 */
const RULES: Array<{
  word: string;
  suggestion: string;
  level?: "error" | "warn";
  category?: string;
}> = [
  // 1. 绝对化 / 极限词
  { word: "最", suggestion: "改为「更」或具体描述，避免绝对化用语", level: "warn", category: "新广告法极限词" },
  { word: "第一", suggestion: "避免绝对化排名，改为「口碑好」「自用常备」", level: "error", category: "新广告法极限词" },
  { word: "顶级", suggestion: "改为「高品质」「质感出众」等具体描述", level: "warn", category: "新广告法极限词" },
  { word: "绝对", suggestion: "改为「比较稳妥」「相对实用」等留有余地的表述", level: "warn", category: "新广告法极限词" },
  { word: "永久", suggestion: "改为「长期」「长效」", level: "warn", category: "新广告法极限词" },
  { word: "百分百", suggestion: "改为「几乎」「大部分」或直接陈述事实", level: "error", category: "新广告法极限词" },
  { word: "100%", suggestion: "改为客观事实数据或比例描述", level: "error", category: "新广告法极限词" },
  { word: "万能", suggestion: "删除夸张表述，改为「多场景适用」", level: "warn", category: "新广告法极限词" },
  { word: "唯一", suggestion: "改为「少见」「少数」", level: "error", category: "新广告法极限词" },
  { word: "全网首家", suggestion: "涉及无法证明的排名证明，建议删除", level: "error", category: "新广告法极限词" },
  { word: "全网第一", suggestion: "涉嫌虚假排位，建议删除", level: "error", category: "新广告法极限词" },
  { word: "独家秘方", suggestion: "夸大宣传风险，改为「个人使用技巧」", level: "warn", category: "新广告法极限词" },
  { word: "终极", suggestion: "避免极限词，改为「综合」", level: "warn", category: "新广告法极限词" },
  { word: "绝无仅有", suggestion: "改为「十分难得」「小众特别」", level: "error", category: "新广告法极限词" },

  // 2. 医疗 / 功效夸大
  { word: "根治", suggestion: "功效类内容避免绝对化承诺，改为「日常缓解」「改善」", level: "error", category: "医疗功效风险" },
  { word: "疗效", suggestion: "普通食品/化妆品不得宣称药用疗效，建议删除", level: "error", category: "医疗功效风险" },
  { word: "暴瘦", suggestion: "身材焦虑与虚假承诺违规词，改为「健康轻盈」", level: "error", category: "医疗功效风险" },
  { word: "神药", suggestion: "严重夸大宣传违规词，严禁使用", level: "error", category: "医疗功效风险" },
  { word: "立竿见影", suggestion: "虚假夸大功效，改为「坚持使用更有体会」", level: "warn", category: "医疗功效风险" },
  { word: "包治", suggestion: "医疗虚假宣传，禁止使用", level: "error", category: "医疗功效风险" },
  { word: "排毒养颜", suggestion: "涉嫌伪科学夸大，改为「规律作息，焕发好气色」", level: "warn", category: "医疗功效风险" },
  { word: "返老还童", suggestion: "虚假逆龄宣传，改为「保持年轻状态」", level: "error", category: "医疗功效风险" },

  // 3. 权威欺诈 / 虚假背书
  { word: "国家级", suggestion: "严禁使用国家机关/国家级等权威背书表述", level: "error", category: "虚假背书" },
  { word: "央视推荐", suggestion: "未获商业授权的媒体背书属侵权夸大，建议删除", level: "error", category: "虚假背书" },
  { word: "特供", suggestion: "属于国家明令禁止用于广告宣传的词汇", level: "error", category: "虚假背书" },
  { word: "专供", suggestion: "属于国家明令禁止用于广告宣传的词汇", level: "error", category: "虚假背书" },
  { word: "免检", suggestion: "属于国家明令禁止宣传的内容", level: "error", category: "虚假背书" },

  // 4. 违规导流 / 刷量营销
  { word: "加微信", suggestion: "站外导流高风险词，改为「主页有说明」或「私信」", level: "error", category: "导流违规" },
  { word: "私信领", suggestion: "容易触发诱导私信限流，改为「留言分享」", level: "warn", category: "导流违规" },
  { word: "点击链接", suggestion: "外部链接导流风险高，建议删除", level: "error", category: "导流违规" },
  { word: "免费领取", suggestion: "营销导流用语，易被判定营销低质，建议弱化", level: "warn", category: "导流违规" },
  { word: "好评返现", suggestion: "电商平台严打操纵评价行为，禁止提及", level: "error", category: "营销违规" },
  { word: "返现", suggestion: "涉嫌诱导交易与刷单，建议删除", level: "error", category: "营销违规" },
  { word: "刷单", suggestion: "平台严厉打击违法违规行为，严禁提及", level: "error", category: "营销违规" },
  { word: "兼职赚钱", suggestion: "涉嫌灰产兼职/黑灰产引流，极易封号", level: "error", category: "营销违规" },
  { word: "躺赚", suggestion: "涉嫌夸大赚钱诱导，建议删除", level: "error", category: "营销违规" },
  { word: "扫码进群", suggestion: "站外导流社群高风险，建议删除", level: "error", category: "导流违规" },
];

export function checkCompliance(text: string): ComplianceIssue[] {
  const hits: ComplianceIssue[] = [];
  const seen = new Set<string>();
  for (const rule of RULES) {
    if (text.includes(rule.word) && !seen.has(rule.word)) {
      seen.add(rule.word);
      hits.push({
        word: rule.word,
        suggestion: rule.suggestion,
        level: rule.level ?? "warn",
        category: rule.category ?? "敏感词",
      });
    }
  }
  return hits;
}
