/**
 * 我的号数据监听：登录态浏览器打开小红书创作者中心，抓取账号笔记数据。
 * 数据是私有数据，按平台 userId 隔离会话目录并由账号本人扫码连接；
 * 连接一次后会话持久化，之后抓取全自动。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Page, Route } from "playwright-core";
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
  views: number;
  likes: number;
  favorites: number;
  comments: number;
  shares: number;
  publishedLabel: string;
}

const NOTE_MANAGER = "https://creator.xiaohongshu.com/new/note-manager";
const AUTH_MARKER_FILE = ".creator-auth-state";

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

/** 拦截视频/音频/字体等大体积资源，降低创作者中心页面内存占用，防止容器 OOM 崩溃。 */
async function withSlimResources<T>(page: Page, fn: () => Promise<T>): Promise<T> {
  const handler = (route: Route) => {
    const type = route.request().resourceType();
    if (type === "media" || type === "font") {
      return route.abort().catch(() => undefined);
    }
    return route.continue().catch(() => undefined);
  };
  await page.route("**/*", handler).catch(() => undefined);
  try {
    return await fn();
  } finally {
    await page.unroute("**/*", handler).catch(() => undefined);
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

/**
 * 判断当前页面是否已登录小红书创作者服务平台（不能复用主站 explore 的选择器）。
 */
async function isCreatorLoggedIn(page: Page): Promise<boolean> {
  const url = page.url();
  if (!url.includes("creator.xiaohongshu.com")) return false;
  if (url.includes("/login")) return false;

  // 若页面文本出现登录框特征，说明未登录或会话已失效
  const hasLoginForm = await page
    .evaluate(() => {
      const text = document.body?.innerText ?? "";
      return (
        text.includes("短信登录") ||
        text.includes("APP扫一扫登录") ||
        Boolean(document.querySelector('input[placeholder*="手机号"]'))
      );
    })
    .catch(() => false);
  if (hasLoginForm) return false;

  // 检查创作者中心登录 Cookie 或导航特征
  const cookies = await page.context().cookies("https://creator.xiaohongshu.com").catch(() => []);
  const hasSessionCookie = cookies.some((c) =>
    ["galaxy_creator_session_id", "access-token-creator.xiaohongshu.com", "web_session", "a1"].includes(c.name) &&
    Boolean(c.value),
  );
  if (hasSessionCookie) return true;

  // DOM 兜底：存在创作者工作台侧栏或发布按钮
  return page
    .evaluate(() => {
      const text = document.body?.innerText ?? "";
      return text.includes("发布笔记") || text.includes("笔记管理") || text.includes("账号概览");
    })
    .catch(() => false);
}

/** 解析来自创作者平台 XHR API 的笔记列表。 */
function parseApiNotesPayload(json: unknown): CreatorNoteStats[] {
  if (!json || typeof json !== "object") return [];
  const data = (json as Record<string, unknown>).data as Record<string, unknown> | undefined;
  const list = Array.isArray(data?.notes)
    ? data.notes
    : Array.isArray((json as Record<string, unknown>).notes)
      ? ((json as Record<string, unknown>).notes as unknown[])
      : Array.isArray(data?.list)
        ? data.list
        : [];

  const out: CreatorNoteStats[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const n = item as Record<string, unknown>;
    const noteId = String(n.id ?? n.note_id ?? n.noteId ?? "").trim();
    const title = String(n.display_title ?? n.title ?? n.desc ?? "").trim();
    if (!noteId || !title) continue;
    out.push({
      noteId,
      title: title.slice(0, 60),
      views: parseCount(n.view_count ?? n.read_count ?? n.exposure_count ?? n.views ?? 0),
      likes: parseCount(n.likes ?? n.like_count ?? n.liked_count ?? 0),
      favorites: parseCount(n.collected_count ?? n.favorite_count ?? n.fav_count ?? 0),
      comments: parseCount(n.comments_count ?? n.comment_count ?? 0),
      shares: parseCount(n.share_count ?? n.shared_count ?? 0),
      publishedLabel: String(n.time ?? n.publish_time ?? n.create_time ?? "").slice(0, 20),
    });
    if (out.length >= 50) break;
  }
  return out;
}

/** 从笔记管理页 DOM 提取数据（多套选择器兜底）。 */
async function extractNoteStatsFromDom(page: Page): Promise<CreatorNoteStats[]> {
  return page.evaluate(() => {
    const readNum = (raw: string): number => {
      const t = raw.trim().replace(/,/g, "");
      if (!t || t === "-" || t === "--") return 0;
      if (t.endsWith("万")) return Math.round(parseFloat(t) * 10000);
      if (t.endsWith("亿")) return Math.round(parseFloat(t) * 100000000);
      const n = parseInt(t.replace(/[^0-9]/g, ""), 10);
      return Number.isFinite(n) ? n : 0;
    };

    const out: Array<{
      noteId: string; title: string; views: number; likes: number;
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
      const cells = [...tr.querySelectorAll("td")].map((td) => td.textContent?.trim() ?? "");
      out.push({
        noteId,
        title: title.slice(0, 60),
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
        const text = card.textContent ?? "";

        const pickMetric = (labelRe: RegExp): number | null => {
          const match = text.match(new RegExp(`${labelRe.source}\\s*[:：]?\\s*([0-9,.]+万?)`));
          return match ? readNum(match[1]) : null;
        };

        const nums = [...text.matchAll(/([0-9,.]+万?|[0-9]+)/g)].map((x) => readNum(x[1]));
        out.push({
          noteId,
          title: title.slice(0, 60),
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
}

/** 抓取我的号笔记数据；未连接（未登录创作者中心）时抛带提示的错误。 */
export async function collectMyNoteStats(userId?: number): Promise<CreatorNoteStats[]> {
  if (isDefinitelyDisconnected(userId)) {
    throw new Error("NEED_CONNECT");
  }
  return runWithPage(userId, async (page) => {
    const apiNotes: CreatorNoteStats[] = [];
    const onResponse = async (res: import("playwright-core").Response) => {
      try {
        const url = res.url();
        if (
          url.includes("creator.xiaohongshu.com") &&
          (url.includes("/note/user/posted") || url.includes("/note/manager") || url.includes("/api/galaxy/creator/note"))
        ) {
          const json = await res.json().catch(() => null);
          const parsed = parseApiNotesPayload(json);
          if (parsed.length > 0) {
            apiNotes.push(...parsed);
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
        await page.waitForTimeout(4_000);

        const block = await checkCreatorSecurityBlock(page);
        if (block) {
          throw new Error(`小红书安全限制：${block}`);
        }

        if (!(await isCreatorLoggedIn(page))) {
          writeAuthStateMarker(userId, false);
          throw new Error("NEED_CONNECT");
        }
        writeAuthStateMarker(userId, true);

        // 滚动触发懒加载与接口分页
        await page.evaluate(() => window.scrollBy(0, 1200));
        await page.waitForTimeout(1_500);

        if (apiNotes.length > 0) {
          const dedup = new Map<string, CreatorNoteStats>();
          for (const item of apiNotes) {
            if (!dedup.has(item.noteId)) dedup.set(item.noteId, item);
          }
          return [...dedup.values()].slice(0, 50);
        }

        return extractNoteStatsFromDom(page);
      });
    } finally {
      page.off("response", onResponse);
    }
  });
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
      const cookies = await page.context().cookies("https://creator.xiaohongshu.com").catch(() => []);
      const hasToken = cookies.some((c) =>
        ["galaxy_creator_session_id", "access-token-creator.xiaohongshu.com"].includes(c.name) &&
        Boolean(c.value),
      );
      if (hasToken) {
        writeAuthStateMarker(userId, true);
        return true;
      }
      await page.waitForTimeout(200);
      const redirected = !page.url().includes("/login") && page.url().includes("creator.xiaohongshu.com");
      if (redirected) writeAuthStateMarker(userId, true);
      return redirected;
    }

    if (currentUrl.includes("creator.xiaohongshu.com")) {
      const loggedIn = await isCreatorLoggedIn(page);
      writeAuthStateMarker(userId, loggedIn);
      return loggedIn;
    }

    return withSlimResources(page, async () => {
      await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 25_000 }).catch(() => undefined);
      await page.waitForTimeout(2_500);
      const loggedIn = await isCreatorLoggedIn(page);
      writeAuthStateMarker(userId, loggedIn);
      return loggedIn;
    });
  });
}

/**
 * 连接我的号：在创作者中心登录页展示二维码（账号本人在小红书 App 扫码）。
 * 返回二维码 dataURL；已登录直接返回空串。
 */
export async function getCreatorLoginQr(userId?: number): Promise<string> {
  return runWithPage(userId, async (page) =>
    withSlimResources(page, async () => {
      await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForTimeout(3_500);

      const block = await checkCreatorSecurityBlock(page);
      if (block) {
        throw new Error(`小红书安全限制：${block}`);
      }

      if (await isCreatorLoggedIn(page)) {
        writeAuthStateMarker(userId, true);
        return ""; // 已连接
      }
      writeAuthStateMarker(userId, false);

      // 创作者中心默认落在「短信登录」，右上角二维码切页按钮为 img.css-wemwzq（64x64）
      const switchSelectors = [
        "img.css-wemwzq",
        "[class*=login] img[src^='data:image/png']",
        "text=二维码登录",
        "text=扫码登录",
      ];
      for (const sel of switchSelectors) {
        const el = page.locator(sel).first();
        if (await el.count()) {
          await el.click({ timeout: 3_000 }).catch(() => undefined);
          await page.waitForTimeout(2_000);
          const switched = await page
            .evaluate(() => (document.body?.innerText ?? "").includes("扫一扫"))
            .catch(() => false);
          if (switched) break;
        }
      }

      // 优先直接读取高清 Base64 二维码原图（img.css-1lhmg90 等 120px~240px 方图）
      const qrSrc = await page
        .evaluate(() => {
          const imgs = [...document.querySelectorAll("img")];
          const candidate = imgs.find((img) => {
            const r = img.getBoundingClientRect();
            return (
              r.width >= 100 &&
              r.height >= 100 &&
              Math.abs(r.width - r.height) < 20 &&
              (img.src.startsWith("data:image/") || img.className.includes("1lhmg90") || img.className.includes("qr"))
            );
          });
          return candidate?.src ?? "";
        })
        .catch(() => "");
      if (qrSrc && qrSrc.startsWith("data:image/")) {
        return qrSrc;
      }

      const qr = page
        .locator("img.css-1lhmg90, img[class*=qr], img[src*='qrcode'], [class*=qrcode] img, canvas[class*=qr]")
        .first();
      if (await qr.count()) {
        const buf = await qr.screenshot({ timeout: 10_000 }).catch(() => null);
        if (buf) return `data:image/png;base64,${buf.toString("base64")}`;
      }

      // 兜底：截取登录卡片区域（避免整页 1440x900 过小看不清）
      const loginCard = page.locator("[class*=login-box], [class*=login-container], form").first();
      const buf = (await loginCard.count())
        ? await loginCard.screenshot({ timeout: 10_000 }).catch(() => null)
        : await page.screenshot({ timeout: 10_000 }).catch(() => null);
      return buf ? `data:image/png;base64,${buf.toString("base64")}` : "";
    }),
  );
}
