export type Plan = "free" | "pro" | "team";

export const PLAN_LABELS: Record<Plan, string> = {
  free: "免费版",
  pro: "Pro 专业版",
  team: "Team 团队版",
};

/** 赛道自由定义，不写死。TRACKS 仅作为常用赛道建议。 */
export type ContentTrack = string;

export const TRACKS: string[] = [
  "美妆个护",
  "穿搭",
  "美食",
  "家居生活",
  "职场教育",
  "旅行探店",
  "影视娱乐",
  "游戏",
  "健身运动",
  "情感生活",
  "母婴育儿",
];

export type ContentGoal =
  | "种草"
  | "教程"
  | "避坑"
  | "测评"
  | "清单"
  | "探店"
  | "经验分享";

export const GOALS: ContentGoal[] = [
  "种草",
  "教程",
  "避坑",
  "测评",
  "清单",
  "探店",
  "经验分享",
];

export type WritingStyle =
  | "素人分享"
  | "专业测评"
  | "情绪共鸣"
  | "清单总结"
  | "避坑提醒";

export const WRITING_STYLES: WritingStyle[] = [
  "素人分享",
  "专业测评",
  "情绪共鸣",
  "清单总结",
  "避坑提醒",
];

export type ContentStatus =
  | "draft"
  | "ready"
  | "published"
  | "reviewing"
  | "archived";

export const STATUS_LABELS: Record<ContentStatus, string> = {
  draft: "草稿",
  ready: "待发布",
  published: "已发布",
  reviewing: "复盘中",
  archived: "已归档",
};

export interface AccountProfile {
  id: string;
  accountName: string;
  accountPosition: string;
  targetAudience: string;
  contentTrack: ContentTrack;
  productName: string;
  productSellingPoints: string;
  writingStyle: WritingStyle;
  conversionGoal: string;
  /** 画像记忆：复盘沉淀的已验证经验，生成时注入（越用越懂这个账号） */
  memory?: string[];
}

export interface Note {
  id: string;
  track: ContentTrack;
  goal: ContentGoal;
  topicTitle: string;
  selectedTitle: string;
  bodyText: string;
  tags: string[];
  /** 用户自定义管理标签（与话题 tags 区分，仅用于内容库整理） */
  labels?: string[];
  /** 封面缩略图（渲染后降质存档，dataURL jpeg） */
  coverThumb?: string;
  /** 图文排版页缩略图（渲染后逐页降质存档） */
  layoutThumbs?: string[];
  coverText: string;
  commentGuide: string;
  status: ContentStatus;
  /** 生成时使用的案例 id（用于复盘闭环：知道哪篇好是因为哪个案例） */
  caseId?: string;
  /** 归属账号 id */
  accountId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PublishChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

/** 发布形态：图文排版（图片为主，正文作精简描述）或 正文文字（全文粘贴） */
export type PublishMode = "images" | "text";

export const PUBLISH_MODE_LABELS: Record<PublishMode, string> = {
  images: "图文发布",
  text: "文字发布",
};

export interface PublishPackage {
  noteId: string;
  status: "pending" | "published";
  /** 发布形态（生成发布包时决定；旧数据缺省按文字发布处理） */
  mode?: PublishMode;
  scheduledAt: string | null;
  publishedAt: number | null;
  publishLink: string;
  checklist: PublishChecklistItem[];
}

/** 按发布形态生成检查清单：图文模式围绕图片上传，文字模式围绕全文粘贴。 */
export function buildPublishChecklist(mode: PublishMode): PublishChecklistItem[] {
  if (mode === "images") {
    return [
      { id: "title", label: "标题不超过 20 字", done: false },
      { id: "images-ready", label: "封面与排版页高清图已下载", done: false },
      { id: "images-uploaded", label: "图片已在小红书全部上传", done: false },
      { id: "desc", label: "笔记描述已粘贴（建议精简，不与图片重复）", done: false },
      { id: "tags", label: "已添加话题标签", done: false },
      { id: "sensitive", label: "已通过敏感词检查", done: false },
    ];
  }
  return [
    { id: "title", label: "标题不超过 20 字", done: false },
    { id: "cover", label: "封面文案已确认", done: false },
    { id: "sensitive", label: "已通过敏感词检查", done: false },
    { id: "tags", label: "已添加话题标签", done: false },
    { id: "benefit", label: "有明确用户利益点", done: false },
    { id: "body", label: "正文全文已完整粘贴", done: false },
  ];
}

/** 切换发布形态时重建清单：新形态生成条目，同名项保留已勾选状态。 */
export function mergePublishChecklist(
  mode: PublishMode,
  prev: PublishChecklistItem[],
): PublishChecklistItem[] {
  return buildPublishChecklist(mode).map((item) => ({
    ...item,
    done: prev.find((c) => c.id === item.id)?.done ?? false,
  }));
}

export interface PerformanceRecord {
  id: string;
  noteId: string;
  viewCount: number;
  likeCount: number;
  favoriteCount: number;
  commentCount: number;
  shareCount: number;
  followerGrowth: number;
  note: string;
  recordedAt: number;
}
