/**
 * 去 AI 味检测与改写：识别 AI 惯用套话、结构八股、排版指纹与公文书面语，
 * 并提供确定性口语化改写与小红书呼吸感分段，让正文更像真人笔记。
 */

export type AiCategory = "AI套话" | "结构八股" | "空泛收尾" | "排版指纹" | "公文书面语";
export type AiSeverity = "high" | "medium" | "low";

export interface AiDetectionIssue {
  id: string;
  word: string;
  matchText: string;
  category: AiCategory;
  severity: AiSeverity;
  reason: string;
  suggestion: string;
  replacement?: string;
  canRemove?: boolean;
  count: number;
}

export interface AiDetectionMetrics {
  charCount: number;
  paragraphCount: number;
  avgParagraphLen: number;
  longParagraphCount: number;
  clicheHits: number;
  markdownResidueCount: number;
  humanSignals: string[];
}

export interface AiDetectionReport {
  /** AI 味指数 0-100（越高越像 AI；0 表示未检出明显 AI 特征） */
  aiScore: number;
  /** 真人自然度 0-100（100 - aiScore） */
  humanScore: number;
  /** 风险等级 */
  level: "low" | "medium" | "high";
  /** 诊断摘要 */
  summary: string;
  metrics: AiDetectionMetrics;
  issues: AiDetectionIssue[];
}

export interface HumanizeOptions {
  /** 清洗 AI 套话与空泛收尾（默认 true） */
  cleanCliches?: boolean;
  /** 清除 Markdown 残留符号如 **加粗**、### 标题（默认 true） */
  stripMarkdown?: boolean;
  /** 过长段落自动按句拆行，增强手机端阅读呼吸感（默认 true） */
  splitLongParagraphs?: boolean;
}

export interface HumanizeResult {
  text: string;
  clichesReplaced: number;
  markdownCleaned: number;
  paragraphsSplit: number;
  beforeReport: AiDetectionReport;
  afterReport: AiDetectionReport;
}

interface AiRule {
  id: string;
  word: string;
  patternSource: string;
  flags?: string;
  replacement?: string;
  canRemove?: boolean;
  category: AiCategory;
  severity: AiSeverity;
  reason: string;
  suggestion: string;
}

/**
 * AI 特征词与句式规则库：
 * 前半部分支持确定性自动替换/删除，后半部分为结构/句式级提示规则。
 */
