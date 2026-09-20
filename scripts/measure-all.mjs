// Comprehensive token and credit measurement for ALL Xiaohongshu platform features
// DeepSeek-V4.1-Flash (deepseek-chat) Official Latest Pricing:
// Peak (忙时): Cache Hit = 0.04 RMB / 1M, Cache Miss = 2.00 RMB / 1M, Output = 8.00 RMB / 1M
// Idle (闲时): Cache Hit = 0.02 RMB / 1M, Cache Miss = 1.00 RMB / 1M, Output = 4.00 RMB / 1M
// User formula: 100 Credits = 1 RMB, Deduction Credits = API Cost (RMB) * 100 * 4 = API Cost * 400.

const PRICING = {
  peak: { cacheHit: 0.04 / 1e6, cacheMiss: 2.00 / 1e6, output: 8.00 / 1e6 },
  idle: { cacheHit: 0.02 / 1e6, cacheMiss: 1.00 / 1e6, output: 4.00 / 1e6 },
};

function calcCredits(inTokens, outTokens, hitRatio = 0.5) {
  const hitTokens = inTokens * hitRatio;
  const missTokens = inTokens * (1 - hitRatio);
  const peakCost = hitTokens * PRICING.peak.cacheHit + missTokens * PRICING.peak.cacheMiss + outTokens * PRICING.peak.output;
  const idleCost = hitTokens * PRICING.idle.cacheHit + missTokens * PRICING.idle.cacheMiss + outTokens * PRICING.idle.output;
  const peakCredits = peakCost * 400;
  const idleCredits = idleCost * 400;
  return {
    peakCost,
    idleCost,
    peakCredits,
    idleCredits,
    deductCredits: Math.max(1, Math.round(peakCredits * 10) / 10), // 保留1位小数
  };
}

