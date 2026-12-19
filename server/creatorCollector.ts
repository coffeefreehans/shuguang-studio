/**
 * 我的号数据监听：登录态浏览器打开小红书创作者中心，抓取账号笔记数据。
 * 数据是私有数据，按平台 userId 隔离会话目录并由账号本人扫码连接；
 * 连接一次后会话持久化，之后抓取全自动。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Page, Route } from "playwright-core";
import type { ContentGoal } from "../src/domain/types";
import type {
  InspirationSampleNote,
  InspirationTopic,
} from "../src/domain/inspiration";
import {
  getUserProfilePath,
  hasActiveUserContext,
  withCollectorPage,
  withUserCollectorPage,
} from "./xiaohongshu";

/** 一条创作者中心笔记数据。 */
export interface CreatorNoteStats {
  noteId: string;
  title: string;
  bodyText?: string;
  tags?: string[];
  views: number;
  likes: number;
  favorites: number;
  comments: number;
  shares: number;
  publishedLabel: string;
}

const NOTE_MANAGER = "https://creator.xiaohongshu.com/new/note-manager";
const INSPIRATION_PAGE = "https://creator.xiaohongshu.com/new/inspiration";
const EVENTS_PAGE = "https://creator.xiaohongshu.com/new/events";
const CREATOR_LOGIN = "https://creator.xiaohongshu.com/login";
const AUTH_MARKER_FILE = ".creator-auth-state";
const CREATOR_AUTH_COOKIE_NAMES = new Set([
  "galaxy_creator_session_id",
  "access-token-creator.xiaohongshu.com",
]);

function authMarkerPath(userId: number): string {
  return path.join(getUserProfilePath(userId), AUTH_MARKER_FILE);
}

function readAuthStateMarker(userId: number): "connected" | "disconnected" | "unknown" {
  try {
    const raw = readFileSync(authMarkerPath(userId), "utf8").trim();
    if (raw === "connected" || raw === "disconnected") return raw;
  } catch {
    // marker not present yet
  }
  return "unknown";
}

