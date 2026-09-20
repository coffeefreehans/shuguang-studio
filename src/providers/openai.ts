import type { GeneratedNote } from "../domain/generator";
import type { LlmConfig } from "../domain/llm";
import { casePromptText, type CaseTemplate } from "../domain/case";
import type { AccountProfile, ContentGoal } from "../domain/types";
import { asStringArray, extractJson } from "./json";
import { normalizeToolResult } from "./local";
import type { GenerationProvider, ToolCall, ToolResultMap } from "./types";

const TOPICS_SYSTEM = `你是小红书内容运营专家。根据账号档案与内容目标，生成选题标题。
只输出 JSON，不要输出其它文字，格式：
{"topics": ["标题1", "标题2", ...]}
要求：标题口语化、有钩子、不超过 20 字、贴合赛道与产品、不要夸大宣传。选题要解决读者的一个具体问题或需求，而不是自嗨。`;

const NOTE_SYSTEM = `你是小红书内容运营专家。根据账号档案与选题，生成一篇完整笔记。
只输出 JSON，不要输出其它文字，格式：
{"titleOptions": ["候选标题..."], "selectedTitle": "选中的标题", "bodyText": "正文（分点、口语化，换行用\\n）", "tags": ["话题词1", "话题词2", ...], "coverText": "封面文案", "commentGuide": "评论引导语"}
要求：正文分点清晰、像真人分享、不虚构功效、不绝对化承诺，tags 为 3-5 个话题词（不带 #）。内容以读者价值为中心：解决一个具体问题、给出可操作的方法或清单，不要自嗨、不要空泛感悟。`;

