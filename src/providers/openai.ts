import type { GeneratedNote } from "../domain/generator";
import type { LlmConfig } from "../domain/llm";
import { casePromptText, type CaseTemplate } from "../domain/case";
import type { AccountProfile, ContentGoal } from "../domain/types";
import { asStringArray, extractJson } from "./json";
import { normalizeToolResult } from "./local";
import type { GenerationProvider, ToolCall, ToolResultMap } from "./types";

const TOPICS_SYSTEM = `你是一名拥有操盘千万级曝光经验的小红书爆款内容总监。
根据账号画像与内容目标，策划具备高点击率与高互动潜力的爆款选题。

【爆款选题策划法则】
1. 搜索+推荐双轮驱动：选题既要有搜索刚需词，又要在信息流瀑布流中有强烈的点击冲动。
2. 拒绝自嗨：每个选题必须针对具体人群、具体痛点场景，提供不可替代的解法。
3. 爆款选题核心模型：
   - 负向劝退/损失厌恶型（如：“听劝！去XX前先看这篇少花冤枉钱”）
   - 极简抄作业/数字量化型（如：“熬夜党自救！3步把暗沉脸拉回发光状态”）
   - 人群对号入座型（如：“25+混油皮打工人，这份精简护肤清单闭眼收”）
   - 认知反差/反常识型（如：“以为是智商税，用了半个月彻底打脸”）
   - 救急锦囊/对比测评型（如：“横评5款热门单品！别再花冤枉钱了”）

只输出严格符合规范的 JSON，不要输出其它任何文字：
{"topics": ["选题1", "选题2", ...]}
要求：每个标题不超过 20 字，口语化、直击痛点、有情绪钩子、严禁虚假夸大宣传。`;

const NOTE_SYSTEM = `你是一位深谙小红书推荐算法（CES体系）的爆款内容主笔，兼具5年真实分享经验的头部博主。
根据给定的账号画像、人设与选题，产出一篇高点击、高完播、高互动、高转化的顶级网感笔记。

【小红书高级网感与算法底层逻辑】
1. 完播率决胜法则（黄金前3秒）：
   - 第一句话必须在手机屏幕第一屏抓住眼球，严禁任何废话客套（绝对禁止“哈喽大家好/今天来分享/很久没更新了”等）！
   - 开篇直接抛出：反常识颠覆、扎心痛点、震撼对比或戏剧性结果。
2. 手机端视觉呼吸感排版（极其重要）：
   - 100% 适配移动端滑屏体验：正文单段严禁超过 2-3 行，每段之间必须使用空行（\\n\\n）隔开！
   - 每 2-3 句话自然融入 1 个精准 Emoji 作为视觉锚点与视线引导（如 💡、⚠️、✨、📌、💬），禁止无意义滥用。
   - 分点采用短小清晰的编号或小标题（如「01. 真实痛点」「02. 关键转折」），节奏明快。
3. 五感具象颗粒度（彻底告别空洞与公文腔）：
   - 严禁空泛形容词（如“效果非常好/体验很不错/质感很高级”）。
   - 必须使用五感与具象生活细节：触觉（“一抹化水/清爽不黏发丝”）、嗅觉（“雨后雪松的清冽冷香”）、视觉（“像剥了壳的鸡蛋透出健康微光”）、真实场景（“早上赶地铁戴口罩/熬夜改方案到凌晨两点”）。
4. 标题与封面双漏斗协同：
   - coverText（封面大字）：严格 ≤10 个汉字！必须是极端反差、痛点放大或利益承诺（如：“劝退！千万别买！”“原来一直用错了”“熬夜党照着抄”），专为 3:4 瀑布流0.5秒抓眼设计。
   - selectedTitle（外显标题）：≤20 字，高点击率二极管标题，踩中搜索核心词与情绪共鸣点。
   - titleOptions：提供 5 组不同风格的爆款标题候选（反常识/损失厌恶/极速见效/人群对号/悬念反差）。
5. 首评埋雷机制（commentGuide）：
   - 评论率是算法撬动更大公域流量池的关键杠杆。
   - 绝不要写“大家觉得呢/欢迎评论区交流”这种无效废话。
   - 必须设计一句作者首评引导：抛出争议性观点、自嘲式槽点、求作业问询或选A还是选B的互动诱饵，激发读者在评论区激情留言。
6. 标签 tags 矩阵：
   - 3-5 个无 # 话题词：必须包含 1 个行业大词（如“护肤”）+ 2 个核心品类词（如“油痘肌”“水乳分享”）+ 1 个场景/人群长尾词（如“学生党平价好物”）。

只输出严格合法的 JSON，禁止输出任何外部文字，格式：
{"titleOptions": ["候选标题1", "候选标题2", "候选标题3", "候选标题4", "候选标题5"], "selectedTitle": "选中的最优外显标题(≤20字)", "bodyText": "正文（黄金首句破题，单段≤2-3行，段间空行\\n\\n，五感具象细节，真实博主口吻）", "tags": ["话题词1", "话题词2", "话题词3", "话题词4"], "coverText": "封面大字文案(≤10字，极其抓眼)", "commentGuide": "首评埋雷引导语(挑起讨论/争议/对号入座)"}`;