const AI_RULES: AiRule[] = [
  // 1. AI 高频套话
  {
    id: "cliche-zongeryanzhi",
    word: "总而言之",
    patternSource: "总而言之[，,]?",
    replacement: "一句话总结：",
    category: "AI套话",
    severity: "high",
    reason: "书面论文/报告常用总结词，放在小红书显得生硬像机器生成",
    suggestion: "改为口语化的「一句话总结：」或直接说结论",
  },
  {
    id: "cliche-zongshangsuoshu",
    word: "综上所述",
    patternSource: "综上所述[，,]?",
    replacement: "说回重点：",
    category: "AI套话",
    severity: "high",
    reason: "典型公文/AI 总结腔，缺少真实博主分享感",
    suggestion: "替换为「说回重点：」或直接收口",
  },
  {
    id: "cliche-zhidetiyiti",
    word: "值得一提的是",
    patternSource: "值得一提的是[，,]?",
    replacement: "对了，",
    category: "AI套话",
    severity: "high",
    reason: "高频翻译腔过渡词，AI 生成文本出现率极高",
    suggestion: "改为自然的「对了，」或「还有个点：」",
  },
  {
    id: "cliche-bukefouren",
    word: "不可否认",
    patternSource: "不可否认[，,]?",
    replacement: "",
    canRemove: true,
    category: "AI套话",
    severity: "high",
    reason: "典型 AI 垫话，不提供任何信息量",
    suggestion: "建议直接删除，开门见山表达真实感受",
  },
  {
    id: "cliche-wuyongzhiyi",
    word: "毋庸置疑",
    patternSource: "毋庸置疑[，,]?",
    replacement: "",
    canRemove: true,
    category: "AI套话",
    severity: "high",
    reason: "书面绝对化措辞，容易触发读者与算法的 AI 戒备",
    suggestion: "建议删除，换成具体体验或细节支撑",
  },
  {
    id: "cliche-zhongsuozhouzhi",
    word: "众所周知",
    patternSource: "众所周知[，,]?",
    replacement: "",
    canRemove: true,
    category: "AI套话",
    severity: "medium",
    reason: "空洞开场白，在黄金前 3 秒会拉低完播率",
    suggestion: "建议直接删除，换成痛点或反常识切入",
  },
  {
    id: "cliche-haowuyiwen",
    word: "毫无疑问",
    patternSource: "毫无疑问[，,]?",
    replacement: "",
    canRemove: true,
    category: "AI套话",
    severity: "medium",
    reason: "书面说教腔，缺乏口语真实感",
    suggestion: "建议删除或改为「说实话」",
  },
  {
    id: "cliche-xianeryijian",
    word: "显而易见",
    patternSource: "显而易见[，,]?",
    replacement: "",
    canRemove: true,
    category: "AI套话",
    severity: "medium",
    reason: "说教感过重，不适合分享类种草笔记",
    suggestion: "建议直接删去",
  },
  {
    id: "cliche-jianeryanzhi",
    word: "简而言之",
    patternSource: "简而言之[，,]?",
    replacement: "说白了，",
    category: "AI套话",
    severity: "medium",
    reason: "书面压缩过渡词，AI 味较重",
    suggestion: "改为「说白了，」或「简单讲，」",
  },
  {
    id: "cliche-guigendaodi",
    word: "归根结底",
    patternSource: "归根结底[，,]?",
    replacement: "说到底，",
    category: "AI套话",
    severity: "medium",
    reason: "书面总结腔，改成口语更贴近真实分享",
    suggestion: "改为「说到底，」",
  },
  {
    id: "cliche-shidai",
    word: "在这个快节奏的时代",
    patternSource: "在这个(快节奏|信息爆炸|充满挑战)的时代[，,]?",
    replacement: "",
    canRemove: true,
    category: "AI套话",
    severity: "high",
    reason: "最典型的 AI 宏大废话开场，小红书读者几乎秒划走",
    suggestion: "建议立即删除，改为具体时间/生活场景（如「早上8点赶地铁」）",
  },
  {
    id: "cliche-dangjin",
    word: "随着生活水平的提高 / 在当今社会",
    patternSource: "(随着生活水平的提高|在当今社会)[，,]?",
    replacement: "",
    canRemove: true,
    category: "AI套话",
    severity: "high",
    reason: "作文腔空洞起手式，严重拉低笔记网感",
    suggestion: "建议删除，直接抛出痛点或个人经历",
  },
  {
    id: "cliche-wuyulunbi",
    word: "无与伦比",
    patternSource: "无与伦比",
    replacement: "特别",
    category: "AI套话",
    severity: "medium",
    reason: "过度夸张且有翻译腔，同时存在极限夸大风险",
    suggestion: "改为「特别」或具体五感描写",
  },
  {
    id: "cliche-nandede",
    word: "一次难得的",
    patternSource: "一次难得的",
    replacement: "一次",
    category: "AI套话",
    severity: "low",
    reason: "多余书面修饰语",
    suggestion: "精简为「一次」",
  },
  {
    id: "cliche-jizhi",
    word: "极致的 / 极致地",
    patternSource: "极致[的地]",
    replacement: "很",
    category: "AI套话",
    severity: "medium",
    reason: "AI 高频空洞修饰词，缺乏真实质感描述",
    suggestion: "改为「很」或补充触觉/视觉细节",
  },
  {
    id: "cliche-feichangzhongyao",
    word: "非常重要",
    patternSource: "非常重要[，,！!]?",
    replacement: "真的很重要",
    category: "AI套话",
    severity: "low",
    reason: "平淡书面语，缺乏人味情绪",
    suggestion: "改为「真的很重要」或「千万别忽略」",
  },
  {
    id: "cliche-qince",
    word: "亲测有效",
    patternSource: "亲测有效[！!。]",
    replacement: "亲测有用。",
    category: "AI套话",
    severity: "low",
    reason: "套话化表达，略显模板感",
    suggestion: "改为「亲测有用。」或写具体用了几天",
  },

  // 2. 公文书面语 / 互联网黑话
  {
    id: "formal-funeng",
    word: "赋能",
    patternSource: "赋能",
    replacement: "帮",
    category: "公文书面语",
    severity: "high",
    reason: "典型大厂汇报/AI 黑话，和真实生活分享违和",
    suggestion: "替换为口语化的「帮」或「让」",
  },
  {
    id: "formal-weinin",
    word: "为您",
    patternSource: "为您",
    replacement: "为你",
    category: "公文书面语",
    severity: "medium",
    reason: "客服/机器人口吻，小红书适合平等对话感",
    suggestion: "改为「为你」或「给你」",
  },
  {
    id: "formal-bujinjinshi",
    word: "不仅仅是",
    patternSource: "不仅仅是",
    replacement: "不只是",
    category: "公文书面语",
    severity: "low",
    reason: "略偏书面，口语多说「不只是」",
    suggestion: "改为「不只是」",
  },
  {
    id: "formal-quanfangwei",
    word: "全方位",
    patternSource: "全方位",
    replacement: "方方面面",
    category: "公文书面语",
    severity: "medium",
    reason: "广告通稿词，缺乏真实测评颗粒度",
    suggestion: "改为「方方面面」或具体列出哪几方面",
  },
  {
    id: "formal-yizhanshi",
    word: "一站式",
    patternSource: "一站式",
    replacement: "全套",
    category: "公文书面语",
    severity: "medium",
    reason: "营销说明书腔调，AI 常用搭配词",
    suggestion: "改为「全套」或「一次搞定」",
  },
  {
    id: "formal-shendupouxi",
    word: "深度剖析",
    patternSource: "深度剖析",
    replacement: "仔细拆一拆",
    category: "公文书面语",
    severity: "medium",
    reason: "书面研究报告腔，改成口语更亲切",
    suggestion: "改为「仔细拆一拆」或「扒一扒」",
  },
  {
    id: "formal-xianzhu",
    word: "显著提升",
    patternSource: "显著提升",
    replacement: "明显变好",
    category: "公文书面语",
    severity: "medium",
    reason: "论文/数据报告用语，不够生活化",
    suggestion: "改为「明显变好」或具体变化描述",
  },
  {
    id: "formal-buzzwords",
    word: "黑话（抓手/闭环/破局/生态）",
    patternSource: "(抓手|闭环|破局|重塑|生态矩阵)",
    category: "公文书面语",
    severity: "medium",
    reason: "商业报告/AI 生成高频黑话，普通用户阅读有距离感",
    suggestion: "换成大白话动作词，如「办法」「整套流程」「突破口」",
  },

  // 3. 结构八股与生硬过渡
  {
    id: "struct-shouxian",
    word: "首先",
    patternSource: "首先[，,]?",
    replacement: "先说",
    category: "结构八股",
    severity: "medium",
    reason: "「首先/其次/最后」是 AI 最典型的机械分点标志",
    suggestion: "改为「先说」或直接用「01.」分段",
  },
  {
    id: "struct-qici",
    word: "其次",
    patternSource: "其次[，,]?",
    replacement: "然后",
    category: "结构八股",
    severity: "medium",
    reason: "机械序列词，口语中很少连续使用「首先…其次…」",
    suggestion: "改为「然后」或「再一个就是」",
  },
  {
    id: "struct-zaizhe",
    word: "再者",
    patternSource: "再者[，,]?",
    replacement: "还有就是",
    category: "结构八股",
    severity: "high",
    reason: "书面并列连接词，真人发小红书极少使用",
    suggestion: "改为「还有就是」或「另外」",
  },
  {
    id: "struct-ciwai",
    word: "此外",
    patternSource: "此外[，,]?",
    replacement: "另外",
    category: "结构八股",
    severity: "medium",
    reason: "偏书面过渡词",
    suggestion: "改为「另外」或「顺带一提」",
  },
  {
    id: "struct-yinci",
    word: "因此",
    patternSource: "因此[，,]?",
    replacement: "所以",
    category: "结构八股",
    severity: "low",
    reason: "书面因果连词",
    suggestion: "改为口语「所以」",
  },
  {
    id: "struct-raner",
    word: "然而",
    patternSource: "然而[，,]?",
    replacement: "但是",
    category: "结构八股",
    severity: "low",
    reason: "书面转折词",
    suggestion: "改为「但是」或「结果呢」",
  },
  {
    id: "struct-yuci",
    word: "与此同时",
    patternSource: "与此同时[，,]?",
    replacement: "同时",
    category: "结构八股",
    severity: "medium",
    reason: "新闻播报/AI 常见衔接词",
    suggestion: "精简为「同时」或「另一边」",
  },
  {
    id: "struct-bujinruci",
    word: "不仅如此",
    patternSource: "不仅如此[，,]?",
    replacement: "而且",
    category: "结构八股",
    severity: "medium",
    reason: "递进套话，AI 扩展段落时极爱使用",
    suggestion: "改为「而且」或直接接下一句细节",
  },
  {
    id: "struct-bushi-ershi",
    word: "「不是…而是…」对仗句",
    patternSource: "不是[^，。\n！!]{1,22}[，,]?而是[^，。\n！!]{1,22}",
    category: "结构八股",
    severity: "medium",
    reason: "AI 标志性的平衡对比句式（Not X, but Y），高频出现会立刻暴露 AI 感",
    suggestion: "改成直接描述你的真实体验或具体做了什么，不必硬凑对仗",
  },
  {
    id: "struct-bujin-erqie",
    word: "「不仅…而且/更…」递进句",
    patternSource: "不仅[^，。\n！!]{1,24}[，,]?(而且|更是|还能|甚至)[^，。\n！!]{1,24}",
    category: "结构八股",
    severity: "low",
    reason: "AI 常用的工整递进模板，读起来像产品说明书",
    suggestion: "拆成两句短口语，把抽象形容换成生活场景效果",
  },

  // 4. 空泛收尾
  {
    id: "close-rangwomen",
    word: "让我们一起…",
    patternSource: "让我们一起[^\n。！!]*[。！!]?",
    replacement: "",
    canRemove: true,
    category: "空泛收尾",
    severity: "high",
    reason: "典型的 AI 鸡汤升华收尾，毫无真实互动感",
    suggestion: "删掉升华句，换成具体的评论区提问钩子",
  },
  {
    id: "close-xiwang",
    word: "希望这篇…对你有所帮助",
    patternSource: "希望这篇(笔记|文章|分享|内容)对你有所(帮助|启发)[。！!]?",
    replacement: "",
    canRemove: true,
    category: "空泛收尾",
    severity: "high",
    reason: "最常见 AI 客套结尾，一眼识别为模型生成",
    suggestion: "直接删除，改为「有问题评论区问我」或话题提问",
  },
  {
    id: "close-xuehuilema",
    word: "你学会/get了吗？",
    patternSource: "你(学会|get)了吗[？?]",
    replacement: "",
    canRemove: true,
    category: "空泛收尾",
    severity: "medium",
    reason: "模板化互动尾句，读者互动意愿低",
    suggestion: "改为具体选择提问，例如「你平时用哪款？」",
  },
  {
    id: "close-kuaiqushishi",
    word: "快去试试吧",
    patternSource: "快去试试吧[！!～~]?",
    replacement: "",
    canRemove: true,
    category: "空泛收尾",
    severity: "low",
    reason: "生硬号召结尾",
    suggestion: "建议删掉或换成个人小提醒",
  },
  {
    id: "close-shoucang",
    word: "赶紧收藏起来吧",
    patternSource: "赶紧收藏起来吧[！!～~]*",
    replacement: "建议先收藏。",
    category: "空泛收尾",
    severity: "medium",
    reason: "营销号口吻过强，容易引发反感",
    suggestion: "改为克制的「建议先收藏。」或「怕找不着可以先码住」",
  },
  {
    id: "close-pinglunqu",
    word: "欢迎在评论区分享你的看法",
    patternSource: "欢迎在评论区(分享|留下)你的(看法|想法|经验)[！!。]?",
    replacement: "你们平时怎么选？评论区聊聊",
    category: "空泛收尾",
    severity: "medium",
    reason: "机器人式标准结尾，缺少真实对话感",
    suggestion: "换成具体二选一或晒同款问题",
  },
];

