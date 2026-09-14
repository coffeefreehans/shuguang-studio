/**
 * xhs-writer 笔记写作：生成正文框架 + 完整笔记，适配小红书内容模型。
 * 本地通道复用确定性生成器（generator.ts），额外输出大纲与写法说明。
 */
import { generateNote, type GeneratedNote } from "../generator";
import type { CaseTemplate } from "../case";
import type { AccountProfile, ContentGoal, WritingStyle } from "../types";

export interface WriterInput {
  profile: AccountProfile;
  goal: ContentGoal;
  topic: string;
  caseTemplate?: CaseTemplate | null;
  /** 用户指定标题方向（可选） */
  titleHint?: string;
  /** 去 AI 味：清洗套话与空泛收尾 */
  deAI?: boolean;
}

export interface WriterOutlineItem {
  heading: string;
  intent: string;
}

export interface WriterResult {
  topic: string;
  titleOptions: string[];
  selectedTitle: string;
  bodyText: string;
  tags: string[];
  coverText: string;
  commentGuide: string;
  /** 正文结构说明（每段意图） */
  outline: WriterOutlineItem[];
  /** 写作手法提示 */
  writingNotes: string[];
}

const GOAL_OUTLINES: Record<ContentGoal, WriterOutlineItem[]> = {
  种草: [
    { heading: "真实开场", intent: "第一句交代使用时长/场景，建立「真用过」的信任" },
    { heading: "核心亮点", intent: "讲 1-2 个最打动你的点，配具体细节" },
    { heading: "客观缺点", intent: "主动说一个不足，反而提升可信度" },
    { heading: "适合人群", intent: "明确「谁适合买」，帮读者对号入座" },
    { heading: "行动建议", intent: "给购买/尝试建议 + 评论区互动引导" },
  ],
  教程: [
    { heading: "成果前置", intent: "先展示做完后的效果，证明值得学" },
    { heading: "准备清单", intent: "列齐工具/材料，降低启动门槛" },
    { heading: "分步操作", intent: "步骤编号化，每步只做一件事" },
    { heading: "常见翻车点", intent: "指出新手最容易错的环节并给解法" },
    { heading: "效果验收", intent: "教读者判断自己做没做对 + 收藏引导" },
  ],
  避坑: [
    { heading: "反常识开场", intent: "直接劝退或泼冷水，制造停留" },
    { heading: "坑点拆解", intent: "逐条列出坑，每条带一个真实场景" },
    { heading: "原因分析", intent: "解释为什么会这样，建立专业感" },
    { heading: "正确姿势", intent: "给出建设性替代方案，不只否定" },
    { heading: "自查清单", intent: "让读者对照检查 + 评论互动" },
  ],
  测评: [
    { heading: "结论先行", intent: "第一段就给测评结论，尊重读者时间" },
    { heading: "维度说明", intent: "交代测评维度和方法，证明客观" },
    { heading: "逐项对比", intent: "按维度逐项说优缺点，数据支撑" },
    { heading: "横向参照", intent: "和同价位竞品对比，给出位置感" },
    { heading: "购买建议", intent: "分人群给结论：谁该买、谁不该" },
  ],
  清单: [
    { heading: "清单价值", intent: "一句话说明这份清单解决什么问题" },
    { heading: "必入项", intent: "3-5 个核心推荐，每条带理由" },
    { heading: "进阶项", intent: "预算充足再考虑的选项" },
    { heading: "避雷项", intent: "明确不推荐的，强化信任" },
    { heading: "收藏引导", intent: "提醒收藏备用 + 关注更新" },
  ],
  探店: [
    { heading: "结论速览", intent: "值不值得去、人均多少，先说清" },
    { heading: "环境氛围", intent: "描述出片点和体验感受" },
    { heading: "必点推荐", intent: "具体到菜品/项目，给避雷项" },
    { heading: "实用信息", intent: "位置/排队/预算等决策信息" },
    { heading: "互动提问", intent: "问读者还去过哪家，引评论" },
  ],
  经验分享: [
    { heading: "故事起点", intent: "从具体困境讲起，引发共鸣" },
    { heading: "转折关键", intent: "什么改变了局面，突出方法论" },
    { heading: "方法拆解", intent: "把经验整理成可复制的 2-3 条" },
    { heading: "真实变化", intent: "用前后对比证明有效" },
    { heading: "给你的话", intent: "回到读者，给一句可执行的建议" },
  ],
};