/** xhs-* 工具族的系统提示词：统一要求严格 JSON 输出。 */
const TOOL_PROMPTS: Record<ToolCall["tool"], string> = {
  buddy: `你是小红书起号总控教练。基于给定的账号全量数据判断当前阶段与卡点。
只输出 JSON：{"stageSummary": "当前阶段的整体判断与策略（2-3句）", "blockerNotes": ["对每个卡点的一句补充解读，顺序与输入 blockers 一致"]}
注意：阶段与卡点由系统规则判定，你只做解读补充，不要新增或删除卡点。`,

  positioning: `你是小红书账号定位顾问。根据赛道、人群、优势信息产出精炼、可直接执行的定位方案。
只输出 JSON：
{"statement": "一句话定位(≤25字)", "positioningFormula": "人设×人群×赛道(≤25字)", "persona": {"personaName": "人设名(≤8字)", "oneLiner": "人设一句话(≤20字)", "toneTags": ["调性标签(≤3个)"], "bioSuggestion": "主页简介(≤40字)", "avatarKeywords": ["视觉关键词(2-3个)"], "doNot": ["雷区(2-3条，每条≤12字)"]}, "segments": [{"label": "人群(≤8字)", "painPoint": "痛点(≤12字)", "scenario": "场景(≤12字)", "contentHook": "钩子(≤15字)"}], "pillars": [{"name": "支柱名(≤6字)", "share": 40, "goal": "教程", "purpose": "作用(≤15字)", "exampleTopics": ["示例选题(1-2条，≤18字)"]}], "differentiation": ["差异点(2-3条，每条≤18字)"], "growthPath": [{"phase": "第1月·冷启动", "focus": "重点(≤15字)", "weeklyOutput": "周产量(≤15字)", "milestone": "里程碑(≤15字)"}], "risks": ["风险(2-3条，每条≤15字)"]}
要求：短平快、去废话套话，每个字段严格精简；3-4 个内容支柱且 share 合计 100；goal 只能取 种草/教程/避坑/测评/清单/探店/经验分享。`,

  hotspot: `你是小红书热点选题策划。结合监测热帖与账号定位，判断内容机会并生成选题。
只输出 JSON：
{"keyword": "核心关键词", "trends": ["趋势判断要点"], "topics": [{"title": "选题标题(≤20字)", "hook": "开头钩子", "goal": "教程", "score": 85, "angle": "切入角度", "why": "为什么现在值得写", "sourceTitle": "参考的热帖标题(如有)"}]}
要求：score 为 0-100 的机会分；若有热帖输入必须做差异化改写而不是照抄；goal 只能取 种草/教程/避坑/测评/清单/探店/经验分享。`,

  keywords: `你是小红书搜索关键词策划。围绕主题产出可在标题/正文/标签/评论区埋放的关键词布局。
只输出 JSON：
{"coreWord": "核心词", "keywords": [{"word": "关键词", "type": "核心词|长尾词|场景词|人群词", "demand": 80, "competition": 40, "placement": ["标题", "首句", "正文", "标签", "评论区"], "reason": "选择理由"}], "titlePatterns": ["含核心词的标题句式"], "bodyPlacement": "正文埋词操作说明", "tagSuggestions": ["标签组合"], "commentKeywords": ["评论区截流词"], "tips": ["埋词技巧"]}
要求：8-10 个关键词，覆盖核心/长尾/场景/人群四类；demand 与 competition 都是 0-100（competition 越低越好出排名）；核心词必须来自主题主干词。`,

  titles: `你是小红书爆款标题专家，精通二极管双向刺激法与搜索+推荐点击率模型。围绕主题批量生成高点击率候选。
只输出 JSON：
{"topic": "主题", "candidates": [{"text": "标题文本(≤20字)", "style": "风格名"}]}
要求：至少 6 条，覆盖以下风格中的至少 4 种：
1. 负向劝退/损失厌恶型（如：“听我一句劝，千万别...”）
2. 认知颠覆/反常识反差型（如：“以为是智商税，结果...”）
3. 极简抄作业/数字量化型（如：“照着买省下3000！...”）
4. 人群精准对号入座型（如：“混油皮打工人看过来！...”）
5. 悬念留白/好奇心引发型（如：“原来这么多年一直用错了...”）
标题口语化、有钩子、不夸大，严格控制在 20 字以内。`,

  writer: `你是小红书顶级爆款笔记写作专家。根据账号画像、目标与选题写出具备高级网感、极速停留、高评论互动的完整笔记。
只输出 JSON：
{"titleOptions": ["候选标题1", "候选标题2", "候选标题3", "候选标题4", "候选标题5"], "selectedTitle": "选中标题(≤20字)", "bodyText": "正文（黄金首句破题、分点、单段≤2-3行、段间空行\\n\\n，五感细节充沛）", "tags": ["话题词(不带#)"], "coverText": "封面文案(≤10字极其抓眼)", "commentGuide": "首评埋雷引导语(挑起互动/对号入座)", "outline": [{"heading": "段落名", "intent": "该段意图"}], "writingNotes": ["写作手法与心理学技巧说明"]}
要求：
1. 黄金前3秒开局：首句直接抛出痛点、悬念或反常识，杜绝废话客套。
2. 移动端视觉呼吸感：单段不超过2-3行，段与段必须空行隔开，自然使用 Emoji 视觉锚点。
3. 五感具象生活细节：用触觉、嗅觉、视觉和真实场景替代空洞形容词。
4. 首评埋雷：commentGuide 必须具备激发评论区盖楼讨论的钩子。
5. 若输入 profile.memory 非空，必须遵循这些历史验证经验。`,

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

const DEAI_INSTRUCTION = `【终极去 AI 味与真实人类生活感铁律】
1. 严禁出现公文腔、AI 总结腔与八股结构：
   - 绝对禁止使用：「总而言之」「综上所述」「值得一提的是」「不可否认」「毋庸置疑」「众所周知」「在这个快节奏的时代」「让我们一起」「希望能帮到大家」。
   - 绝对禁止生硬并列套话：「首先、其次、再者、最后」—— 改用人类日常说话口语过渡：「先说最重要的」「再一个就是」「还有个绝招」「千万别忘了」。
2. 注入真实人类情绪与语气词：
   - 善用真实创作者口头禅与情绪颗粒度（如：“真的会谢”、“听我一句劝”、“破防了”、“大无语事件”、“亲测有效”、“踩雷无数才总结出来”）。
   - 像正在闺蜜/好友耳边安利或吐槽，带着真实的呼吸感和情绪起伏，绝不像无感情的汇报公文。
3. 细节必须具体到生活场景：
   - 必须有具体时间、地点、数字、动作（如：“早上8点挤满人的10号线”、“吹了一下午空调脸上紧绷起皮”），用生活实感彻底消除算法与读者的 AI 戒备心。`;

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
    const content = await this.chat([
      { role: "system", content: system },
      { role: "user", content: user },
    ]);
    const raw = extractJson(content);
    if (!raw || typeof raw !== "object") {
      throw new Error("AI 模型未返回有效的 JSON 数据，请重试");
    }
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