/** xhs-* 工具族的系统提示词：统一要求严格 JSON 输出。 */
const TOOL_PROMPTS: Record<ToolCall["tool"], string> = {
  buddy: `你是小红书起号总控教练。基于给定的账号全量数据判断当前阶段与卡点。
只输出 JSON：{"stageSummary": "当前阶段的整体判断与策略（2-3句）", "blockerNotes": ["对每个卡点的一句补充解读，顺序与输入 blockers 一致"]}
注意：阶段与卡点由系统规则判定，你只做解读补充，不要新增或删除卡点。`,

  positioning: `你是小红书账号定位顾问。根据赛道、人群、优势信息产出完整定位方案。
只输出 JSON：
{"statement": "一句话定位", "positioningFormula": "定位公式拆解", "persona": {"personaName": "人设名", "oneLiner": "人设一句话", "toneTags": ["调性标签"], "bioSuggestion": "简介文案", "avatarKeywords": ["头像/视觉关键词"], "doNot": ["人设雷区"]}, "segments": [{"label": "人群分层", "painPoint": "痛点", "scenario": "场景", "contentHook": "内容钩子"}], "pillars": [{"name": "支柱名", "share": 40, "goal": "教程", "purpose": "作用", "exampleTopics": ["示例选题"]}], "differentiation": ["差异化建议"], "growthPath": [{"phase": "第1个月", "focus": "重点", "weeklyOutput": "周产量", "milestone": "里程碑"}], "risks": ["定位风险"]}
要求：3-4 个内容支柱且 share 合计 100；goal 只能取 种草/教程/避坑/测评/清单/探店/经验分享；建议必须具体可执行。`,

  hotspot: `你是小红书热点选题策划。结合监测热帖与账号定位，判断内容机会并生成选题。
只输出 JSON：
{"keyword": "核心关键词", "trends": ["趋势判断要点"], "topics": [{"title": "选题标题(≤20字)", "hook": "开头钩子", "goal": "教程", "score": 85, "angle": "切入角度", "why": "为什么现在值得写", "sourceTitle": "参考的热帖标题(如有)"}]}
要求：score 为 0-100 的机会分；若有热帖输入必须做差异化改写而不是照抄；goal 只能取 种草/教程/避坑/测评/清单/探店/经验分享。`,

  keywords: `你是小红书搜索关键词策划。围绕主题产出可在标题/正文/标签/评论区埋放的关键词布局。
只输出 JSON：
{"coreWord": "核心词", "keywords": [{"word": "关键词", "type": "核心词|长尾词|场景词|人群词", "demand": 80, "competition": 40, "placement": ["标题", "首句", "正文", "标签", "评论区"], "reason": "选择理由"}], "titlePatterns": ["含核心词的标题句式"], "bodyPlacement": "正文埋词操作说明", "tagSuggestions": ["标签组合"], "commentKeywords": ["评论区截流词"], "tips": ["埋词技巧"]}
要求：8-10 个关键词，覆盖核心/长尾/场景/人群四类；demand 与 competition 都是 0-100（competition 越低越好出排名）；核心词必须来自主题主干词。`,

  titles: `你是小红书爆款标题专家。围绕主题批量生成标题候选。
只输出 JSON：
{"topic": "主题", "candidates": [{"text": "标题文本(≤20字)", "style": "风格名如数字清单型/悬念提问型/反差劝退型"}]}
要求：至少 6 条、覆盖至少 4 种不同风格；口语化、有钩子、不夸大。系统会对每条自动评分排序，你只需负责生成候选。`,

  writer: `你是小红书笔记写作专家。根据账号档案与选题写出完整笔记。
只输出 JSON：
{"titleOptions": ["候选标题"], "selectedTitle": "选中标题(≤20字)", "bodyText": "正文（分点、口语化、换行用\\n，每段≤3行）", "tags": ["话题词(不带#)"], "coverText": "封面文案(≤10字)", "commentGuide": "评论引导语", "outline": [{"heading": "段落名", "intent": "该段意图"}], "writingNotes": ["写作手法说明"]}
要求：像真人分享、不虚构功效、不绝对化承诺；正文以读者价值为中心，给出可操作的方法或清单。若输入 profile.memory 非空，必须遵循这些历史验证经验。`,

  cover: `你是小红书封面设计顾问。为主题提炼卖点并给出封面方案。
只输出 JSON：
{"sellingPoint": "核心卖点一句话", "headlineOptions": ["封面主文案(≤10字)", "..."], "subheadlines": ["副文案"], "styles": [{"name": "风格名", "description": "说明", "layout": "版式说明", "bgColors": ["#FFF1E8"], "textColor": "#B4552D", "elements": ["视觉元素"], "fit": "适配内容", "matchScore": 90}], "layoutTips": ["排版要点"], "ctrTips": ["提升点击率要点"]}
要求：2-3 个视觉风格；主文案必须 ≤10 字；颜色用十六进制。`,

  layout: `你是小红书图文排版设计师。把一篇笔记拆成多页 3:4 图文方案。
只输出 JSON：
{"pages": [{"role": "封面|目录|正文|总结|互动", "headline": "本页大字标题", "body": ["要点行"], "visual": "视觉建议", "bgColor": "#FAFAFA"}], "tips": ["排版要点"]}
要求：第 1 页必须是封面；每页只讲一件事，要点 ≤5 行；总页数 4-10 页；最后一页是互动页。`,

  imaging: `你是小红书 AI 配图师。为笔记生成系列配图方案与绘图提示词。
只输出 JSON：
{"styleName": "系列风格名", "styleGuide": "风格指南", "palette": ["#hex"], "assets": [{"pageNo": 1, "type": "封面主图|实拍图|信息图|步骤图|氛围图|对比图", "prompt": "中文绘图提示词（可直接粘贴到 AI 绘图工具）", "negativePrompt": "负向提示词", "ratio": "3:4", "textOverlay": "图上文字建议", "notes": "使用建议"}], "consistencyTips": ["系列一致性技巧"]}
要求：提示词必须具体（主体/构图/光线/质感）；首页为封面主图；ratio 以 3:4 为主。`,

  audit: `你是小红书账号诊断师。基于系统计算的六维分数做解读。
只输出 JSON：
{"summary": "整体诊断结论（2-3句，指出最大卡点）", "dimensions": [{"key": "positioning|reserve|cadence|execution|data|compliance", "findings": ["发现"], "suggestions": ["建议"]}], "topRisks": ["风险"], "quickWins": ["速赢动作"]}
注意：分数由系统计算，你只补充 findings/suggestions 的文字解读，key 必须与输入一致。`,

  analytics: `你是小红书数据复盘分析师。基于单篇笔记的指标与参考线做诊断。
只输出 JSON：
{"verdict": "总体结论（指出最优先解决的问题）", "problems": [{"area": "点击率|收藏转化|评论互动|互动率|涨粉|曝光", "severity": "critical|warning|info", "evidence": "数据证据", "diagnosis": "问题诊断", "fix": "改进动作", "toolId": "titles|writer|cover|layout|audit|analytics"}], "rules": ["沉淀的可复用规律"]}
注意：指标数值由系统计算并以输入为准，你的诊断必须引用这些数值，不得编造。`,
};

