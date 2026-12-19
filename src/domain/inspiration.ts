import type { ContentGoal } from "./types";

/** 官方灵感关联的参考爆款笔记。 */
export interface InspirationSampleNote {
  noteId: string;
  title: string;
  likes: number;
  noteType?: string;
  coverUrl?: string;
  sourceUrl: string;
}

/** 灵感来源类型：官方经典话题 / 官方活动中心 / 全站热榜提炼 / 内置示例。 */
export type InspirationSourceKind = "topic" | "activity" | "hotposts" | "builtin";

/** 笔记灵感主题条目（兼容官方创作者中心采集、热榜提炼与本地示例）。 */
export interface InspirationTopic {
  id: string;
  category: string;
  officialTag: string;
  buff: string;
  heatIndex: number; // 1~100
  titleCandidates: string[];
  angle: string;
  whyHot: string;
  recommendedTags: string[];
  goal: ContentGoal;
  sourceKind?: InspirationSourceKind;
  joinNum?: number;
  viewNum?: number;
  sourceUrl?: string;
  startTime?: number;
  endTime?: number;
  sampleNotes?: InspirationSampleNote[];
}

/** 笔记灵感接口返回结构。 */
export interface InspirationResponse {
  items: InspirationTopic[];
  connected: boolean;
  updatedAt: number | null;
  source: "creator" | "shared" | "hotposts" | "builtin";
  message?: string;
}

/** 未连接创作者中心时的内置示例选题。 */
export const BUILTIN_INSPIRATIONS: InspirationTopic[] = [
  {
    id: "insp-1",
    category: "自媒体搞钱",
    officialTag: "#搞钱女孩的日常",
    buff: "🔥 平台官方推流 +30% 初始流量池",
    heatIndex: 98,
    titleCandidates: [
      "普通人做小红书第30天，我终于搞明白了CES推荐算法！",
      "月薪5k到副业破万：这3个极简自媒体SOP建议焊死在脑子里",
      "劝退所有盲目起号的姐妹！先看清这4个致命误区再发笔记",
    ],
    angle: "以「真实成长时间线 + 踩坑避坑血泪史」为核心，用口语化痛点打破高冷感。",
    whyHot: "平台当前重点扶持真实个人 IP 与轻量搞钱实操经验，完读率与收藏率通常大幅领先大盘。",
    recommendedTags: ["#自媒体运营", "#副业搞钱", "#小红书运营干货", "#新手博主"],
    goal: "经验分享",
    sourceKind: "builtin",
  },
  {
    id: "insp-2",
    category: "穿搭时尚",
    officialTag: "#秋日穿搭灵感",
    buff: "🍂 官方穿搭秋季大促专项曝光扶持",
    heatIndex: 95,
    titleCandidates: [
      "微胖梨形身材请进！这套秋日胶囊衣橱谁穿谁显瘦5斤",
      "不费力的松弛感穿搭：优衣库+基础款穿出一万块高级感",
      "秋天千万别乱买外套！看懂这3个版型公式少花冤枉钱",
    ],
    angle: "聚焦「低门槛、高实操、身材痛点包容度」，突出省钱与高级质感兼具。",
    whyHot: "换季期全网搜索量暴涨 320%，平台搜索公域流量权重极高，长尾搜索流量稳定。",
    recommendedTags: ["#秋季穿搭", "#梨形身材穿搭", "#胶囊衣橱", "#OOTD"],
    goal: "种草",
    sourceKind: "builtin",
  },
  {
    id: "insp-3",
    category: "美妆护肤",
    officialTag: "#换季护肤不踩雷",
    buff: "💧 美妆赛道精选话题倾斜推流",
    heatIndex: 92,
    titleCandidates: [
      "烂脸期自救指南：停用一切猛药后，我的屏障居然被这招修好了",
      "换季干痒爆皮？皮肤科医生教我的「精简三步法」照着抄",
      "平价护肤天花板！百元以内成分党真正回购空管的宝藏",
    ],
    angle: "主打「精简修护、成分科普、避免焦虑」，切勿使用任何医疗功效绝对化词汇。",
    whyHot: "换季敏感期读者刚需痛点强烈，评论区互动互助氛围极其活跃，易触发二次裂变。",
    recommendedTags: ["#敏感肌护肤", "#精简护肤", "#换季护肤", "#空瓶记"],
    goal: "教程",
    sourceKind: "builtin",
  },
  {
    id: "insp-4",
    category: "职场成长",
    officialTag: "#打工人自救指南",
    buff: "💼 职场青年话题榜 Top3 推荐",
    heatIndex: 89,
    titleCandidates: [
      "从职场老好人到课题分离：这套边界感沟通话术救了我的精神内耗",
      "汇报工作总被领导打断？麦肯锡金字塔原理一分钟落地模板",
      "工作5年才悟透的职场潜规则：拼体力是最蠢的晋升方式",
    ],
    angle: "以「情绪共鸣 + 即学即用工具包」切入，直击职场内耗与沟通卡点。",
    whyHot: "工作日午间 12:00 与晚间 21:00 完读率与分享率极高，朋友圈私域转发占比亮眼。",
    recommendedTags: ["#职场成长", "#打工人日常", "#情商沟通", "#汇报技巧"],
    goal: "经验分享",
    sourceKind: "builtin",
  },
  {
    id: "insp-5",
    category: "家居生活",
    officialTag: "#治愈系独居生活",
    buff: "🏡 温暖生活图文专区精选推荐",
    heatIndex: 86,
    titleCandidates: [
      "把20平出租屋爆改成日落小酒馆：花费不到500元的高幸福感好物",
      "独居第3年，这6个极简收纳习惯让我再也没乱过家",
      "下班回家不玩手机的生活实验：独居女孩治愈周五夜晚的仪式感",
    ],
    angle: "主打「低成本、高审美、情绪疗愈」，图文视觉色彩需保持温润暖调。",
    whyHot: "年轻租房与独居群体粘性极高，收藏意愿强烈，适合长线沉淀忠实粉丝。",
    recommendedTags: ["#独居生活", "#出租屋改造", "#生活碎片", "#极简生活"],
    goal: "清单",
    sourceKind: "builtin",
  },
  {
    id: "insp-6",
    category: "数码科技",
    officialTag: "#生产力工具测评",
    buff: "⚡ 科技新知流量池优先收录",
    heatIndex: 84,
    titleCandidates: [
      "AI工具别只用DeepSeek！这套自媒体全自动流水线实操拆解",
      "iPad千万别沦为爱奇艺！这4款学生党/打工人必装神器太香了",
      "2026年手机摄影神仙参数：用原相机拍出电影感大片的保姆级教程",
    ],
    angle: "聚焦「降本增效、工具替代、零门槛落地」，避免枯燥参数堆砌。",
    whyHot: "男性与数码高阶用户关注度高，搜索公域转化率稳定，品牌商单合作潜力大。",
    recommendedTags: ["#生产力工具", "#AI工具推荐", "#iPad玩机技巧", "#数码好物"],
    goal: "教程",
    sourceKind: "builtin",
  },
];