/** 保留旧版导出兼容：套话替换表 */
const CLICHE_REPLACEMENTS: Array<[RegExp, string]> = AI_RULES.filter(
  (r) => r.replacement !== undefined && r.category !== "空泛收尾",
).map((r) => [new RegExp(r.patternSource, r.flags ?? "g"), r.replacement!]);

/** 保留旧版导出兼容：空泛收尾 */
const EMPTY_CLOSINGS: Array<[RegExp, string]> = AI_RULES.filter(
  (r) => r.replacement !== undefined && r.category === "空泛收尾",
).map((r) => [new RegExp(r.patternSource, r.flags ?? "g"), r.replacement!]);

const MD_BOLD_RE = /\*\*([^*\n]{1,60})\*\*/g;
const MD_HEADING_RE = /^[ \t]*#{1,6}[ \t]+/gm;
const MD_BULLET_RE = /^[ \t]*[-*][ \t]+/gm;

/** 清理从 AI 对话框复制过来的 Markdown 残留格式 */
export function stripMarkdownArtifacts(text: string): { text: string; cleanedCount: number } {
  let count = 0;
  let out = text.replace(MD_BOLD_RE, (_m, inner: string) => {
    count += 1;
    return inner;
  });
  out = out.replace(MD_HEADING_RE, () => {
    count += 1;
    return "";
  });
  out = out.replace(MD_BULLET_RE, () => {
    count += 1;
    return "· ";
  });
  return { text: out, cleanedCount: count };
}