const DEAI_INSTRUCTION = `额外要求（去 AI 味）：禁止使用「总而言之/综上所述/值得一提的是/众所周知/首先其次最后/让我们一起」等 AI 惯用语；多用口语短句和具体细节，删掉空泛收尾；像真实用户在分享，不像在写报告。`;

export interface TokenUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  prompt_cache_hit_tokens?: number;
  prompt_cache_miss_tokens?: number;
}

/**
 * 根据 DeepSeek 官方计费标准与 4 倍利润法则计算应扣除的用户积分：
 * 100 积分 = 1 元。扣除积分 = API实际成本(元) * 100 * 4 = API实际成本 * 400。
 * 官方标准（人民币 / 100万 tokens）：
 * - 缓存命中输入：0.04 元 / 1M
 * - 缓存未命中输入：2.00 元 / 1M
 * - 输出：8.00 元 / 1M
 */
export function calculateCreditsFromUsage(usage?: TokenUsage): number {
  if (!usage) return 2.5;
  const inTokens = usage.prompt_tokens ?? 0;
  const outTokens = usage.completion_tokens ?? 0;
  const hitTokens = usage.prompt_cache_hit_tokens ?? 0;
  const missTokens =
    usage.prompt_cache_miss_tokens ?? Math.max(0, inTokens - hitTokens);

  const costRmb =
    (hitTokens * 0.04 + missTokens * 2.0 + outTokens * 8.0) / 1_000_000;
  const credits = costRmb * 400;
  // 保留 1 位小数，最低扣 0.1 积分
  return Math.max(0.1, Math.round(credits * 10) / 10);
}

export class OpenAIProvider implements GenerationProvider {
  readonly id = "openai";
  readonly label: string;
  public lastUsage?: TokenUsage;
  public lastCredits: number = 0;

  constructor(private config: LlmConfig) {
    this.label = `OpenAI 兼容（${config.model || "未设置模型"}）`;
  }

  async generateTopics(
    profile: AccountProfile,
    goal: ContentGoal,
    count: number,
  ): Promise<string[]> {
    const content = await this.chat([
      { role: "system", content: TOPICS_SYSTEM },
      {
        role: "user",
        content: JSON.stringify({ profile, goal, count }),
      },
    ]);
    const json = extractJson(content);
    const topics = asStringArray(
      (json as Record<string, unknown> | null)?.topics,
    );
    if (topics.length === 0) {
      throw new Error("模型未返回有效选题，请检查模型配置或重试");
    }
    return topics.slice(0, count);
  }

