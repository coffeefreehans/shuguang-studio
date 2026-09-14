/**
 * xhs-html 图文排版：把一篇笔记拆解为多页 3:4 图文排版方案。
 * 输出每页角色、标题、要点与视觉建议，可直接交给排版/设计执行。
 */
import type { ContentGoal } from "../types";

export interface LayoutInput {
  title: string;
  bodyText: string;
  tags: string[];
  goal: ContentGoal;
}

export type PageRole = "封面" | "目录" | "正文" | "总结" | "互动";

export interface LayoutPage {
  pageNo: number;
  role: PageRole;
  headline: string;
  /** 该页要点（每条一行的短句） */
  body: string[];
  visual: string;
  bgColor: string;
}

export interface LayoutPlan {
  ratio: "3:4";
  totalPages: number;
  pages: LayoutPage[];
  typography: {
    titleSize: string;
    bodySize: string;
    fontSuggestion: string;
  };
  tips: string[];
}

const ROLE_BG: Record<PageRole, string> = {
  封面: "#FFF1E8",
  目录: "#F3F0FA",
  正文: "#FAFAFA",
  总结: "#EDF2EF",
  互动: "#FDF4F1",
};

/** 把正文拆成逻辑要点行。 */
function toLines(bodyText: string): string[] {
  return bodyText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .flatMap((line) => {
      // 过长段落按句号切分为多条要点
      if ([...line].length <= 40) return [line];
      const parts = line
        .split(/(?<=[。！？!?；;])/)
        .map((s) => s.trim())
        .filter(Boolean);
      return parts.length > 1 ? parts : [line];
    })
    .map((l) => l.replace(/^·\s*/, "").replace(/^[•\-]\s*/, ""));
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

/** 本地确定性排版引擎：封面 → 目录(可选) → 正文分页 → 总结 → 互动。 */
export function generateLayoutPlan(input: LayoutInput): LayoutPlan {
  const title = input.title.trim() || "未命名笔记";
  const lines = toLines(input.bodyText);
  const perPage = lines.length > 18 ? 5 : 4;
  const contentChunks = chunk(lines, perPage);

  const pages: LayoutPage[] = [];

  pages.push({
    pageNo: 1,
    role: "封面",
    headline: title.length > 12 ? title.slice(0, 12) : title,
    body: [input.tags.length > 0 ? `#${input.tags[0]}` : "", ""].filter(Boolean),
    visual: "大字报式主文案 + 主视觉图，文案占画面宽度 70% 以上",
    bgColor: ROLE_BG["封面"],
  });

  let pageNo = pages.length;
  if (contentChunks.length >= 3) {
    pageNo += 1;
    pages.push({
      pageNo,
      role: "目录",
      headline: "本篇看点",
      body: contentChunks.map((c, i) => `${i + 1}. ${c[0].slice(0, 14)}${c[0].length > 14 ? "…" : ""}`),
      visual: "编号列表 + 小图标，行间距放宽",
      bgColor: ROLE_BG["目录"],
    });
  }

  for (const c of contentChunks) {
    pageNo += 1;
    const first = c[0];
    pages.push({
      pageNo,
      role: "正文",
      headline: first.length > 14 ? `${first.slice(0, 14)}…` : first,
      body: c,
      visual: "上标题下要点，配 1 张对应实拍/示意图，重点词加粗或高亮",
      bgColor: ROLE_BG["正文"],
    });
  }

  if (lines.length >= 6) {
    pageNo += 1;
    pages.push({
      pageNo,
      role: "总结",
      headline: "划重点",
      body: lines.slice(-Math.min(3, lines.length)).map((l) => l.slice(0, 24)),
      visual: "卡片式总结块，重点词用色块反白",
      bgColor: ROLE_BG["总结"],
    });
  }

  pageNo += 1;
  pages.push({
    pageNo,
    role: "互动",
    headline: "评论区聊聊",
    body: ["这篇对你有用吗？", "有问题直接留言，看到都回"],
    visual: "留白多、情绪轻松，可放个人二维码位以外的引导元素",
    bgColor: ROLE_BG["互动"],
  });

  return {
    ratio: "3:4",
    totalPages: pages.length,
    pages,
    typography: {
      titleSize: "页标题 64-80px / 封面主字 120-160px（以 1080×1440 计）",
      bodySize: "正文 36-44px，行距 1.6-1.8 倍",
      fontSuggestion: "标题用粗黑体（思源黑体 Heavy），正文用常规黑体；手账风可用「站酷快乐体」类手写体",
    },
    tips: [
      "3:4（1080×1440px）是小红书信息流最大展示比例，首图务必用满。",
      "每页只讲一件事：一页一个关键词 + 3-5 行要点，超过就拆页。",
      "页码角标放右上角统一位置，提升系列感与完读率。",
      "最后 1 页固定放关注引导 + 往期内容入口，承接新粉丝。",
    ],
  };
}

/** LLM 返回归一化。 */
export function normalizeLayoutPlan(raw: unknown, input: LayoutInput): LayoutPlan {
  const base = generateLayoutPlan(input);
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

  if (!Array.isArray(o.pages) || o.pages.length === 0) return base;

  const pages: LayoutPage[] = [];
  let idx = 0;
  for (const p of o.pages) {
    if (typeof p !== "object" || p === null) continue;
    const po = p as Record<string, unknown>;
    if (typeof po.headline !== "string" && !Array.isArray(po.body)) continue;
    idx += 1;
    const role = (typeof po.role === "string" && ["封面", "目录", "正文", "总结", "互动"].includes(po.role)
      ? po.role
      : "正文") as PageRole;
    pages.push({
      pageNo: idx,
      role,
      headline: typeof po.headline === "string" ? po.headline : "",
      body: strArr(po.body),
      visual: typeof po.visual === "string" ? po.visual : "",
      bgColor:
        typeof po.bgColor === "string" && /^#[0-9a-fA-F]{3,8}$/.test(po.bgColor)
          ? po.bgColor
          : ROLE_BG[role],
    });
  }
  if (pages.length === 0) return base;

  return {
    ratio: "3:4",
    totalPages: pages.length,
    pages,
    typography: base.typography,
    tips: strArr(o.tips).length ? strArr(o.tips) : base.tips,
  };
}