/** 将过长段落按句号/感叹号/问号拆成适合手机阅读的短段（每段约 55-90 字） */
export function splitDenseParagraphs(
  text: string,
  maxParagraphChars = 90,
): { text: string; splitCount: number } {
  const paragraphs = text.split(/\n+/);
  let splitCount = 0;
  const nextParagraphs: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const nonSpaceLen = trimmed.replace(/\s/g, "").length;
    if (nonSpaceLen <= maxParagraphChars) {
      nextParagraphs.push(trimmed);
      continue;
    }

    // 按句子边界切分并聚合到 <= maxParagraphChars 的呼吸段
    const sentences = trimmed.match(/[^。！？!?]+[。！？!?]?/g);
    if (!sentences || sentences.length <= 1) {
      nextParagraphs.push(trimmed);
      continue;
    }

    const chunks: string[] = [];
    let current = "";
    for (const s of sentences) {
      const candidate = current ? `${current}${s}` : s;
      if (current && candidate.replace(/\s/g, "").length > maxParagraphChars) {
        chunks.push(current.trim());
        current = s;
      } else {
        current = candidate;
      }
    }
    if (current.trim()) chunks.push(current.trim());

    if (chunks.length > 1) {
      splitCount += 1;
    }
    nextParagraphs.push(...chunks);
  }

  return { text: nextParagraphs.join("\n\n"), splitCount };
}