  async generateNote(
    profile: AccountProfile,
    goal: ContentGoal,
    topicTitle: string,
    caseTemplate?: CaseTemplate,
  ): Promise<GeneratedNote> {
    const caseLine = caseTemplate
      ? `\n严格按以下案例模板写作：\n${casePromptText(caseTemplate)}`
      : "";
    const content = await this.chat([
      { role: "system", content: NOTE_SYSTEM + caseLine },
      {
        role: "user",
        content: JSON.stringify({ profile, goal, topicTitle }),
      },
    ]);
    const json = extractJson(content) as Record<string, unknown> | null;
    const o = json ?? {};
    const titleOptions = asStringArray(o.titleOptions);
    const tags = asStringArray(o.tags)
      .slice(0, 6)
      .map((t) => t.replace(/^#/, "").trim())
      .filter(Boolean);
    const bodyText = typeof o.bodyText === "string" ? o.bodyText.trim() : "";
    if (!bodyText) {
      throw new Error("模型未返回有效正文，请重试");
    }
    return {
      topicTitle,
      titleOptions: titleOptions.length ? titleOptions : [topicTitle],
      selectedTitle:
        typeof o.selectedTitle === "string" && o.selectedTitle.trim()
          ? o.selectedTitle.trim()
          : (titleOptions[0] ?? topicTitle),
      bodyText,
      tags,
      coverText: typeof o.coverText === "string" ? o.coverText : "",
      commentGuide:
        typeof o.commentGuide === "string" ? o.commentGuide : "",
    };
  }

  async runTool<C extends ToolCall>(call: C): Promise<ToolResultMap[C["tool"]]> {
    let system = TOOL_PROMPTS[call.tool];
    if (call.tool === "writer" && (call.input as { deAI?: boolean }).deAI) {
      system += `
${DEAI_INSTRUCTION}`;
    }
    const user = this.toolUserPayload(call);
    let raw: unknown = null;
    try {
      const content = await this.chat([
        { role: "system", content: system },
        { role: "user", content: user },
      ]);
      raw = extractJson(content);
    } catch {
      // 模型调用失败时静默降级到本地引擎，保证工具可用
      raw = null;
    }
    // 归一化兜底：LLM 缺字段时回退本地引擎结果
    return normalizeToolResult(call, raw) as ToolResultMap[C["tool"]];
  }

  private toolUserPayload(call: ToolCall): string {
    switch (call.tool) {
      case "buddy":
      case "audit": {
        const i = call.input;
        return JSON.stringify({
          profile: {
            track: i.profile.contentTrack,
            position: i.profile.accountPosition,
            audience: i.profile.targetAudience,
            product: i.profile.productName,
            style: i.profile.writingStyle,
            conversionGoal: i.profile.conversionGoal,
          },
          noteCount: i.notes.length,
          publishedCount: i.notes.filter((n) => n.status === "published").length,
          recordCount: i.records.length,
        });
      }
      case "analytics": {
        const i = call.input;
        return JSON.stringify({
          note: i.note
            ? {
                title: i.note.selectedTitle,
                goal: i.note.goal,
                structureCaseId: i.note.caseId ?? null,
              }
            : null,
          totals: i.records.reduce(
            (acc, r) => ({
              views: acc.views + r.viewCount,
              likes: acc.likes + r.likeCount,
              favorites: acc.favorites + r.favoriteCount,
              comments: acc.comments + r.commentCount,
              shares: acc.shares + r.shareCount,
              followerGrowth: acc.followerGrowth + r.followerGrowth,
            }),
            { views: 0, likes: 0, favorites: 0, comments: 0, shares: 0, followerGrowth: 0 },
          ),
          benchmarks: { likeRate: 0.03, favoriteRate: 0.03, commentRate: 0.005 },
        });
      }
      default:
        return JSON.stringify(call.input);
    }
  }

  private async chat(
    messages: Array<{ role: string; content: string }>,
  ): Promise<string> {
    const base = this.config.baseUrl.trim().replace(/\/+$/, "");
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.config.apiKey.trim()
          ? { Authorization: `Bearer ${this.config.apiKey.trim()}` }
          : {}),
      },
      body: JSON.stringify({
        model: this.config.model.trim(),
        messages,
        temperature: 0.7,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`模型请求失败 (${res.status})：${text.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: TokenUsage;
    };
    if (data.usage) {
      this.lastUsage = data.usage;
      this.lastCredits = calculateCreditsFromUsage(data.usage);
    } else {
      this.lastCredits = 2.5; // 缺省保底
    }
    return data.choices?.[0]?.message?.content ?? "";
  }
}