function writeAuthStateMarker(userId: number | undefined, connected: boolean): void {
  if (typeof userId !== "number" || userId <= 0) return;
  try {
    const dir = getUserProfilePath(userId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(authMarkerPath(userId), connected ? "connected" : "disconnected", "utf8");
  } catch {
    // non-fatal cache write
  }
}

/** 未打开活跃会话且磁盘确认未连接时，直接跳过冷启动 Chromium（避免无意义吃光内存）。 */
function isDefinitelyDisconnected(userId: number | undefined): boolean {
  if (typeof userId !== "number" || userId <= 0) return false;
  if (hasActiveUserContext(userId)) return false;
  const dir = getUserProfilePath(userId);
  if (!existsSync(dir)) return true;
  const marker = readAuthStateMarker(userId);
  if (marker === "disconnected") return true;
  if (marker === "unknown" && !existsSync(path.join(dir, "Default", "Cookies"))) {
    return true;
  }
  return false;
}

function runWithPage<T>(userId: number | undefined, action: (page: Page) => Promise<T>): Promise<T> {
  return typeof userId === "number" && userId > 0
    ? withUserCollectorPage(userId, action)
    : withCollectorPage(action);
}

/** 拦截视频/音频/字体等大体积静态资源，降低创作者中心页面内存占用且不拖慢 JS/API/图片请求。 */
async function withSlimResources<T>(page: Page, fn: () => Promise<T>): Promise<T> {
  const pattern = /\.(?:mp4|webm|mov|avi|m4v|mp3|wav|ogg|aac|woff2?|ttf|otf|eot)(?:[?#]|$)/i;
  const handler = (route: Route) => route.abort().catch(() => undefined);
  await page.route(pattern, handler).catch(() => undefined);
  try {
    return await fn();
  } finally {
    await page.unroute(pattern, handler).catch(() => undefined);
  }
}

function parseCount(raw: unknown): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
  }
  const t = String(raw ?? "").trim().replace(/,/g, "");
  if (!t || t === "-" || t === "--") return 0;
  if (t.endsWith("万")) return Math.round(parseFloat(t) * 10000);
  if (t.endsWith("亿")) return Math.round(parseFloat(t) * 100000000);
  const n = parseInt(t.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

/** 读取小红书风控/安全拦截错误，避免误报成普通未登录。 */
async function checkCreatorSecurityBlock(page: Page): Promise<string> {
  const url = page.url();
  if (!url.includes("/website-login/error")) return "";
  try {
    const parsed = new URL(url);
    const msg = parsed.searchParams.get("error_msg") || "";
    if (msg) return msg;
  } catch {
    // ignore URL parse issues
  }
  const body = await page.locator("body").innerText().catch(() => "");
  return body.split("\n").filter(Boolean).slice(0, 2).join("：") || "触发平台安全验证";
}

async function hasCreatorAuthCookie(page: Page): Promise<boolean> {
  const cookies = await page.context().cookies("https://creator.xiaohongshu.com").catch(() => []);
  return cookies.some((c) => CREATOR_AUTH_COOKIE_NAMES.has(c.name) && Boolean(c.value));
}

/**
 * 判断当前页面是否已登录小红书创作者服务平台（不能复用主站 explore 的选择器）。
 * 注意：绝不把游客态 Cookie（如 a1）误判为已登录。
 */
async function isCreatorLoggedIn(page: Page): Promise<boolean> {
  const url = page.url();
  if (!url.includes("creator.xiaohongshu.com")) return false;
  if (url.includes("/login") || url.includes("/website-login/error")) return false;

  // 若页面文本出现登录框特征，说明未登录或会话已失效
  const hasLoginForm = await page
    .evaluate(() => {
      const text = document.body?.innerText ?? "";
      return (
        text.includes("短信登录") ||
        text.includes("APP扫一扫登录") ||
        text.includes("扫码登录") ||
        text.includes("二维码登录") ||
        Boolean(document.querySelector('input[placeholder*="手机号"]'))
      );
    })
    .catch(() => false);
  if (hasLoginForm) return false;

  // 仅认可创作者中心专用登录态 Cookie（不认游客 a1）
  if (await hasCreatorAuthCookie(page)) return true;

  // DOM 兜底：存在创作者工作台侧栏或发布按钮
  return page
    .evaluate(() => {
      const text = document.body?.innerText ?? "";
      return text.includes("发布笔记") || text.includes("笔记管理") || text.includes("账号概览");
    })
    .catch(() => false);
}

function firstNonEmptyString(...values: unknown[]): string {
  for (const v of values) {
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function cleanTagName(raw: string): string {
  return raw
    .replace(/\[话题\]#?/g, "")
    .replace(/^#+|#+$/g, "")
    .trim();
}

/** 规范化小红书正文与话题标签：去掉内部 `[话题]#` 标记并提取结构化标签列表。 */
export function normalizeBodyAndTags(
  rawBody: string,
  rawTags?: unknown,
): { bodyText: string; tags: string[] } {
  const tagSet = new Set<string>();
  const addTag = (raw: string) => {
    const cleaned = cleanTagName(raw);
    if (cleaned && cleaned.length <= 40) tagSet.add(cleaned);
  };

  if (Array.isArray(rawTags)) {
    for (const item of rawTags) {
      if (typeof item === "string") {
        addTag(item);
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        addTag(firstNonEmptyString(obj.name, obj.topic_name, obj.tag_name, obj.title));
      }
    }
  }

  let bodyText = (rawBody ?? "").replace(/\r\n/g, "\n").trim();
  if (bodyText) {
    // 提取 `#标签[话题]#` 与普通 `#标签`
    for (const m of bodyText.matchAll(/#([^#\s\[\]]+?)\[话题\]#/g)) {
      addTag(m[1]);
    }
    for (const m of bodyText.matchAll(/(?:^|\s)#([^#\s\[\]]{1,30})/g)) {
      addTag(m[1]);
    }
    bodyText = bodyText
      .replace(/#([^#\s\[\]]+?)\[话题\]#/g, "#$1")
      .trim()
      .slice(0, 10_000);
  }

  return {
    bodyText,
    tags: [...tagSet].slice(0, 12),
  };
}

interface ParsedCreatorPayload {
  notes: CreatorNoteStats[];
  xsecTokens: Map<string, string>;
}

function parseApiNotesPayloadDetailed(json: unknown): ParsedCreatorPayload {
  const xsecTokens = new Map<string, string>();
  if (!json || typeof json !== "object") return { notes: [], xsecTokens };
  const root = json as Record<string, unknown>;
  const data = root.data && typeof root.data === "object" ? (root.data as Record<string, unknown>) : undefined;
  const candidateLists = [
    data?.notes,
    root.notes,
    data?.list,
    data?.note_infos,
    data?.note_list,
    data?.items,
  ];
  const list = candidateLists.find((l): l is unknown[] => Array.isArray(l)) ?? [];

  const out: CreatorNoteStats[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const n = item as Record<string, unknown>;
    const nested =
      n.note && typeof n.note === "object"
        ? (n.note as Record<string, unknown>)
        : n.note_info && typeof n.note_info === "object"
          ? (n.note_info as Record<string, unknown>)
          : undefined;

    const noteId = firstNonEmptyString(
      n.id,
      n.note_id,
      n.noteId,
      nested?.id,
      nested?.note_id,
      nested?.noteId,
    );
    const rawBody = firstNonEmptyString(
      n.desc,
      n.note_desc,
      n.content,
      n.text,
      n.body,
      n.note_content,
      nested?.desc,
      nested?.note_desc,
      nested?.content,
      nested?.text,
    );
    const title = firstNonEmptyString(
      n.display_title,
      n.title,
      n.note_title,
      nested?.display_title,
      nested?.title,
      rawBody.split("\n")[0],
    );
    if (!noteId || !title) continue;

    const xsecToken = firstNonEmptyString(
      n.xsec_token,
      n.xsecToken,
      nested?.xsec_token,
      nested?.xsecToken,
    );
    if (xsecToken) xsecTokens.set(noteId, xsecToken);

    const { bodyText, tags } = normalizeBodyAndTags(
      rawBody,
      n.tag_list ?? n.tagList ?? n.topics ?? n.tags ?? n.hash_tag ?? n.hash_tags ?? nested?.tag_list ?? nested?.tagList ?? nested?.topics,
    );

    out.push({
      noteId,
      title: title.slice(0, 60),
      ...(bodyText ? { bodyText } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      views: parseCount(n.view_count ?? n.read_count ?? n.exposure_count ?? n.imp_count ?? n.views ?? 0),
      likes: parseCount(n.likes ?? n.like_count ?? n.liked_count ?? 0),
      favorites: parseCount(n.collected_count ?? n.favorite_count ?? n.fav_count ?? 0),
      comments: parseCount(n.comments_count ?? n.comment_count ?? 0),
      shares: parseCount(n.share_count ?? n.shared_count ?? 0),
      publishedLabel: String(n.time ?? n.publish_time ?? n.post_time ?? n.create_time ?? "").slice(0, 20),
    });
    if (out.length >= 50) break;
  }
  return { notes: out, xsecTokens };
}

/** 解析来自创作者平台 XHR API 的笔记列表。 */
export function parseApiNotesPayload(json: unknown): CreatorNoteStats[] {
  return parseApiNotesPayloadDetailed(json).notes;
}

function mergeNoteStats(existing: CreatorNoteStats, incoming: CreatorNoteStats): CreatorNoteStats {
  const bodyText = (incoming.bodyText && incoming.bodyText.length > (existing.bodyText?.length ?? 0))
    ? incoming.bodyText
    : (existing.bodyText || incoming.bodyText);
  const tags = (incoming.tags?.length ?? 0) > (existing.tags?.length ?? 0)
    ? incoming.tags
    : (existing.tags?.length ? existing.tags : incoming.tags);
  return {
    ...existing,
    ...incoming,
    title: existing.title || incoming.title,
    ...(bodyText ? { bodyText } : {}),
    ...(tags && tags.length > 0 ? { tags } : {}),
    views: Math.max(existing.views, incoming.views),
    likes: Math.max(existing.likes, incoming.likes),
    favorites: Math.max(existing.favorites, incoming.favorites),
    comments: Math.max(existing.comments, incoming.comments),
    shares: Math.max(existing.shares, incoming.shares),
    publishedLabel: existing.publishedLabel || incoming.publishedLabel,
  };
}

/** 从笔记管理页 DOM 提取数据（多套选择器兜底）。 */
async function extractNoteStatsFromDom(page: Page): Promise<CreatorNoteStats[]> {
  const raw = await page.evaluate(() => {
    const readNum = (rawStr: string): number => {
      const t = rawStr.trim().replace(/,/g, "");
      if (!t || t === "-" || t === "--") return 0;
      if (t.endsWith("万")) return Math.round(parseFloat(t) * 10000);
      if (t.endsWith("亿")) return Math.round(parseFloat(t) * 100000000);
      const n = parseInt(t.replace(/[^0-9]/g, ""), 10);
      return Number.isFinite(n) ? n : 0;
    };

    const out: Array<{
      noteId: string; title: string; rawBody: string; views: number; likes: number;
      favorites: number; comments: number; shares: number; publishedLabel: string;
    }> = [];

    // 结构 A：表格行
    const rows = [...document.querySelectorAll("tr")].filter((tr) =>
      tr.querySelector("a[href*='/search_result/'], a[href*='/explore/'], a[href*='/discovery/item/'], [class*=title]"),
    );
    for (const tr of rows) {
      const a = tr.querySelector("a[href]") as HTMLAnchorElement | null;
      const href = a?.getAttribute("href") ?? "";
      const m = href.match(/([0-9a-f]{24})/);
      const title = (a?.textContent ?? tr.querySelector(".title, .note-title, [class*=title]")?.textContent ?? "").trim();
      if (!title) continue;
      const noteId = m?.[1] ?? `dom-${out.length}-${title.slice(0, 8)}`;
      const rawBody = (tr.querySelector("[class*=desc], .desc, .note-desc")?.textContent ?? "").trim();
      const cells = [...tr.querySelectorAll("td")].map((td) => td.textContent?.trim() ?? "");
      out.push({
        noteId,
        title: title.slice(0, 60),
        rawBody: rawBody === title ? "" : rawBody,
        views: readNum(cells[1] ?? ""),
        likes: readNum(cells[2] ?? ""),
        favorites: readNum(cells[3] ?? ""),
        comments: readNum(cells[4] ?? ""),
        shares: readNum(cells[5] ?? ""),
        publishedLabel: (cells[0] ?? "").slice(0, 20),
      });
      if (out.length >= 50) break;
    }

    // 结构 B：新版创作者笔记卡片列表（无 <table> 标签时提取文本与指标）
    if (out.length === 0) {
      const cards = [...document.querySelectorAll("[class*=note-item], [class*=NoteItem], [class*=note-card], .note, li")].filter((el) => {
        const text = el.textContent ?? "";
        return (
          el.querySelector("a[href*='/explore/'], a[href*='/discovery/item/'], [class*=title], .title") &&
          (/观看|浏览|点赞|收藏|评论/.test(text) || el.querySelectorAll("span, div").length >= 3)
        );
      });
      for (const card of cards) {
        const a = card.querySelector("a[href]") as HTMLAnchorElement | null;
        const href = a?.getAttribute("href") ?? "";
        const m = href.match(/([0-9a-f]{24})/);
        const titleEl = card.querySelector("[class*=title], .title, a[href]");
        const title = (titleEl?.textContent ?? "").trim();
        if (!title || title.length < 2) continue;
        const noteId = m?.[1] ?? `card-${out.length}-${title.slice(0, 8)}`;
        const rawBody = (card.querySelector("[class*=desc], .desc, .note-desc")?.textContent ?? "").trim();
        const text = card.textContent ?? "";

        const pickMetric = (labelRe: RegExp): number | null => {
          const match = text.match(new RegExp(`${labelRe.source}\\s*[:：]?\\s*([0-9,.]+万?)`));
          return match ? readNum(match[1]) : null;
        };

        const nums = [...text.matchAll(/([0-9,.]+万?|[0-9]+)/g)].map((x) => readNum(x[1]));
        out.push({
          noteId,
          title: title.slice(0, 60),
          rawBody: rawBody === title ? "" : rawBody,
          views: pickMetric(/观看|浏览|阅读/) ?? nums[0] ?? 0,
          likes: pickMetric(/点赞|赞/) ?? nums[1] ?? 0,
          favorites: pickMetric(/收藏/) ?? nums[2] ?? 0,
          comments: pickMetric(/评论/) ?? nums[3] ?? 0,
          shares: pickMetric(/分享|转发/) ?? nums[4] ?? 0,
          publishedLabel: "",
        });
        if (out.length >= 50) break;
      }
    }
    return out;
  });

  return raw.map(({ rawBody, ...rest }) => {
    const { bodyText, tags } = normalizeBodyAndTags(rawBody);
    return {
      ...rest,
      ...(bodyText ? { bodyText } : {}),
      ...(tags.length > 0 ? { tags } : {}),
    };
  });
}

const HEX_NOTE_ID_RE = /^[0-9a-f]{24}$/i;
const MAX_DETAIL_ENRICH = 15;
const MAX_CREATOR_EDIT_FALLBACK = 8;
const DETAIL_ENRICH_BUDGET_MS = 25_000;

/** 从当前 `note-manager` DOM 中补充提取笔记详情链接与可见摘要。 */
async function collectManagerDomHints(
  page: Page,
): Promise<Map<string, { href: string; rawBody: string }>> {
  const entries = await page
    .evaluate(() => {
      const result: Array<[string, { href: string; rawBody: string }]> = [];
      const containers = document.querySelectorAll(
        "tr, [class*=note-item], [class*=NoteItem], [class*=note-card], li",
      );
      for (const el of containers) {
        const link = el.querySelector(
          "a[href*='/explore/'], a[href*='/discovery/item/']",
        ) as HTMLAnchorElement | null;
        const href = link?.getAttribute("href") ?? "";
        const m = href.match(/([0-9a-f]{24})/i);
        if (!m?.[1]) continue;
        const descEl = el.querySelector("[class*=desc], .desc, .note-desc");
        const rawBody = (descEl?.textContent ?? "").trim();
        result.push([m[1], { href, rawBody }]);
      }
      return result;
    })
    .catch(() => [] as Array<[string, { href: string; rawBody: string }]>);
  return new Map(entries);
}

/**
 * 兜底：当 explore 详情页不可达时，回到创作者笔记管理页通过「编辑」只读提取编辑框/详情接口里的正文。
 * 绝不触发任何保存或发布操作。
 */
async function enrichFromCreatorEditView(
  page: Page,
  missingNotes: CreatorNoteStats[],
  deadline: number,
): Promise<void> {
  const targets = missingNotes.filter((n) => !n.bodyText?.trim()).slice(0, MAX_CREATOR_EDIT_FALLBACK);
  if (targets.length === 0 || Date.now() >= deadline) return;

  for (const note of targets) {
    if (Date.now() >= deadline) break;
    let apiDesc = "";
    let apiTags: unknown[] = [];

    const onDetailRes = async (res: import("playwright-core").Response) => {
      try {
        const u = res.url();
        if (!u.includes("xiaohongshu.com") || !u.includes("/api/")) return;
        const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
        if (!json) return;
        const d = (json.data && typeof json.data === "object" ? json.data : json) as Record<string, unknown>;
        const candidate = (d.note && typeof d.note === "object" ? d.note : d) as Record<string, unknown>;
        const desc = firstNonEmptyString(candidate.desc, candidate.note_desc, candidate.content, candidate.text);
        if (desc && !apiDesc) {
          apiDesc = desc;
          const t = candidate.tag_list ?? candidate.tagList ?? candidate.topics ?? candidate.tags;
          if (Array.isArray(t)) apiTags = t;
        }
      } catch {
        // ignore non-json responses
      }
    };

    try {
      if (!page.url().includes("/new/note-manager")) {
        await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 15_000 });
        await waitForCreatorPageSettled(page, 5_000);
        await page.waitForTimeout(1_000);
      }

      const card = page
        .locator("tr, [class*=note-item], [class*=NoteItem], [class*=note-card], li")
        .filter({ hasText: note.title.slice(0, Math.min(12, note.title.length)) })
        .first();
      if (!(await card.count())) continue;

      const editBtn = card.locator('button:has-text("编辑"), a:has-text("编辑"), span:has-text("编辑")').first();
      if (!(await editBtn.isVisible().catch(() => false))) continue;

      page.on("response", onDetailRes);
      const popupPromise = page.context().waitForEvent("page", { timeout: 3_000 }).catch(() => null);
      await editBtn.click({ timeout: 3_000 }).catch(() => undefined);
      const popup = await popupPromise;
      const targetPage = popup ?? page;

      if (popup) {
        popup.on("response", onDetailRes);
        await popup.waitForLoadState("domcontentloaded", { timeout: 8_000 }).catch(() => undefined);
      }
      await targetPage
        .locator(".ql-editor[contenteditable='true'], [contenteditable='true'][class*=editor], #post-textarea")
        .first()
        .waitFor({ state: "visible", timeout: 4_000 })
        .catch(() => undefined);

      const editorText = await targetPage
        .evaluate(() => {
          const el =
            document.querySelector(".ql-editor[contenteditable='true']") ??
            document.querySelector("[contenteditable='true'][class*=editor]") ??
            document.querySelector("#post-textarea");
          if (!el) return "";
          return ((el as HTMLElement).innerText ?? el.textContent ?? "").trim();
        })
        .catch(() => "");

      const { bodyText, tags } = normalizeBodyAndTags(apiDesc || editorText, apiTags);
      if (bodyText) {
        note.bodyText = bodyText;
        if (tags.length > 0 && !note.tags?.length) {
          note.tags = tags;
        }
      }

      if (popup) {
        await popup.close().catch(() => undefined);
      } else if (!page.url().includes("/new/note-manager")) {
        await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 12_000 }).catch(() => undefined);
        await waitForCreatorPageSettled(page, 4_000);
      }
    } catch {
      // 只读兜底失败不影响整体同步
    } finally {
      page.off("response", onDetailRes);
    }
  }
}

/** 补全创作者列表接口未返回正文的笔记（先尝试 explore 详情页，受限时再尝试在笔记管理页只读查看编辑框）。 */
async function enrichMissingNoteBodies(
  page: Page,
  notes: CreatorNoteStats[],
  xsecTokens: Map<string, string>,
  domHints: Map<string, { href: string; rawBody: string }>,
): Promise<void> {
  // 先用列表 DOM 摘要补一次
  for (const note of notes) {
    if (note.bodyText?.trim()) continue;
    const hint = domHints.get(note.noteId);
    if (hint?.rawBody && hint.rawBody !== note.title) {
      const { bodyText, tags } = normalizeBodyAndTags(hint.rawBody);
      if (bodyText) {
        note.bodyText = bodyText;
        if (tags.length > 0 && !note.tags?.length) note.tags = tags;
      }
    }
  }

  const missing = notes
    .filter((n) => !n.bodyText?.trim() && HEX_NOTE_ID_RE.test(n.noteId))
    .slice(0, MAX_DETAIL_ENRICH);
  if (missing.length === 0) return;

  const deadline = Date.now() + DETAIL_ENRICH_BUDGET_MS;
  let exploreBlocked = false;

  for (const note of missing) {
    if (Date.now() >= deadline || exploreBlocked) break;
    const hintHref = domHints.get(note.noteId)?.href ?? "";
    const token = xsecTokens.get(note.noteId) ?? "";
    let detailUrl = "";
    if (hintHref) {
      detailUrl = hintHref.startsWith("http")
        ? hintHref
        : `https://www.xiaohongshu.com${hintHref.startsWith("/") ? "" : "/"}${hintHref}`;
    } else {
      detailUrl = `https://www.xiaohongshu.com/explore/${note.noteId}${
        token ? `?xsec_token=${encodeURIComponent(token)}&xsec_source=pc_user` : ""
      }`;
    }

    try {
      await page.goto(detailUrl, { waitUntil: "domcontentloaded", timeout: 10_000 });
      await page
        .waitForFunction(
          () => {
            const href = window.location.href;
            if (href.includes("/login") || href.includes("/website-login/error") || href.includes("/404")) {
              return true;
            }
            const s = (globalThis as { __INITIAL_STATE__?: { note?: { noteDetailMap?: unknown } } }).__INITIAL_STATE__;
            if (s?.note?.noteDetailMap) return true;
            return Boolean(document.querySelector("#detail-desc, .note-content .desc"));
          },
          undefined,
          { timeout: 3_500, polling: 120 },
        )
        .catch(() => undefined);

      const url = page.url();
      if (url.includes("/login") || url.includes("/website-login/error") || url.includes("/404")) {
        exploreBlocked = true;
        continue;
      }

      const extracted = await page
        .evaluate((id) => {
          const state = (globalThis as {
            __INITIAL_STATE__?: {
              note?: {
                noteDetailMap?: Record<string, unknown> & { value?: Record<string, unknown>; _value?: Record<string, unknown> };
              };
            };
          }).__INITIAL_STATE__;
          const detailMap = state?.note?.noteDetailMap;
          const rawMap =
            (detailMap && ("value" in detailMap ? detailMap.value : "_value" in detailMap ? detailMap._value : detailMap)) ??
            {};
          const entry = (rawMap as Record<string, { note?: Record<string, unknown> }>)[id]
            ?? Object.values(rawMap as Record<string, { note?: Record<string, unknown> }>)[0];
          const noteObj = entry?.note ?? (entry as unknown as Record<string, unknown> | undefined);

          const stateDesc = typeof noteObj?.desc === "string" ? noteObj.desc : "";
          const stateTags = Array.isArray(noteObj?.tagList) ? noteObj.tagList : [];

          const domDesc = (
            document.querySelector("#detail-desc .note-text")?.textContent ??
            document.querySelector("#detail-desc")?.textContent ??
            document.querySelector(".note-content .desc")?.textContent ??
            ""
          ).trim();
          const domTags = [...document.querySelectorAll("#detail-desc a.tag, #hash-tag, a[href*='/search_result?keyword=']")]
            .map((a) => a.textContent?.trim() ?? "")
            .filter(Boolean);

          return {
            rawBody: stateDesc || domDesc,
            rawTags: stateTags.length > 0 ? stateTags : domTags,
          };
        }, note.noteId)
        .catch(() => ({ rawBody: "", rawTags: [] as unknown[] }));

      const { bodyText, tags } = normalizeBodyAndTags(extracted.rawBody, extracted.rawTags);
      if (bodyText) {
        note.bodyText = bodyText;
        if (tags.length > 0 && !note.tags?.length) {
          note.tags = tags;
        }
      }
    } catch {
      // 单篇详情失败不影响其它笔记与统计指标回传
    }
  }

  await enrichFromCreatorEditView(page, missing, deadline);
}

/** 抓取我的号笔记数据；未连接（未登录创作者中心）时抛带提示的错误。 */
export async function collectMyNoteStats(userId?: number): Promise<CreatorNoteStats[]> {
  if (isDefinitelyDisconnected(userId)) {
    throw new Error("NEED_CONNECT");
  }
  return runWithPage(userId, async (page) => {
    const apiNotes: CreatorNoteStats[] = [];
    const xsecTokens = new Map<string, string>();
    const onResponse = async (res: import("playwright-core").Response) => {
      try {
        const url = res.url();
        if (
          (url.includes("creator.xiaohongshu.com") || url.includes("edith.xiaohongshu.com")) &&
          (url.includes("/note/user/posted") ||
            url.includes("/note/manager") ||
            url.includes("/api/galaxy/creator/note") ||
            url.includes("/api/galaxy/creator/datacenter/note") ||
            url.includes("/api/galaxy/"))
        ) {
          const json = await res.json().catch(() => null);
          const parsed = parseApiNotesPayloadDetailed(json);
          for (const [id, tok] of parsed.xsecTokens) {
            if (!xsecTokens.has(id)) xsecTokens.set(id, tok);
          }
          if (parsed.notes.length > 0) {
            apiNotes.push(...parsed.notes);
          }
        }
      } catch {
        // ignore response parsing errors
      }
    };

    page.on("response", onResponse);
    try {
      return await withSlimResources(page, async () => {
        await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 30_000 });
        await waitForCreatorPageSettled(page, 6_000);

        const block = await checkCreatorSecurityBlock(page);
        if (block) {
          throw new Error(`小红书安全限制：${block}`);
        }

        if (!(await isCreatorLoggedIn(page))) {
          writeAuthStateMarker(userId, false);
          throw new Error("NEED_CONNECT");
        }
        writeAuthStateMarker(userId, true);

        // 等待笔记列表 XHR 接口返回（若已返回则不死等）
        if (apiNotes.length === 0) {
          await page.waitForTimeout(2_000);
        }

        // 滚动触发懒加载与接口分页
        await page.evaluate(() => window.scrollBy(0, 1200));
        await page.waitForTimeout(1_500);

        const domHints = await collectManagerDomHints(page);

        let resultNotes: CreatorNoteStats[];
        if (apiNotes.length > 0) {
          const dedup = new Map<string, CreatorNoteStats>();
          for (const item of apiNotes) {
            const existing = dedup.get(item.noteId);
            dedup.set(item.noteId, existing ? mergeNoteStats(existing, item) : item);
          }
          resultNotes = [...dedup.values()].slice(0, 50);
        } else {
          resultNotes = await extractNoteStatsFromDom(page);
        }

        await enrichMissingNoteBodies(page, resultNotes, xsecTokens, domHints);
        return resultNotes;
      });
    } finally {
      page.off("response", onResponse);
    }
  });
}

function formatZhCount(n: number): string {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}亿`;
  if (n >= 10_000) return `${(n / 10_000).toFixed(1)}万`;
  return n.toLocaleString("zh-CN");
}

function inferGoalFromText(text: string): ContentGoal {
  if (/清单|盘点|合集|必买|好物/.test(text)) return "清单";
  if (/测评|对比|实测|红黑榜|值不值/.test(text)) return "测评";
  if (/避坑|劝退|踩雷|千万别|后悔/.test(text)) return "避坑";
  if (/教程|攻略|指南|手把手|怎么|步骤|参数/.test(text)) return "教程";
  if (/种草|分享|安利|爱用|穿搭|OOTD/i.test(text)) return "种草";
  return "经验分享";
}

function formatMdDate(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return "";
  const ms = ts < 1e12 ? ts * 1000 : ts;
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${m}/${day}`;
}

function computeTopicHeatIndex(joinNum: number, viewNum: number): number {
  const score =
    72 +
    Math.log10(Math.max(10, viewNum)) * 2.1 +
    Math.log10(Math.max(10, joinNum)) * 1.6;
  return Math.min(99, Math.max(76, Math.round(score)));
}

/** 解析创作者中心「笔记灵感 / 经典话题」接口 (`/api/galaxy/creator/select/topic/detail`)。 */
export function parseInspirationTopicsPayload(payload: unknown): InspirationTopic[] {
  if (!payload) return [];
  const root = payload as Record<string, unknown>;
  const dataNode = root.data ?? root;
  const tabsRaw = Array.isArray(dataNode)
    ? dataNode
    : Array.isArray((dataNode as Record<string, unknown>)?.tabData)
      ? ((dataNode as Record<string, unknown>).tabData as unknown[])
      : Array.isArray((dataNode as Record<string, unknown>)?.list)
        ? ((dataNode as Record<string, unknown>).list as unknown[])
        : [];

  const results: InspirationTopic[] = [];
  const seenIds = new Set<string>();

  for (const rawTab of tabsRaw) {
    if (!rawTab || typeof rawTab !== "object") continue;
    const tab = rawTab as Record<string, unknown>;
    const category = firstNonEmptyString(tab.labelName, tab.name, tab.tabName) || "官方推荐";
    const topicsRaw = Array.isArray(tab.selectTopics)
      ? tab.selectTopics
      : Array.isArray(tab.topics)
        ? tab.topics
        : [];

    for (const rawTopic of topicsRaw) {
      if (!rawTopic || typeof rawTopic !== "object") continue;
      const topic = rawTopic as Record<string, unknown>;
      const rawTitle = firstNonEmptyString(topic.title, topic.name).replace(/^#/, "").trim();
      if (!rawTitle) continue;

      const link = firstNonEmptyString(topic.link, topic.url);
      const idMatch = link.match(/([0-9a-zA-Z]{24})/);
      const topicId = firstNonEmptyString(topic.id, topic.topicId, idMatch?.[1]);
      const itemId = `topic-${topicId || `${category}-${rawTitle}`}`;
      if (seenIds.has(itemId)) continue;
      seenIds.add(itemId);

      const joinNum = parseCount(topic.joinNum);
      const viewNum = parseCount(topic.viewNum);
      const rawNotes = Array.isArray(topic.notes) ? topic.notes : [];
      const sampleNotes: InspirationSampleNote[] = [];
      const titleSet = new Set<string>();

      for (const rawNote of rawNotes) {
        if (!rawNote || typeof rawNote !== "object") continue;
        const n = rawNote as Record<string, unknown>;
        const noteId = firstNonEmptyString(n.noteId, n.id);
        const title = firstNonEmptyString(n.title, n.displayTitle);
        if (!title) continue;
        titleSet.add(title);
        const imagesList = Array.isArray(n.images_list) ? (n.images_list as Array<Record<string, unknown>>) : [];
        const coverUrl = firstNonEmptyString(imagesList[0]?.url, n.coverUrl);
        sampleNotes.push({
          noteId,
          title,
          likes: parseCount(n.likes ?? n.likedCount),
          noteType: firstNonEmptyString(n.type) || "normal",
          coverUrl: coverUrl || undefined,
          sourceUrl: noteId ? `https://www.xiaohongshu.com/explore/${noteId}` : "",
        });
      }

      const titleCandidates = [...titleSet].slice(0, 4);
      if (titleCandidates.length === 0) {
        titleCandidates.push(`#${rawTitle}：高热度选题实操分享`);
      }

      const officialTag = `#${rawTitle}`;
      const buffParts: string[] = [];
      if (joinNum > 0) buffParts.push(`${formatZhCount(joinNum)}人参与`);
      if (viewNum > 0) buffParts.push(`${formatZhCount(viewNum)}次浏览`);
      const buff =
        buffParts.length > 0
          ? `📊 ${buffParts.join(" · ")}（创作者中心经典话题）`
          : "🔥 小红书创作者中心「笔记灵感」官方精选话题";

      const topNote = sampleNotes[0];
      const angle = topNote
        ? `参考高赞切入：「${topNote.title}」，结合自身真实体验或可复制步骤展开。`
        : `围绕「${rawTitle}」切入具体使用场景与真实对比，避免空泛说教。`;
      const whyHot =
        viewNum > 0
          ? `创作者中心官方「${category}」赛道持续热推话题，累计 ${formatZhCount(viewNum)} 次浏览、${formatZhCount(joinNum)} 人参与，带话题发布更易承接搜索与发现页流量。`
          : `创作者中心「${category}」赛道官方收录话题，粉丝长期关注度高。`;

      results.push({
        id: itemId,
        category,
        officialTag,
        buff,
        heatIndex: computeTopicHeatIndex(joinNum, viewNum),
        titleCandidates,
        angle,
        whyHot,
        recommendedTags: [officialTag, `#${category}`],
        goal: inferGoalFromText(`${rawTitle} ${titleCandidates.join(" ")}`),
        sourceKind: "topic",
        joinNum: joinNum || undefined,
        viewNum: viewNum || undefined,
        sourceUrl: topicId ? `https://www.xiaohongshu.com/topic?topic=${topicId}` : undefined,
        sampleNotes,
      });
    }
  }

  return results;
}

/** 解析创作者中心「活动中心」接口 (`/api/galaxy/v2/creator/activity_center/list`)。 */
export function parseActivityCenterPayload(payload: unknown): InspirationTopic[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const dataNode = (root.data && typeof root.data === "object" ? root.data : root) as Record<
    string,
    unknown
  >;
  const listRaw = Array.isArray(dataNode.activityList)
    ? dataNode.activityList
    : Array.isArray(dataNode.list)
      ? dataNode.list
      : [];

  const results: InspirationTopic[] = [];
  const seenIds = new Set<string>();

  for (const rawAct of listRaw) {
    if (!rawAct || typeof rawAct !== "object") continue;
    const act = rawAct as Record<string, unknown>;
    const activityName = firstNonEmptyString(act.activityName, act.title);
    if (!activityName) continue;

    const actId = firstNonEmptyString(act.pageId, act.activityId, activityName);
    const itemId = `event-${actId}`;
    if (seenIds.has(itemId)) continue;
    seenIds.add(itemId);

    const topicInfos = Array.isArray(act.topicInfos)
      ? (act.topicInfos as Array<Record<string, unknown>>)
      : [];
    const topicNames = topicInfos
      .map((t) => firstNonEmptyString(t.name, t.title).replace(/^#/, "").trim())
      .filter(Boolean);
    const primaryTag = topicNames[0] || activityName;
    const officialTag = `#${primaryTag.replace(/^#/, "")}`;

    const reward = firstNonEmptyString(act.activityReward, act.rewardDesc);
    const startTime = Number(act.startTime || 0) || undefined;
    const endTime = Number(act.endTime || 0) || undefined;
    const dateRange =
      startTime && endTime ? `${formatMdDate(startTime)} - ${formatMdDate(endTime)}` : "";
    const buff = [
      reward ? `🎁 ${reward}` : "🎁 小红书官方活动激励计划",
      dateRange ? `(${dateRange})` : "",
    ]
      .filter(Boolean)
      .join(" ");

    const titleCandidates = [activityName];
    if (topicNames[0] && topicNames[0] !== activityName) {
      titleCandidates.push(`${activityName}｜带上 #${topicNames[0]} 参与官方活动`);
    }

    const recommendedTags = Array.from(
      new Set([
        officialTag,
        ...topicNames.map((t) => `#${t}`),
        "#官方活动",
      ]),
    ).slice(0, 5);

    results.push({
      id: itemId,
      category: "官方活动",
      officialTag,
      buff,
      heatIndex: /流量|曝光|现金|奖/.test(reward) ? 96 : 92,
      titleCandidates,
      angle: `围绕官方征稿活动「${activityName}」创作内容，发布时务必带入指定活动话题 ${officialTag}。`,
      whyHot: reward
        ? `创作者中心「活动中心」在榜官方活动：${reward}${dateRange ? `，活动周期 ${dateRange}` : ""}。`
        : `创作者中心「活动中心」当前开放参与的官方主题活动${dateRange ? `（${dateRange}）` : ""}。`,
      recommendedTags,
      goal: inferGoalFromText(`${activityName} ${reward} ${topicNames.join(" ")}`),
      sourceKind: "activity",
      sourceUrl: firstNonEmptyString(act.pcPostLink, act.activityLink) || undefined,
      startTime,
      endTime,
    });
  }

  return results;
}

/** 抓取小红书创作者中心「笔记灵感」与「活动中心」官方热门话题与主题。 */
export async function collectCreatorInspirations(userId?: number): Promise<InspirationTopic[]> {
  if (isDefinitelyDisconnected(userId)) {
    throw new Error("NEED_CONNECT");
  }

  return runWithPage(userId, async (page) => {
    let topicItems: InspirationTopic[] = [];
    let activityItems: InspirationTopic[] = [];

    const onResponse = async (res: import("playwright-core").Response) => {
      try {
        const url = res.url();
        if (url.includes("/api/galaxy/creator/select/topic/detail")) {
          const json = await res.json().catch(() => null);
          const parsed = parseInspirationTopicsPayload(json);
          if (parsed.length > 0) topicItems = parsed;
        } else if (url.includes("/api/galaxy/v2/creator/activity_center/list")) {
          const json = await res.json().catch(() => null);
          const parsed = parseActivityCenterPayload(json);
          if (parsed.length > 0) activityItems = parsed;
        }
      } catch {
        // ignore response parsing errors
      }
    };

    page.on("response", onResponse);
    try {
      return await withSlimResources(page, async () => {
        await page.goto(INSPIRATION_PAGE, { waitUntil: "domcontentloaded", timeout: 30_000 });
        await waitForCreatorPageSettled(page, 6_000);

        const block = await checkCreatorSecurityBlock(page);
        if (block) {
          throw new Error(`小红书安全限制：${block}`);
        }

        if (!(await isCreatorLoggedIn(page))) {
          writeAuthStateMarker(userId, false);
          throw new Error("NEED_CONNECT");
        }
        writeAuthStateMarker(userId, true);

        if (topicItems.length === 0) {
          await page.waitForTimeout(2_000);
        }

        // 若拦截未捕获到经典话题，直接在同源登录态上下文主动请求官方接口
        if (topicItems.length === 0) {
          const directTopicJson = await page
            .evaluate(async () => {
              const r = await fetch("/api/galaxy/creator/select/topic/detail", {
                credentials: "include",
              });
              return r.ok ? r.json() : null;
            })
            .catch(() => null);
          topicItems = parseInspirationTopicsPayload(directTopicJson);
        }

        // 同源请求官方活动中心列表
        const directActivityJson = await page
          .evaluate(async () => {
            const r = await fetch(
              "/api/galaxy/v2/creator/activity_center/list?sort=2&type=1&source=3&topicActivity=0",
              { credentials: "include" },
            );
            return r.ok ? r.json() : null;
          })
          .catch(() => null);
        activityItems = parseActivityCenterPayload(directActivityJson);

        // 若同源直调未出数，切到 /new/events 让页面自身触发带签名请求
        if (activityItems.length === 0) {
          await page
            .goto(EVENTS_PAGE, { waitUntil: "domcontentloaded", timeout: 25_000 })
            .catch(() => undefined);
          await waitForCreatorPageSettled(page, 5_000);
          if (activityItems.length === 0) {
            await page.waitForTimeout(2_000);
          }
        }

        const merged: InspirationTopic[] = [];
        const seen = new Set<string>();
        for (const item of [...activityItems, ...topicItems]) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          merged.push(item);
        }

        if (merged.length === 0) {
          throw new Error("暂未从创作者中心获取到官方话题与活动数据，请稍后重试");
        }
        return merged;
      });
    } finally {
      page.off("response", onResponse);
    }
  });
}

/** 等待创作者中心页面从 SPA 白屏收敛到登录态/登录表单/风控页，避免固定死等。 */
async function waitForCreatorPageSettled(page: Page, timeoutMs = 10_000): Promise<void> {
  await page
    .waitForFunction(
      () => {
        const href = window.location.href;
        if (href.includes("/website-login/error")) return true;
        const text = document.body?.innerText ?? "";
        if (!href.includes("/login") && /发布笔记|笔记管理|账号概览|笔记灵感|经典话题|活动中心|全部活动/.test(text)) return true;
        if (document.querySelector('input[placeholder*="手机号"]')) return true;
        if (/短信登录|扫码登录|二维码登录|扫一扫/.test(text)) return true;
        const imgs = [...document.querySelectorAll("img")];
        return imgs.some((img) => {
          const r = img.getBoundingClientRect();
          return (
            r.width >= 110 &&
            r.width <= 320 &&
            r.height >= 110 &&
            r.height <= 320 &&
            Math.abs(r.width - r.height) <= 20 &&
            img.complete &&
            img.naturalWidth > 0 &&
            (img.src.startsWith("data:image/") || img.src.includes("qrcode"))
          );
        });
      },
      undefined,
      { timeout: timeoutMs, polling: 120 },
    )
    .catch(() => undefined);
}

/** 仅提取页面中真实可见的二维码元素（110~320px 方图，排除 SVG 图标与全页截图）。 */
async function extractVisibleQrFromPage(page: Page): Promise<string> {
  const probe = await page
    .evaluate(() => {
      document.querySelectorAll("[data-xhs-qr-target]").forEach((el) => el.removeAttribute("data-xhs-qr-target"));
      const isVisible = (el: Element): boolean => {
        if (typeof (el as HTMLElement).checkVisibility === "function") {
          if (!(el as HTMLElement).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
            return false;
          }
        }
        const st = window.getComputedStyle(el);
        return st.display !== "none" && st.visibility !== "hidden" && st.opacity !== "0";
      };
      const isQrSized = (r: DOMRect): boolean =>
        r.width >= 110 && r.width <= 320 && r.height >= 110 && r.height <= 320 && Math.abs(r.width - r.height) <= 20;

      const imgs = [...document.querySelectorAll("img")];
      const qrImg = imgs.find((img) => {
        if (!isVisible(img) || !img.complete || img.naturalWidth <= 0) return false;
        if (img.src.startsWith("data:image/svg")) return false;
        const r = img.getBoundingClientRect();
        if (!isQrSized(r)) return false;
        const cls = (img.className || "").toLowerCase();
        const alt = (img.alt || "").toLowerCase();
        return (
          img.src.startsWith("data:image/") ||
          img.src.includes("qrcode") ||
          cls.includes("1lhmg90") ||
          cls.includes("qr") ||
          alt.includes("二维码") ||
          Boolean(img.closest("[class*=qr],[class*=qrcode],[class*=scan]"))
        );
      });

      if (qrImg) {
        if (qrImg.src.startsWith("data:image/") && qrImg.src.length > 200) {
          return { kind: "dataUrl" as const, dataUrl: qrImg.src };
        }
        qrImg.setAttribute("data-xhs-qr-target", "1");
        return { kind: "element" as const };
      }

      const canvases = [...document.querySelectorAll("canvas")];
      const qrCanvas = canvases.find((cv) => isVisible(cv) && isQrSized(cv.getBoundingClientRect()));
      if (qrCanvas) {
        try {
          const dataUrl = qrCanvas.toDataURL("image/png");
          if (dataUrl.startsWith("data:image/") && dataUrl.length > 200) {
            return { kind: "dataUrl" as const, dataUrl };
          }
        } catch {
          // tainted canvas fallback to element screenshot
        }
        qrCanvas.setAttribute("data-xhs-qr-target", "1");
        return { kind: "element" as const };
      }

      return { kind: "none" as const };
    })
    .catch(() => ({ kind: "none" as const }));

  if (probe.kind === "dataUrl") {
    return probe.dataUrl;
  }
  if (probe.kind === "element") {
    const target = page.locator('[data-xhs-qr-target="1"]').first();
    const buf = await target.screenshot({ type: "png", timeout: 5_000 }).catch(() => null);
    await page
      .evaluate(() => {
        document.querySelectorAll("[data-xhs-qr-target]").forEach((el) => el.removeAttribute("data-xhs-qr-target"));
      })
      .catch(() => undefined);
    if (buf) return `data:image/png;base64,${buf.toString("base64")}`;
  }
  return "";
}

async function waitForVisibleQrCode(page: Page, timeoutMs = 3_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const qr = await extractVisibleQrFromPage(page);
    if (qr) return qr;
    await page.waitForTimeout(150);
  }
  return extractVisibleQrFromPage(page);
}

/** 尝试点击「刷新二维码」或从短信登录切到二维码登录，每次点击后立即检测二维码是否出现。 */
async function switchToQrAndExtract(page: Page): Promise<string> {
  // 如果当前页展示二维码已过期提示，先点击刷新
  const expiredRefresh = page.getByText(/点击刷新|重新获取|二维码已失效/).first();
  if (await expiredRefresh.isVisible().catch(() => false)) {
    await expiredRefresh.click({ timeout: 2_000 }).catch(() => undefined);
    const refreshed = await waitForVisibleQrCode(page, 2_500);
    if (refreshed) return refreshed;
  }

  const already = await extractVisibleQrFromPage(page);
  if (already) return already;

  const switchSelectors = [
    "img.css-wemwzq",
    "text=二维码登录",
    "text=扫码登录",
    "[class*=qrcode-tab]",
    "[class*=qr-switch]",
  ];

  for (const sel of switchSelectors) {
    const el = page.locator(sel).first();
    if (await el.isVisible().catch(() => false)) {
      await el.click({ timeout: 2_000 }).catch(() => undefined);
      const found = await waitForVisibleQrCode(page, 2_800);
      if (found) return found;
    }
  }

  // 结构兜底：定位包含手机号输入框的登录卡片，点击其右上角小型二维码切页角标（24~96px）
  const clickedCorner = await page
    .evaluate(() => {
      const phoneInput = document.querySelector('input[placeholder*="手机号"]');
      let card: Element | null = phoneInput;
      while (card && card !== document.body) {
        const r = card.getBoundingClientRect();
        if (r.width >= 260 && r.height >= 260) break;
        card = card.parentElement;
      }
      const scope = card && card !== document.body ? card : document.body;
      const scopeRect = scope.getBoundingClientRect();
      const candidates = [...scope.querySelectorAll("img, svg, [role=button], button")].filter((el) => {
        const st = window.getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") return false;
        const r = el.getBoundingClientRect();
        if (r.width < 24 || r.width > 96 || r.height < 24 || r.height > 96) return false;
        return r.left >= scopeRect.left + scopeRect.width * 0.5 && r.top <= scopeRect.top + scopeRect.height * 0.45;
      });
      const corner = candidates[0] as HTMLElement | undefined;
      if (!corner) return false;
      corner.click();
      return true;
    })
    .catch(() => false);

  if (clickedCorner) {
    return waitForVisibleQrCode(page, 2_800);
  }
  return "";
}

/**
 * 轻量检查创作者中心是否已登录：
 * 若本地确认未连接且无活跃扫码窗口，直接返回 false，不冷启动 Chromium；
 * 若页面当前正停留在 /login 展示二维码给用户扫，只原地检测是否已自动跳转或已有登录 Cookie，
 * 绝不执行 page.goto 刷新页面导致二维码失效。
 */
export async function checkCreatorLoginStatus(userId?: number): Promise<boolean> {
  if (isDefinitelyDisconnected(userId)) {
    return false;
  }
  return runWithPage(userId, async (page) => {
    const currentUrl = page.url();
    if (currentUrl.includes("creator.xiaohongshu.com/login")) {
      if (await hasCreatorAuthCookie(page)) {
        writeAuthStateMarker(userId, true);
        return true;
      }
      await page.waitForTimeout(150);
      const url = page.url();
      const redirected =
        !url.includes("/login") &&
        !url.includes("/website-login/error") &&
        url.includes("creator.xiaohongshu.com") &&
        (await isCreatorLoggedIn(page));
      if (redirected) writeAuthStateMarker(userId, true);
      return redirected;
    }

    if (currentUrl.includes("creator.xiaohongshu.com")) {
      const loggedIn = await isCreatorLoggedIn(page);
      writeAuthStateMarker(userId, loggedIn);
      return loggedIn;
    }

    return withSlimResources(page, async () => {
      await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 20_000 }).catch(() => undefined);
      await waitForCreatorPageSettled(page, 6_000);
      const loggedIn = await isCreatorLoggedIn(page);
      writeAuthStateMarker(userId, loggedIn);
      return loggedIn;
    });
  });
}

export interface CreatorQrResult {
  connected: boolean;
  qrCode: string;
}

/**
 * 连接我的号：直达创作者中心登录页并精确提取登录二维码（不再走 note-manager 二次跳转与整页兜底截图）。
 */
export async function getCreatorLoginQr(userId?: number): Promise<CreatorQrResult> {
  return runWithPage(userId, async (page) =>
    withSlimResources(page, async () => {
      const hasAuth = await hasCreatorAuthCookie(page);
      const currentUrl = page.url();

      if (hasAuth && !currentUrl.includes("/login")) {
        await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 25_000 });
        await waitForCreatorPageSettled(page, 8_000);
      } else if (currentUrl.includes("creator.xiaohongshu.com/login")) {
        await page.reload({ waitUntil: "domcontentloaded", timeout: 25_000 });
        await waitForCreatorPageSettled(page, 8_000);
      } else {
        await page.goto(CREATOR_LOGIN, { waitUntil: "domcontentloaded", timeout: 25_000 });
        await waitForCreatorPageSettled(page, 8_000);
      }

      const block = await checkCreatorSecurityBlock(page);
      if (block) {
        throw new Error(`小红书安全限制：${block}`);
      }

      if (await isCreatorLoggedIn(page)) {
        writeAuthStateMarker(userId, true);
        return { connected: true, qrCode: "" };
      }
      writeAuthStateMarker(userId, false);

      let qrCode = await switchToQrAndExtract(page);
      if (!qrCode) {
        // 首次切换失败时刷新一次登录页重抓，绝不拿短信登录整页当二维码返回
        await page.goto(CREATOR_LOGIN, { waitUntil: "domcontentloaded", timeout: 25_000 });
        await waitForCreatorPageSettled(page, 8_000);
        if (await isCreatorLoggedIn(page)) {
          writeAuthStateMarker(userId, true);
          return { connected: true, qrCode: "" };
        }
        qrCode = await switchToQrAndExtract(page);
      }

      if (!qrCode) {
        throw new Error("未能定位创作者中心登录二维码（页面未切到扫码视图），请点击「刷新二维码」重试");
      }
      return { connected: false, qrCode };
    }),
  );
}