function finalizeWhitespace(text: string): string {
  return text
    .replace(/[，,]{2,}/g, "，")
    .replace(/^[，,]+/gm, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function rewriteDeAI(text: string): string {
  let out = text;
  for (const [pattern, replacement] of CLICHE_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of EMPTY_CLOSINGS) {
    out = out.replace(pattern, replacement);
  }
  // 清理残余的 Markdown 粗体/标题符号，防止直接粘贴 AI 输出暴露
  out = stripMarkdownArtifacts(out).text;
  return finalizeWhitespace(out);
}

/** 判断正文 AI 味浓度（命中套话数），用于 UI 提示。 */
export function aiFlavorCount(text: string): number {
  let count = 0;
  for (const [pattern] of CLICHE_REPLACEMENTS) {
    const m = text.match(new RegExp(pattern.source, "g"));
    if (m) count += m.length;
  }
  for (const [pattern] of EMPTY_CLOSINGS) {
    const m = text.match(new RegExp(pattern.source, "g"));
    if (m) count += m.length;
  }
  return count;
}

function detectHumanSignals(text: string, paragraphs: string[], avgParagraphLen: number): string[] {
  const signals: string[] = [];
  if (/(说实话|讲真|真的会谢|救命|绝绝子|踩雷|亲测|我当时|我自己|打工人|姐妹们|宝子)/.test(text)) {
    signals.push("包含真人第一人称口语/情绪词");
  }
  if (/\d+(?:\.\d+)?\s*(?:元|块|天|周|月|年|分钟|小时|ml|ML|g|斤|次|瓶|支)/.test(text)) {
    signals.push("包含具体时间/价格/量化生活细节");
  }
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text)) {
    signals.push("合理使用 Emoji 视觉锚点");
  }
  if (paragraphs.length >= 3 && avgParagraphLen > 0 && avgParagraphLen <= 65) {
    signals.push("段落节奏短小，适配手机滑屏阅读");
  }
  return signals;
}