const STYLE_NOTES: Record<WritingStyle, string> = {
  素人分享: "口语短句为主，句子长短交错；多用「我」的视角，少用专业术语。",
  专业测评: "每个结论都要有依据（数据/对比/时长），克制形容词。",
  情绪共鸣: "先接住情绪再给方法；用「是不是你也」句式拉近距离。",
  清单总结: "每条独立可读，格式统一；条数控制在 3-7 条。",
  避坑提醒: "语气坚定但不贩卖焦虑；每个坑都配解法。",
};

/** 本地确定性写作引擎。 */
export function generateWriterResult(input: WriterInput): WriterResult {
  const note: GeneratedNote = generateNote(
    input.profile,
    input.goal,
    input.topic,
    input.caseTemplate ?? undefined,
  );
  const outline = input.caseTemplate
    ? input.caseTemplate.outline.map((o) => ({
        heading: o.replace(/^·\s*/, "").split("：")[0],
        intent: o.replace(/^·\s*/, ""),
      }))
    : GOAL_OUTLINES[input.goal];

  const writingNotes = [
    STYLE_NOTES[input.profile.writingStyle],
    "正文每段不超过 3 行，多用换行和小标题，适配手机阅读。",
    input.caseTemplate
      ? `已套用「${input.caseTemplate.name}」结构：${input.caseTemplate.writingTips}`
      : "结尾保留一个开放式问题，评论互动能撬动二次推流。",
  ];
  if (input.titleHint?.trim()) {
    writingNotes.push(`标题方向已按要求调整：「${input.titleHint.trim()}」`);
  }
  if (input.profile.memory?.length) {
    writingNotes.push(`已应用画像记忆（${input.profile.memory.length} 条）：${input.profile.memory[0]}`);
  }

  const selectedTitle = input.titleHint?.trim() || note.selectedTitle;

  return {
    topic: input.topic,
    titleOptions: selectedTitle === note.selectedTitle
      ? note.titleOptions
      : [selectedTitle, ...note.titleOptions.filter((t) => t !== selectedTitle)],
    selectedTitle,
    bodyText: note.bodyText,
    tags: note.tags,
    coverText: note.coverText,
    commentGuide: note.commentGuide,
    outline,
    writingNotes,
  };
}

/** LLM 返回归一化：正文必须存在，其余字段缺失回退本地。 */
export function normalizeWriterResult(raw: unknown, input: WriterInput): WriterResult {
  const base = generateWriterResult(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

  const bodyText = typeof o.bodyText === "string" ? o.bodyText.trim() : "";
  if (!bodyText) return base;

  let titleOptions = strArr(o.titleOptions);
  if (titleOptions.length === 0) titleOptions = base.titleOptions;
  const selectedTitle =
    typeof o.selectedTitle === "string" && o.selectedTitle.trim()
      ? o.selectedTitle.trim()
      : (input.titleHint?.trim() || titleOptions[0] || base.selectedTitle);

  let outline = base.outline;
  if (Array.isArray(o.outline)) {
    const items: WriterOutlineItem[] = [];
    for (const item of o.outline) {
      if (typeof item === "string" && item.trim()) {
        items.push({ heading: item.trim().slice(0, 12), intent: item.trim() });
      } else if (typeof item === "object" && item !== null) {
        const io = item as Record<string, unknown>;
        if (typeof io.heading === "string" && io.heading.trim()) {
          items.push({
            heading: io.heading.trim(),
            intent: typeof io.intent === "string" ? io.intent : "",
          });
        }
      }
    }
    if (items.length > 0) outline = items;
  }

  return {
    topic: input.topic,
    titleOptions,
    selectedTitle,
    bodyText,
    tags: strArr(o.tags).map((t) => t.replace(/^#/, "").trim()).filter(Boolean).slice(0, 6),
    coverText: typeof o.coverText === "string" ? o.coverText : base.coverText,
    commentGuide: typeof o.commentGuide === "string" ? o.commentGuide : base.commentGuide,
    outline,
    writingNotes: strArr(o.writingNotes).length ? strArr(o.writingNotes) : base.writingNotes,
  };
}
