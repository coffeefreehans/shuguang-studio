/**
 * xhs-image AI 配图：生成笔记插图、信息图与系列视觉素材方案。
 * 输出可直接粘贴到任意 AI 绘图工具的提示词，并保证系列一致性。
 */
import type { ContentGoal } from "../types";

export interface ImagingInput {
  topic: string;
  goal: ContentGoal;
  track: string;
  /** 用户偏好风格（可选） */
  styleHint?: string;
  /** 需要配图的页数 1-10 */
  pageCount?: number;
}

export type AssetType = "封面主图" | "实拍图" | "信息图" | "步骤图" | "氛围图" | "对比图";

export interface ImageAsset {
  pageNo: number;
  type: AssetType;
  /** 可直接用于 AI 绘图的中文提示词 */
  prompt: string;
  negativePrompt: string;
  ratio: "3:4" | "1:1" | "16:9";
  /** 图上叠加文字建议 */
  textOverlay?: string;
  notes: string;
}

export interface ImageAssetPlan {
  styleName: string;
  styleGuide: string;
  palette: string[];
  assets: ImageAsset[];
  consistencyTips: string[];
}

const TRACK_STYLE: Record<string, { name: string; guide: string; palette: string[] }> = {
  美妆个护: {
    name: "清透质感风",
    guide: "柔和自然光、浅色背景、产品质感特写，整体干净通透",
    palette: ["#FFF1E8", "#F5C6B8", "#B4552D", "#FFFFFF"],
  },
  家居生活: {
    name: "温暖居家风",
    guide: "自然光 + 木色调，生活化场景，轻微胶片颗粒感",
    palette: ["#F5EFE6", "#D9C7A7", "#7A6A55", "#FFFFFF"],
  },
  母婴育儿: {
    name: "柔和奶油风",
    guide: "低饱和暖色、圆润道具、安全温馨氛围",
    palette: ["#FDF6EC", "#F7D9C4", "#E8A87C", "#FFFFFF"],
  },
  职场教育: {
    name: "简洁效率风",
    guide: "桌面俯拍、笔记本与咖啡元素、干净构图",
    palette: ["#F4F6F8", "#C9D6DF", "#2C4A5A", "#FFFFFF"],
  },
  旅行探店: {
    name: "氛围出片风",
    guide: "黄金时刻光线、场景纵深、人物剪影或手持元素",
    palette: ["#2B2B33", "#E8A87C", "#F2E9DC", "#FFFFFF"],
  },
  穿搭: {
    name: "高级简约风",
    guide: "纯色背景、全身构图、材质纹理清晰，低饱和莫兰迪色",
    palette: ["#EDEBE6", "#C9C5BD", "#4A4A52", "#FFFFFF"],
  },
  美食: {
    name: "食欲特写风",
    guide: "暖色调、浅景深特写、冒着热气的瞬间、木质桌面",
    palette: ["#FDF3E3", "#E8B04B", "#8C4A2F", "#FFFFFF"],
  },
  影视娱乐: {
    name: "暗调剧场风",
    guide: "深色背景、屏幕微光、胶片颗粒感、字幕条排版",
    palette: ["#1E1E28", "#5C5470", "#DBBADD", "#FFFFFF"],
  },
  游戏: {
    name: "电竞氛围风",
    guide: "RGB 光效、深色基调、设备特写、屏幕反光",
    palette: ["#0F1117", "#3B82F6", "#8B5CF6", "#FFFFFF"],
  },
  健身运动: {
    name: "活力能量风",
    guide: "高对比光线、动感构图、汗水细节、健身房场景",
    palette: ["#F5F7F2", "#395B45", "#D9480F", "#FFFFFF"],
  },
  情感生活: {
    name: "治愈暖光风",
    guide: "奶油色调、柔焦、手写元素与生活小物、大量留白",
    palette: ["#FBF6EF", "#E4C9C0", "#7D5A5A", "#FFFFFF"],
  },
};

function styleFor(track: string, hint?: string): { name: string; guide: string; palette: string[] } {
  const base = TRACK_STYLE[track] ?? {
    name: "统一清新风",
    guide: "低饱和背景、主体突出、系列化统一色调",
    palette: ["#FAFAFA", "#E0E0E0", "#555555", "#FFFFFF"],
  };
  if (hint?.trim()) {
    return {
      name: `${hint.trim()}（用户指定）`,
      guide: `${base.guide}；并融入「${hint.trim()}」的风格要求`,
      palette: base.palette,
    };
  }
  return base;
}

const NEGATIVE =
  "模糊, 变形手指, 多余肢体, 文字乱码, 水印, 低分辨率, 过度饱和, 复杂杂乱背景";

