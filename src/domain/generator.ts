import type {
  AccountProfile,
  ContentGoal,
  WritingStyle,
} from "./types";
import type { CaseTemplate } from "./case";

export const DEFAULT_PROFILE: AccountProfile = {
  id: "default",
  accountName: "我的小红书账号",
  accountPosition: "",
  targetAudience: "",
  contentTrack: "美妆个护",
  productName: "",
  productSellingPoints: "",
  writingStyle: "素人分享",
  conversionGoal: "种草",
};

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function hashString(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) {
    h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function seedOf(profile: AccountProfile, goal: ContentGoal): number {
  return hashString(
    `${profile.contentTrack}|${goal}|${profile.productName}|${profile.writingStyle}`,
  );
}

function fill(template: string, profile: AccountProfile): string {
  const product = profile.productName.trim() || profile.contentTrack;
  const audience = profile.targetAudience.trim() || "姐妹们";
  return template
    .split("{product}")
    .join(product)
    .split("{audience}")
    .join(audience);
}

const TITLE_TEMPLATES: Record<ContentGoal, string[]> = {
  种草: [
    "{product}到底值不值得入？我用了一个月说真话",
    "被问爆的{product}，这一篇一次讲清楚",
    "{audience}都在问的{product}，实测来了",
    "后悔没早买的{product}，太香了",
    "不是广，{product}真实使用感受",
    "{product}保姆级种草，附避坑点",
    "学生党也能闭眼入的{product}",
  ],
  教程: [
    "{product}手把手教程，看这一篇就够了",
    "从零开始学会{product}，超详细步骤",
    "{audience}必看的{product}入门指南",
    "三步搞定{product}，亲测有效",
    "{product}进阶技巧，效率翻倍",
    "新手也能学会的{product}完整流程",
  ],
  避坑: [
    "{product}这5个坑，90%的人都踩过",
    "买{product}前先看这篇，能省不少钱",
    "劝退！{product}这些情况别碰",
    "{product}踩雷复盘，别再交智商税",
    "关于{product}，没人告诉你的实话",
    "{product}的隐形坑，提前避雷",
  ],
  测评: [
    "{product}深度测评：优点缺点都讲",
    "横向对比3款{product}，看完不纠结",
    "{product}真实测评，数据说话",
    "连测7天{product}，结果有点意外",
    "{product}值不值？我的测评结论",
    "半价和原价的{product}，差别有多大",
  ],
  清单: [
    "{product}相关好物清单，一次收藏",
    "{audience}必备的{product}清单来了",
    "我的{product}私藏清单，无保留分享",
    "{product}全攻略清单，照着买就行",
    "高性价比的{product}清单，闭眼抄",
  ],
  探店: [
    "这家{product}也太会了，全程无广",
    "跟着攻略去的{product}，真实体验",
    "{product}探店实录，氛围感拉满",
    "周末去哪儿？这家{product}值得一去",
    "{product}打卡报告，值不值得排队",
  ],
  经验分享: [
    "做了{product}半年，我的真实经验",
    "关于{product}，我踩过的坑和总结",
    "{product}从0到1，我的心得分享",
    "坚持{product}30天，我的变化",
    "{product}这件事，我想说点不一样的",
  ],
};

const HOOKS: Record<WritingStyle, string[]> = {
  素人分享: [
    "先说结论：{product}我真的自用了一段时间，来说点实在的。",
    "作为一个普通用户，{product}用下来没有网上吹得那么玄，但确实有亮点。",
    "不整虚的，直接说{product}我喜欢的点和劝退的点。",
  ],
  专业测评: [
    "这次把{product}按几个维度拆开测了一遍，结论放前面。",
    "参数和数据都过了一遍，{product}的优势和短板很清楚。",
    "测评维度：使用感、性价比、耐用度。{product}逐项说。",
  ],
  情绪共鸣: [
    "有没有姐妹和我一样，在{product}上反复纠结？今天终于想通了。",
    "当初纠结了很久才入手{product}，现在回头看，值。",
    "真的劝所有还在犹豫的人，{product}这件事别拖。",
  ],
  清单总结: [
    "把{product}相关的东西整理成一份清单，收藏这一篇就够。",
    "一份可以直接照做的{product}清单，按顺序往下看。",
    "整理了{product}最值得关注的点，分条列给你。",
  ],
  避坑提醒: [
    "先泼个冷水：{product}不是所有人都适合，这些情况要避开。",
    "买{product}之前，请先看完这几点，能少走弯路。",
    "说几个{product}容易踩的坑，提前知道不吃亏。",
  ],
};

const BULLETS: Record<ContentGoal, string[]> = {
  种草: [
    "· 真实体验：{product}上手两周，最直观的感受是省心。",
    "· 适合人群：如果你也和我一样有这种需求，{product}会很合适。",
    "· 小缺点：{product}不是十全十美，这里要客观提一下。",
    "· 怎么选：预算有限的话，{product}的入门款也够用。",
    "· 一句话：愿意回购，{product}属于买了不后悔的类型。",
  ],
  教程: [
    "· 第一步：先把{product}的基础配置准备好，避免返工。",
    "· 第二步：按顺序操作，注意{product}这里容易出错。",
    "· 第三步：完成后做一次检查，确认{product}效果符合预期。",
    "· 常见问题：{product}遇到卡顿时，优先排查这两点。",
    "· 进阶技巧：熟练后可以试这个用法，效率更高。",
  ],
  避坑: [
    "· 坑一：{product}别只看价格，配套成本容易被忽略。",
    "· 坑二：{product}的宣传参数要看清楚，别被话术带偏。",
    "· 坑三：{product}的售后和退换规则，下单前先确认。",
    "· 怎么避：横向对比后再决定，{product}不必急着下单。",
    "· 总结：{product}可以买，但要买对版本、对场景。",
  ],
  测评: [
    "· 优点：{product}在核心功能上表现稳定，没有明显短板。",
    "· 缺点：{product}的配件/扩展性一般，重度使用要注意。",
    "· 使用感：{product}上手门槛低，新手也容易适应。",
    "· 性价比：同价位里，{product}属于中上水平。",
    "· 结论：{product}适合追求省心的人，参数党另说。",
  ],
  清单: [
    "· 入门必入：{product}的基础款，满足日常需求。",
    "· 进阶可选：预算够再考虑{product}的高配。",
    "· 配套建议：和{product}搭配使用的两个小件。",
    "· 避雷：这一款{product}性价比一般，不推荐。",
    "· 抄作业：直接按这个组合入手{product}。",
  ],
  探店: [
    "· 位置：{product}在商圈里，交通还算方便。",
    "· 环境：整体氛围不错，{product}的拍照点很多。",
    "· 体验：{product}的服务和出品都在线。",
    "· 价格：人均参考，{product}属于中等偏上。",
    "· 建议：避开高峰时段，{product}体验会好很多。",
  ],
  经验分享: [
    "· 起步阶段：{product}最难的是坚持，前期别追求完美。",
    "· 关键转折：找到适合自己的节奏后，{product}就顺了。",
    "· 我的方法：把{product}拆成小目标，每天推进一点。",
    "· 踩过的坑：{product}初期我犯了这几个错。",
    "· 给你的建议：别照搬，{product}要结合自己的情况。",
  ],
};

const CLOSERS: string[] = [
  "以上就是这次分享，有问题评论区聊，看到都会回。",
  "觉得有用的话点个赞收藏，下次要用不迷路。",
  "还有想了解的可以在评论区问我，尽量一个个回。",
  "如果这篇帮到了你，记得关注我，之后持续更新。",
];

const TAG_POOL: Record<string, string[]> = {
  美妆个护: ["美妆", "护肤", "好物分享", "种草", "测评", "平价好物"],
  家居生活: ["家居", "收纳", "装修", "租房改造", "好物推荐", "生活"],
  母婴育儿: ["母婴", "育儿", "带娃", "新手妈妈", "好物分享", "亲子"],
  职场教育: ["职场", "学习", "自我提升", "效率", "干货", "成长"],
  旅行探店: ["探店", "旅行", "打卡", "周末去哪儿", "本地生活", "攻略"],
  穿搭: ["穿搭", "ootd", "通勤穿搭", "显瘦穿搭", "平价穿搭", "衣橱"],
  美食: ["美食", "探店", "家常菜", "减脂餐", "烘焙", "好吃不贵"],
  影视娱乐: ["影视", "电影推荐", "追剧", "剧评", "娱乐", "观后感"],
  游戏: ["游戏", "手游", "游戏攻略", "单机游戏", "开黑", "游戏推荐"],
  健身运动: ["健身", "运动", "减脂", "增肌", "居家健身", "自律"],
  情感生活: ["情感", "恋爱", "自我成长", "治愈", "生活感悟", "亲密关系"],
};

const COVER_TEXTS: string[] = [
  "{product}真实体验",
  "{product}避坑指南",
  "{product}超全攻略",
  "看完再买{product}",
  "{product}值不值",
];

const COMMENT_GUIDES: string[] = [
  "评论区说说你的情况，我帮你参考怎么选。",
  "你用过{product}吗？感觉怎么样，一起聊聊。",
  "关于{product}还有什么想问的，直接留言。",
];

export interface GeneratedNote {
  topicTitle: string;
  titleOptions: string[];
  selectedTitle: string;
  bodyText: string;
  tags: string[];
  coverText: string;
  commentGuide: string;
}

export function generateTopics(
  profile: AccountProfile,
  goal: ContentGoal,
  count = 10,
): string[] {
  const rng = mulberry32(seedOf(profile, goal));
  const templates = TITLE_TEMPLATES[goal];
  const out: string[] = [];
  const used = new Set<string>();
  let guard = 0;
  while (out.length < count && guard < count * 8) {
    guard += 1;
    const t = fill(pick(rng, templates), profile);
    if (!used.has(t)) {
      used.add(t);
      out.push(t);
    }
  }
  return out;
}

export function generateNote(
  profile: AccountProfile,
  goal: ContentGoal,
  topicTitle: string,
  caseTemplate?: CaseTemplate,
): GeneratedNote {
  const rng = mulberry32(
    hashString(seedOf(profile, goal) + "|" + topicTitle),
  );

  let hook: string;
  let bullets: string[];
  if (caseTemplate) {
    hook = fill(caseTemplate.hook, profile);
    bullets = caseTemplate.outline.map((o) => fill(o, profile));
  } else {
    hook = fill(pick(rng, HOOKS[profile.writingStyle]), profile);
    bullets = [];
    const bulletCount = 3 + Math.floor(rng() * 2);
    const bulletPool = [...BULLETS[goal]];
    for (let i = 0; i < bulletCount && bulletPool.length > 0; i += 1) {
      const idx = Math.floor(rng() * bulletPool.length);
      bullets.push(fill(bulletPool.splice(idx, 1)[0], profile));
    }
  }
  const closer = pick(rng, CLOSERS);

  const tagPool = TAG_POOL[profile.contentTrack] ?? TAG_POOL["美妆个护"];
  const tags: string[] = [];
  const tagCopy = [...tagPool];
  for (let i = 0; i < 4 && tagCopy.length > 0; i += 1) {
    const idx = Math.floor(rng() * tagCopy.length);
    tags.push(tagCopy.splice(idx, 1)[0]);
  }

  const titleOptions = TITLE_TEMPLATES[goal]
    .map((t) => fill(t, profile))
    .slice(0, 5);
  const selectedTitle =
    titleOptions.includes(topicTitle)
      ? topicTitle
      : (titleOptions[0] ?? topicTitle);

  const bodyText = [hook, "", ...bullets, "", closer].join("\n");
  const coverText = fill(pick(rng, COVER_TEXTS), profile);
  const commentGuide = fill(pick(rng, COMMENT_GUIDES), profile);

  return {
    topicTitle,
    titleOptions,
    selectedTitle,
    bodyText,
    tags,
    coverText,
    commentGuide,
  };
}