/** 全面 AI 味检测：扫描套话、结构八股、空泛收尾、Markdown 残留、破折号与段落拥挤度 */
export function analyzeAiFlavor(text: string): AiDetectionReport {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      aiScore: 0,
      humanScore: 100,
      level: "low",
      summary: "尚未输入内容",
      metrics: {
        charCount: 0,
        paragraphCount: 0,
        avgParagraphLen: 0,
        longParagraphCount: 0,
        clicheHits: 0,
        markdownResidueCount: 0,
        humanSignals: [],
      },
      issues: [],
    };
  }

  const issues: AiDetectionIssue[] = [];
  let clicheHits = 0;

  for (const rule of AI_RULES) {
    const re = new RegExp(rule.patternSource, rule.flags ?? "g");
    const matches = trimmed.match(re);
    if (matches && matches.length > 0) {
      clicheHits += matches.length;
      issues.push({
        id: rule.id,
        word: rule.word,
        matchText: matches[0].replace(/[，,。！!]$/, "") || matches[0],
        category: rule.category,
        severity: rule.severity,
        reason: rule.reason,
        suggestion: rule.suggestion,
        replacement: rule.replacement,
        canRemove: rule.canRemove,
        count: matches.length,
      });
    }
  }

  // Markdown 残留检测
  const mdBoldMatches = trimmed.match(MD_BOLD_RE) ?? [];
  const mdHeadingMatches = trimmed.match(MD_HEADING_RE) ?? [];
  const mdBulletMatches = trimmed.match(MD_BULLET_RE) ?? [];
  const markdownResidueCount =
    mdBoldMatches.length + mdHeadingMatches.length + mdBulletMatches.length;

  if (mdBoldMatches.length > 0) {
    issues.push({
      id: "fmt-markdown-bold",
      word: "Markdown 加粗符号 (**)",
      matchText: mdBoldMatches[0] ?? "**加粗**",
      category: "排版指纹",
      severity: "high",
      reason: "小红书不支持 Markdown 语法，正文保留 ** 会直接暴露是从 AI 复制粘贴",
      suggestion: "清除 ** 符号，保留文字并用换行或 Emoji 突出重点",
      replacement: "清除 ** 符号",
      count: mdBoldMatches.length,
    });
  }

  if (mdHeadingMatches.length > 0 || mdBulletMatches.length > 0) {
    issues.push({
      id: "fmt-markdown-list",
      word: "Markdown 标题/列表符 (# / -)",
      matchText: (mdHeadingMatches[0] ?? mdBulletMatches[0] ?? "").trim() || "### / -",
      category: "排版指纹",
      severity: "medium",
      reason: "AI 输出大纲常带 ### 或 - 列表符号，不符合小红书纯文本排版习惯",
      suggestion: "替换为「01.」「· 」或纯文本分段",
      replacement: "清理格式符号",
      count: mdHeadingMatches.length + mdBulletMatches.length,
    });
  }

  // 破折号密集检测（AI 英文翻译体常见习惯）
  const dashMatches = trimmed.match(/——/g) ?? [];
  if (dashMatches.length >= 2) {
    issues.push({
      id: "fmt-em-dash",
      word: "破折号高频使用 (——)",
      matchText: "——",
      category: "排版指纹",
      severity: "medium",
      reason: `全文共出现 ${dashMatches.length} 次「——」，是英文 LLM 中文输出的高频排版指纹`,
      suggestion: "改为逗号、冒号或直接断句，口语分享很少连续使用破折号",
      replacement: "，",
      count: dashMatches.length,
    });
  }

  // 段落与字数分析
  const paragraphs = trimmed
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const charCount = trimmed.replace(/\s/g, "").length;
  const avgParagraphLen =
    paragraphs.length > 0 ? Math.round(charCount / paragraphs.length) : 0;
  const longParagraphs = paragraphs.filter((p) => p.replace(/\s/g, "").length > 95);

  if (longParagraphs.length > 0) {
    const samplePara = longParagraphs[0].replace(/\s/g, "");
    issues.push({
      id: "fmt-long-paragraph",
      word: `超长拥挤段落（${longParagraphs.length} 段超过 95 字）`,
      matchText: `${samplePara.slice(0, 18)}…（${samplePara.length}字）`,
      category: "排版指纹",
      severity: longParagraphs.length >= 2 ? "high" : "medium",
      reason: "手机屏幕单段超过 4-5 行没有空行喘息，极像 AI 生成的大段说明文，完播率低",
      suggestion: "每 2-3 句话用空行分段，让移动端阅读更轻松",
      replacement: "自动拆分为短段",
      count: longParagraphs.length,
    });
  }

  // 计分：高危 +14，中危 +8，低危 +4；按命中次数适度叠加但不无限膨胀
  let rawPenalty = 0;
  for (const issue of issues) {
    const base = issue.severity === "high" ? 14 : issue.severity === "medium" ? 8 : 4;
    const extra = Math.min(2, Math.max(0, issue.count - 1)) * Math.round(base * 0.45);
    rawPenalty += base + extra;
  }

  const aiScore = Math.max(0, Math.min(100, rawPenalty));
  const humanScore = 100 - aiScore;
  const level: AiDetectionReport["level"] =
    aiScore >= 50 ? "high" : aiScore >= 20 ? "medium" : "low";

  const summary =
    issues.length === 0
      ? "未检出明显 AI 套话或排版指纹，整体口语自然，接近真人笔记风格。"
      : level === "high"
        ? `检出 ${issues.length} 项明显 AI 特征（AI 味指数 ${aiScore}%），建议一键去 AI 改写并补充个人口语细节。`
        : level === "medium"
          ? `存在 ${issues.length} 处轻中度 AI 腔（AI 味指数 ${aiScore}%），一键清洗后可明显提升真人感。`
          : `整体自然度较好（真人度 ${humanScore} 分），仅有少量细节可微调。`;

  return {
    aiScore,
    humanScore,
    level,
    summary,
    metrics: {
      charCount,
      paragraphCount: paragraphs.length,
      avgParagraphLen,
      longParagraphCount: longParagraphs.length,
      clicheHits,
      markdownResidueCount,
      humanSignals: detectHumanSignals(trimmed, paragraphs, avgParagraphLen),
    },
    issues,
  };
}