const features = [
  {
    category: '1. 策划与起号阶段 (Planning)',
    items: [
      {
        id: 'buddy',
        name: '起号总控教练',
        desc: '判断账号阶段、解读核心卡点与增长动作',
        inChars: 500, // system prompt + profile + note counts
        outChars: 300, // stageSummary + blockerNotes
        estInTokens: 480,
        estOutTokens: 280,
      },
      {
        id: 'positioning',
        name: '账号全案定位',
        desc: '一句话定位、人设拆解、人群分层、4个内容支柱、成长路径',
        inChars: 650,
        outChars: 850,
        estInTokens: 620,
        estOutTokens: 800,
      },
      {
        id: 'hotspot',
        name: '热点选题挖掘',
        desc: '热帖趋势分析、切入角度、机会分、生成3-5个高互动选题',
        inChars: 600,
        outChars: 650,
        estInTokens: 580,
        estOutTokens: 600,
      },
      {
        id: 'keywords',
        name: 'SEO 关键词策划',
        desc: '8-10个核心/长尾/场景词、埋词方案、竞争度/搜索量分析',
        inChars: 550,
        outChars: 700,
        estInTokens: 520,
        estOutTokens: 650,
      },
      {
        id: 'topics',
        name: '智能选题库生成',
        desc: '基于人设与转化目标，批量生成 6-10 个选题库',
        inChars: 350,
        outChars: 250,
        estInTokens: 320,
        estOutTokens: 230,
      },
      {
        id: 'case_extract',
        name: '标杆爆款案例拆解',
        desc: '输入外部爆款链接或正文，提炼钩子套路、框架、排版与标签',
        inChars: 1200,
        outChars: 600,
        estInTokens: 1100,
        estOutTokens: 550,
      },
    ]
  },
  {
    category: '2. 创作与生成阶段 (Creation)',
    items: [
      {
        id: 'titles',
        name: '爆款标题工坊',
        desc: '批量生成 6+ 候选标题、4种风格钩子、自动评分排序',
        inChars: 450,
        outChars: 350,
        estInTokens: 420,
        estOutTokens: 320,
      },
      {
        id: 'writer_simple',
        name: '单篇笔记一键成稿 (极简)',
        desc: '正文600字 + 4组备选标题 + 封面文案 + 话题标签 + 评论引导',
        inChars: 650,
        outChars: 750,
        estInTokens: 600,
        estOutTokens: 700,
      },
      {
        id: 'writer_deep',
        name: '笔记深度创作 (去AI味+大纲)',
        desc: '含去AI味口语化注入、大纲剖析、写作手法说明、记忆偏好',
        inChars: 850,
        outChars: 950,
        estInTokens: 800,
        estOutTokens: 900,
      },
      {
        id: 'writer_case',
        name: '依标杆案例定向仿写',
        desc: '挂载爆款案例模板结构（钩子+排版+卖点）严格定向生成',
        inChars: 1100,
        outChars: 850,
        estInTokens: 1000,
        estOutTokens: 800,
      },
      {
        id: 'batch_weekly',
        name: '一周7篇笔记排期批量生成',
        desc: '一次性调用选题库 + 批量流水线生成 7 篇不同选题笔记',
        inChars: 650 * 7 + 350,
        outChars: 750 * 7 + 250,
        estInTokens: 600 * 7 + 320,
        estOutTokens: 700 * 7 + 230,
      },
    ]
  },
  {
    category: '3. 视觉与排版制作阶段 (Production)',
    items: [
      {
        id: 'cover',
        name: '封面卖点与文案设计',
        desc: '核心卖点提炼、封面主副文案、2-3种视觉排版风格配色与匹配分',
        inChars: 500,
        outChars: 600,
        estInTokens: 480,
        estOutTokens: 550,
      },
      {
        id: 'layout',
        name: '多页 3:4 图文排版拆解',
        desc: '将成文拆为 4-10 页视觉卡片，分封面、目录、要点页、互动页',
        inChars: 650,
        outChars: 800,
        estInTokens: 600,
        estOutTokens: 750,
      },
      {
        id: 'imaging',
        name: 'AI 配图方案与绘图 Prompt',
        desc: '全套配图指南、调色盘、多页正负提示词（可直接拷入绘图工具）',
        inChars: 700,
        outChars: 850,
        estInTokens: 650,
        estOutTokens: 800,
      },
    ]
  },
  {
    category: '4. 运营体检与复盘诊断 (Analytics & Growth)',
    items: [
      {
        id: 'audit',
        name: '账号六维体检诊断',
        desc: '六维雷达（定位/储备/节奏/执行/数据/合规）智能解读与速赢策略',
        inChars: 550,
        outChars: 500,
        estInTokens: 500,
        estOutTokens: 450,
      },
      {
        id: 'analytics',
        name: '单篇笔记数据归因复盘',
        desc: '输入阅读/点赞/收藏/评论，输出诊断证据、改进动作与优化经验',
        inChars: 500,
        outChars: 550,
        estInTokens: 480,
        estOutTokens: 500,
      },
    ]
  },
  {
    category: '5. 零成本/本地免费功能 (0 Token / 0 积分)',
    items: [
      { id: 'render', name: '3:4 高清 PNG 封面排版海报渲染', desc: '本地服务端无头浏览器高清排版，0 API 消耗', estInTokens: 0, estOutTokens: 0 },
      { id: 'sync', name: '小红书创作者中心数据扫码同步', desc: '官方后台数据实时抓取，0 API 消耗', estInTokens: 0, estOutTokens: 0 },
      { id: 'publish', name: '一键自动发布 / 存草稿', desc: '无头浏览器自动驱动创作者中心发布，0 API 消耗', estInTokens: 0, estOutTokens: 0 },
      { id: 'compliance', name: '敏感词/违规词排查与排版美化', desc: '本地规则引擎毫秒级扫描，0 API 消耗', estInTokens: 0, estOutTokens: 0 },
      { id: 'comments', name: '笔记评论区采集与本地词频分析', desc: '纯抓取与本地聚类分析，0 API 消耗', estInTokens: 0, estOutTokens: 0 },
    ]
  }
];

console.log('=== 全平台所有功能模块 Token 与 积分消耗测算报告 ===\n');

for (const group of features) {
  console.log(`【${group.category}】`);
  for (const item of group.items) {
    if (item.estInTokens === 0) {
      console.log(`- ${item.name} (${item.id}): 0 Tokens | API成本: 0 元 | 扣除积分: 0 积分 (完全免费)`);
      continue;
    }
    const res = calcCredits(item.estInTokens, item.estOutTokens);
    console.log(`- ${item.name} (${item.id}):
    输入: ~${item.estInTokens} tokens | 输出: ~${item.estOutTokens} tokens
    API成本(高峰): ¥${res.peakCost.toFixed(5)} 元 | (闲时): ¥${res.idleCost.toFixed(5)} 元
    扣除积分: ${res.deductCredits} 积分 (折合人民币 ¥${(res.deductCredits * 0.01).toFixed(3)} 元)
    功能说明: ${item.desc}`);
  }
  console.log('');
}
