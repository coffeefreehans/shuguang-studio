/**
 * 评论分析：把评论区文本聚合成需求信号。
 * 无评论抓取能力时的本地确定性分析——提问=选题线索，购买意向=转化信号。
 */
export interface RawComment {
  author: string;
  content: string;
  likeCount: number;
}

export type CommentIntent = "购买意向" | "提问" | "好评" | "建议吐槽" | "其他";

export interface CommentGroup {
  intent: CommentIntent;
  label: string;
  count: number;
  /** 该组按点赞排序的代表评论 */
  samples: RawComment[];
}

export interface CommentAnalysis {
  total: number;
  groups: CommentGroup[];
  /** 提问类评论生成的选题线索（按点赞降序） */
  topicSeeds: string[];
  summary: string;
}

const INTENT_RULES: Array<{ intent: CommentIntent; label: string; patterns: RegExp }> = [
  {
    intent: "购买意向",
    label: "求链接/在哪买——高转化信号",
    patterns: /(链接|哪里买|在哪买|求购|怎么买|下单|价格|多少钱|多少米|店铺)/,
  },
  {
    intent: "提问",
    label: "提问——选题线索",
    patterns: /(怎么|如何|什么|为什么|哪款|哪个|吗\s*$|？|\?)/,
  },
  {
    intent: "建议吐槽",
    label: "建议/吐槽——改进线索",
    patterns: /(但是|不过|缺点|踩雷|后悔|难用|希望|建议|吐槽)/,
  },
  {
    intent: "好评",
    label: "好评——内容验证",
    patterns: /(好看|喜欢|绝了|爱了|不错|有用|收藏|学习|赞)/,
  },
];

export function classifyComment(content: string): CommentIntent {
  for (const rule of INTENT_RULES) {
    if (rule.patterns.test(content)) return rule.intent;
  }
  return "其他";
}

export function analyzeComments(comments: RawComment[]): CommentAnalysis {
  if (comments.length === 0) {
    return {
      total: 0,
      groups: [],
      topicSeeds: [],
      summary: "没有采集到评论。",
    };
  }

  const buckets = new Map<CommentIntent, RawComment[]>();
  for (const c of comments) {
    const intent = classifyComment(c.content);
    buckets.set(intent, [...(buckets.get(intent) ?? []), c]);
  }

  const order: CommentIntent[] = ["购买意向", "提问", "建议吐槽", "好评", "其他"];
  const groups: CommentGroup[] = order
    .filter((intent) => buckets.has(intent))
    .map((intent) => ({
      intent,
      label: INTENT_RULES.find((r) => r.intent === intent)?.label ?? intent,
      count: buckets.get(intent)!.length,
      samples: [...buckets.get(intent)!]
        .sort((a, b) => b.likeCount - a.likeCount)
        .slice(0, 4),
    }));

  const topicSeeds = (buckets.get("提问") ?? [])
    .slice()
    .sort((a, b) => b.likeCount - a.likeCount)
    .slice(0, 6)
    .map((c) => c.content);

  const buyCount = buckets.get("购买意向")?.length ?? 0;
  const qCount = buckets.get("提问")?.length ?? 0;
  const parts: string[] = [`${comments.length} 条评论`];
  if (buyCount > 0) parts.push(`其中 ${buyCount} 条在求购买链接，转化信号强`);
  if (qCount > 0) parts.push(`${qCount} 条提问是现成的选题方向`);
  if (buyCount === 0 && qCount === 0) parts.push("以互动反馈为主，暂无强需求信号");

  return { total: comments.length, groups, topicSeeds, summary: `${parts.join("；")}。` };
}