/** 针对单条检测出的 AI 特征执行确定性修复 */
export function replaceAiIssue(text: string, issueId: string): string {
  if (!text || !issueId) return text;

  if (issueId === "fmt-markdown-bold") {
    return finalizeWhitespace(text.replace(MD_BOLD_RE, "$1"));
  }
  if (issueId === "fmt-markdown-list") {
    const next = text.replace(MD_HEADING_RE, "").replace(MD_BULLET_RE, "· ");
    return finalizeWhitespace(next);
  }
  if (issueId === "fmt-em-dash") {
    return finalizeWhitespace(text.replace(/——/g, "，"));
  }
  if (issueId === "fmt-long-paragraph") {
    return splitDenseParagraphs(text, 90).text;
  }

  const rule = AI_RULES.find((r) => r.id === issueId);
  if (!rule || rule.replacement === undefined) return text;
  const re = new RegExp(rule.patternSource, rule.flags ?? "g");
  return finalizeWhitespace(text.replace(re, rule.replacement));
}

/** 一键去 AI 改写（带改写选项与前后对比报告） */
export function humanizeNoteText(
  text: string,
  options: HumanizeOptions = {},
): HumanizeResult {
  const {
    cleanCliches = true,
    stripMarkdown = true,
    splitLongParagraphs = true,
  } = options;

  const beforeReport = analyzeAiFlavor(text);
  let out = text;
  let clichesReplaced = 0;
  let markdownCleaned = 0;
  let paragraphsSplit = 0;

  if (cleanCliches) {
    for (const rule of AI_RULES) {
      if (rule.replacement === undefined) continue;
      const re = new RegExp(rule.patternSource, rule.flags ?? "g");
      const matches = out.match(re);
      if (matches && matches.length > 0) {
        clichesReplaced += matches.length;
        out = out.replace(re, rule.replacement);
      }
    }
    // 把频繁出现的英文翻译体破折号顺手改为逗号
    const dashes = out.match(/——/g);
    if (dashes && dashes.length >= 2) {
      clichesReplaced += dashes.length;
      out = out.replace(/——/g, "，");
    }
  }

  if (stripMarkdown) {
    const mdRes = stripMarkdownArtifacts(out);
    out = mdRes.text;
    markdownCleaned = mdRes.cleanedCount;
  }

  out = finalizeWhitespace(out);

  if (splitLongParagraphs) {
    const splitRes = splitDenseParagraphs(out, 90);
    out = splitRes.text;
    paragraphsSplit = splitRes.splitCount;
  }

  const afterReport = analyzeAiFlavor(out);

  return {
    text: out,
    clichesReplaced,
    markdownCleaned,
    paragraphsSplit,
    beforeReport,
    afterReport,
  };
}