/** 本地确定性配图方案引擎。 */
export function generateImagePlan(input: ImagingInput): ImageAssetPlan {
  const topic = input.topic.trim() || input.track;
  const count = Math.max(1, Math.min(10, input.pageCount ?? 4));
  const style = styleFor(input.track, input.styleHint);
  const assets: ImageAsset[] = [];

  for (let i = 1; i <= count; i += 1) {
    if (i === 1) {
      assets.push({
        pageNo: 1,
        type: "封面主图",
        prompt: `小红书封面图，3:4 竖版，${style.guide}。主题：${topic}。主体居中占画面 2/3，上方留白用于压标题大字，画面简洁有焦点，高清商业摄影质感`,
        negativePrompt: NEGATIVE,
        ratio: "3:4",
        textOverlay: "主文案 ≤10 字，放上方留白处",
        notes: "首图决定点击率，生成 4 张备选挑最抓眼的一张",
      });
      continue;
    }
    const type = pickType(i, input.goal);
    assets.push({
      pageNo: i,
      type,
      prompt: assetPrompt(type, topic, input.track, style.guide),
      negativePrompt: NEGATIVE,
      ratio: type === "信息图" ? "3:4" : i % 3 === 0 ? "1:1" : "3:4",
      textOverlay: type === "信息图" ? "要点文字直接做进图里，字号 ≥36px" : undefined,
      notes:
        type === "信息图"
          ? "信息图建议用排版工具制作而非纯 AI 生成，保证文字准确"
          : "与封面保持同色调同光线方向",
    });
  }

  return {
    styleName: style.name,
    styleGuide: style.guide,
    palette: style.palette,
    assets,
    consistencyTips: [
      "全系列固定同一组色板与光线方向，主页九宫格才有整体感。",
      "人物出镜时保持同一人设形象（发型/穿搭风格），强化记忆点。",
      "AI 生成的实拍类图片注意检查细节（手指/文字/反光），避免翻车。",
      "信息图中的数据必须人工核对后排版，不要让模型直接画数字。",
    ],
  };
}

function pickType(i: number, goal: ContentGoal): AssetType {
  if (goal === "教程" && i <= 3) return "步骤图";
  if (goal === "测评" || goal === "种草") return i === 2 ? "对比图" : "实拍图";
  if (goal === "清单") return i === 2 ? "信息图" : "实拍图";
  if (goal === "探店") return "氛围图";
  return i === 2 ? "信息图" : "实拍图";
}

function assetPrompt(type: AssetType, topic: string, track: string, styleGuide: string): string {
  switch (type) {
    case "信息图":
      return `信息图插画，3:4 竖版，关于「${topic}」的结构化图解：分区清晰、图标化表达、留白充足，扁平插画风，配色低饱和，适合手机阅读`;
    case "步骤图":
      return `步骤演示插图，${track}主题「${topic}」，单步动作特写，手部操作清晰，浅景深，${styleGuide}`;
    case "对比图":
      return `左右分屏对比图，主题「${topic}」使用前后对比，同一角度同一光线，中间细分隔线，真实感摄影`;
    case "氛围图":
      return `氛围场景图，「${topic}」相关环境，纵深感构图，自然光影，情绪松弛，${styleGuide}`;
    default:
      return `实物实拍图，「${topic}」主体特写，浅色干净背景，柔光箱布光，商业摄影质感，${styleGuide}`;
  }
}

/** LLM 返回归一化。 */
export function normalizeImagePlan(raw: unknown, input: ImagingInput): ImageAssetPlan {
  const base = generateImagePlan(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

  if (!Array.isArray(o.assets) || o.assets.length === 0) return base;

  const validTypes: AssetType[] = ["封面主图", "实拍图", "信息图", "步骤图", "氛围图", "对比图"];
  const assets: ImageAsset[] = [];
  for (const a of o.assets) {
    if (typeof a !== "object" || a === null) continue;
    const ao = a as Record<string, unknown>;
    if (typeof ao.prompt !== "string" || !ao.prompt.trim()) continue;
    const type = validTypes.includes(ao.type as AssetType) ? (ao.type as AssetType) : "实拍图";
    const ratio = ao.ratio === "1:1" || ao.ratio === "16:9" ? ao.ratio : "3:4";
    assets.push({
      pageNo: Number(ao.pageNo) || assets.length + 1,
      type,
      prompt: ao.prompt.trim(),
      negativePrompt: typeof ao.negativePrompt === "string" && ao.negativePrompt.trim() ? ao.negativePrompt.trim() : NEGATIVE,
      ratio,
      textOverlay: typeof ao.textOverlay === "string" ? ao.textOverlay : undefined,
      notes: typeof ao.notes === "string" ? ao.notes : "",
    });
  }
  if (assets.length === 0) return base;

  return {
    styleName: typeof o.styleName === "string" && o.styleName.trim() ? o.styleName.trim() : base.styleName,
    styleGuide: typeof o.styleGuide === "string" && o.styleGuide.trim() ? o.styleGuide.trim() : base.styleGuide,
    palette: strArr(o.palette).length ? strArr(o.palette).filter((c) => /^#[0-9a-fA-F]{3,8}$/.test(c)) : base.palette,
    assets,
    consistencyTips: strArr(o.consistencyTips).length ? strArr(o.consistencyTips) : base.consistencyTips,
  };
}
