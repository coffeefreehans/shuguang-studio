/**
 * 小红书只读采集内核。
 *
 * 搜索、登录态和页面状态提取逻辑参考 xpzouying/xiaohongshu-mcp
 * commit 84511f1（Apache-2.0），并按当前 TypeScript 单体架构重写。
 */
import { existsSync, mkdirSync, readlinkSync, unlinkSync } from "node:fs";
import { hostname } from "node:os";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright-core";

/**
 * 清理残留的 Chromium 单实例锁。
 * 容器重建后，数据卷里可能留着旧实例的 SingletonLock（指向已不存在的主机名），
 * Chromium 会误判「配置文件被另一台电脑占用」而拒绝启动。
 */
function clearStaleProfileLock(profilePath: string): void {
  const lockPath = path.join(profilePath, "SingletonLock");
  try {
    // SingletonLock 是符号链接，内容形如 "<hostname>-<pid>"
    const target = readlinkSync(lockPath);
    const host = target.split("-")[0] ?? "";
    if (host && host !== hostname()) {
      for (const suffix of ["SingletonLock", "SingletonSocket", "SingletonCookie"]) {
        try {
          unlinkSync(path.join(profilePath, suffix));
        } catch {
          // 单个锁文件不存在可忽略
        }
      }
    }
  } catch {
    // 锁不存在（Windows / 正常退出后）或读取失败：交给 Chromium 自行处理
  }
}

/** 一个监测分类及其搜索关键词。 */
export interface XhsCategory {
  /** 分类稳定标识。 */
  id: string;
  /** 前端显示名称。 */
  label: string;
  /** 用于采集的搜索关键词。 */
  keyword: string;
}

/** 采集后的标准化热门笔记。 */
export interface CollectedHotPost {
  /** 小红书笔记 ID。 */
  noteId: string;
  /** 本站监测分类。 */
  category: string;
  /** 笔记标题。 */
  title: string;
  /** 作者 ID。 */
  authorId: string;
  /** 作者昵称。 */
  authorName: string;
  /** 作者头像地址。 */
  authorAvatar: string;
  /** 笔记封面地址。 */
  coverUrl: string;
  /** 笔记内容类型。 */
  noteType: string;
  /** 点赞总数。 */
  likeCount: number;
  /** 收藏总数。 */
  favoriteCount: number;
  /** 评论总数。 */
  commentCount: number;
  /** 分享总数。 */
  shareCount: number;
  /** 访问详情页所需的临时令牌。 */
  xsecToken: string;
  /** 小红书原文地址。 */
  sourceUrl: string;
  /** 本站计算的综合热度分。 */
  heatScore: number;
}

/** 登录状态接口返回值。 */
export interface XhsLoginStatus {
  /** 当前浏览器会话是否已登录。 */
  loggedIn: boolean;
  /** 浏览器采集内核是否已启动。 */
  browserReady: boolean;
  /** 当前状态说明。 */
  message: string;
}

/** 搜索页中的原始作者结构。 */
interface RawXhsUser {
  /** 作者 ID。 */
  userId?: unknown;
  /** 新版作者昵称字段。 */
  nickname?: unknown;
  /** 旧版作者昵称字段。 */
  nickName?: unknown;
  /** 作者头像地址。 */
  avatar?: unknown;
}

/** 搜索页中的原始互动结构。 */
interface RawInteractInfo {
  /** 点赞数字符串。 */
  likedCount?: unknown;
  /** 收藏数字符串。 */
  collectedCount?: unknown;
  /** 评论数字符串。 */
  commentCount?: unknown;
  /** 分享数字符串。 */
  sharedCount?: unknown;
}

/** 搜索页中的原始封面结构。 */
interface RawCoverInfo {
  /** 默认封面地址。 */
  urlDefault?: unknown;
  /** 通用封面地址。 */
  url?: unknown;
  /** 预览封面地址。 */
  urlPre?: unknown;
  /** 不同图片场景的地址列表。 */
  infoList?: Array<{ imageScene?: unknown; url?: unknown }>;
}

/** 搜索页中的原始笔记卡片结构。 */
interface RawNoteCard {
  /** 笔记类型。 */
  type?: unknown;
  /** 笔记标题。 */
  displayTitle?: unknown;
  /** 作者信息。 */
  user?: RawXhsUser;
  /** 互动信息。 */
  interactInfo?: RawInteractInfo;
  /** 封面信息。 */
  cover?: RawCoverInfo;
}

/** 搜索页中的原始 Feed 结构。 */
interface RawXhsFeed {
  /** 访问令牌。 */
  xsecToken?: unknown;
  /** 笔记 ID。 */
  id?: unknown;
  /** Feed 类型。 */
  modelType?: unknown;
  /** 笔记卡片。 */
  noteCard?: RawNoteCard;
}

/** 默认监测分类。 */
export const XHS_CATEGORIES: XhsCategory[] = [
  { id: "beauty", label: "美妆个护", keyword: "美妆护肤" },
  { id: "fashion", label: "穿搭", keyword: "穿搭" },
  { id: "food", label: "美食", keyword: "美食推荐" },
  { id: "home", label: "家居生活", keyword: "家居生活" },
  { id: "career", label: "职场教育", keyword: "职场学习" },
  { id: "travel", label: "旅行探店", keyword: "旅行探店" },
  { id: "movie", label: "影视娱乐", keyword: "影视娱乐" },
  { id: "game", label: "游戏", keyword: "游戏推荐" },
  { id: "fitness", label: "健身运动", keyword: "健身运动" },
  { id: "emotion", label: "情感生活", keyword: "情感生活" },
];

const profilePath =
  process.env.XHS_PROFILE_PATH || path.join(process.cwd(), "data", "xhs-profile");
const headless = process.env.XHS_HEADLESS
  ? process.env.XHS_HEADLESS !== "false"
  : process.platform !== "win32";
const maximumItemsPerCategory = Math.min(
  Math.max(Number(process.env.XHS_ITEMS_PER_CATEGORY || 20), 5),
  50,
);

let contextPromise: Promise<BrowserContext> | null = null;
let activeUserContext: { userId: number; promise: Promise<BrowserContext> } | null = null;
let operationQueue: Promise<void> = Promise.resolve();
let statusCheckInFlight: Promise<XhsLoginStatus> | null = null;
let lastStatusCache: { value: XhsLoginStatus; expiresAt: number } | null = null;
let idleCloseTimer: ReturnType<typeof setTimeout> | null = null;

const IDLE_CLOSE_MS = 3 * 60_000;
const crashedPages = new WeakSet<Page>();

const CHROMIUM_ARGS = [
  "--disable-blink-features=AutomationControlled",
  // 容器内以 root 运行：Chromium 必须禁用沙箱，且限制 /dev/shm 占用
  "--no-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
  "--disable-extensions",
  "--disable-background-networking",
  "--disable-sync",
  "--metrics-recording-only",
  "--no-first-run",
  "--renderer-process-limit=1",
  "--js-flags=--max-old-space-size=384",
];

/** 返回指定用户的创作者中心浏览器配置目录。 */
export function getUserProfilePath(userId: number): string {
  return path.join(path.dirname(profilePath), "xhs-users", `u-${userId}`);
}

/** 判断指定用户的浏览器上下文当前是否处于打开状态。 */
export function hasActiveUserContext(userId: number): boolean {
  return activeUserContext?.userId === userId;
}

/** 把页面上的“1.2万”等计数转换为整数。 */
export function parseXhsCount(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  }
  const text = String(value ?? "").trim().replace(/,/g, "");
  if (!text) return 0;
  const matched = text.match(/^([\d.]+)\s*([万亿wWkK]?)$/);
  if (!matched) return 0;
  const numericValue = Number(matched[1]);
  if (!Number.isFinite(numericValue)) return 0;
  const multiplierMap: Record<string, number> = {
    "": 1,
    k: 1_000,
    K: 1_000,
    w: 10_000,
    W: 10_000,
    万: 10_000,
    亿: 100_000_000,
  };
  return Math.max(0, Math.round(numericValue * multiplierMap[matched[2]]));
}

/** 计算本站透明可复算的综合热度分。 */
export function calculateHeatScore(
  likeCount: number,
  favoriteCount: number,
  commentCount: number,
  shareCount: number,
): number {
  return Math.round(
    likeCount + favoriteCount * 1.5 + commentCount * 3 + shareCount * 2,
  );
}

/** 从候选地址中返回第一个非空字符串。 */
function firstString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

/** 选择搜索卡片中质量最高的可用封面。 */
function resolveCoverUrl(cover?: RawCoverInfo): string {
  const sceneUrl = cover?.infoList?.find(
    (item) => item.imageScene === "WB_DFT",
  )?.url;
  return firstString(sceneUrl, cover?.urlDefault, cover?.url, cover?.urlPre);
}

/** 把搜索页原始 Feed 转换为本站存储结构。 */
export function normalizeXhsFeed(
  feed: RawXhsFeed,
  category: string,
): CollectedHotPost | null {
  if (feed.modelType !== "note") return null;
  const noteId = firstString(feed.id);
  const title = firstString(feed.noteCard?.displayTitle);
  if (!noteId || !title) return null;

  const interactInfo = feed.noteCard?.interactInfo;
  const likeCount = parseXhsCount(interactInfo?.likedCount);
  const favoriteCount = parseXhsCount(interactInfo?.collectedCount);
  const commentCount = parseXhsCount(interactInfo?.commentCount);
  const shareCount = parseXhsCount(interactInfo?.sharedCount);
  const xsecToken = firstString(feed.xsecToken);
  const sourceUrl = new URL(`https://www.xiaohongshu.com/explore/${noteId}`);
  if (xsecToken) sourceUrl.searchParams.set("xsec_token", xsecToken);
  sourceUrl.searchParams.set("xsec_source", "pc_search");

  return {
    noteId,
    category,
    title,
    authorId: firstString(feed.noteCard?.user?.userId),
    authorName: firstString(
      feed.noteCard?.user?.nickname,
      feed.noteCard?.user?.nickName,
    ),
    authorAvatar: firstString(feed.noteCard?.user?.avatar),
    coverUrl: resolveCoverUrl(feed.noteCard?.cover),
    noteType: firstString(feed.noteCard?.type) || "normal",
    likeCount,
    favoriteCount,
    commentCount,
    shareCount,
    xsecToken,
    sourceUrl: sourceUrl.toString(),
    heatScore: calculateHeatScore(
      likeCount,
      favoriteCount,
      commentCount,
      shareCount,
    ),
  };
}

/** 查找本机 Chrome、Edge 或 Chromium 可执行文件。 */
function findBrowserExecutable(): string | undefined {
  const configuredPath = process.env.XHS_BROWSER_PATH;
  if (configuredPath) {
    if (!existsSync(configuredPath)) {
      throw new Error(`XHS_BROWSER_PATH 指向的浏览器不存在：${configuredPath}`);
    }
    return configuredPath;
  }

  const candidates = process.platform === "win32"
    ? [
        path.join(
          process.env.LOCALAPPDATA || "",
          "Google",
          "Chrome",
          "Application",
          "chrome.exe",
        ),
        path.join(
          process.env.PROGRAMFILES || "",
          "Google",
          "Chrome",
          "Application",
          "chrome.exe",
        ),
        path.join(
          process.env["PROGRAMFILES(X86)"] || "",
          "Microsoft",
          "Edge",
          "Application",
          "msedge.exe",
        ),
      ]
    : [
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
      ];
  return candidates.find((candidate) => candidate && existsSync(candidate));
}

const trackedPages = new WeakSet<Page>();

function isCrashOrClosedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /Page crashed|Target page, context or browser has been closed|Session closed|Browser has been closed|Target closed/i.test(
    msg,
  );
}

function attachPageListeners(page: Page): void {
  if (trackedPages.has(page)) return;
  trackedPages.add(page);
  page.on("crash", () => {
    crashedPages.add(page);
  });
}

async function getHealthyPage(context: BrowserContext): Promise<Page> {
  let healthy: Page | null = null;
  for (const p of context.pages()) {
    if (!p.isClosed() && !crashedPages.has(p)) {
      if (!healthy) {
        healthy = p;
      }
    } else if (!p.isClosed()) {
      await p.close().catch(() => undefined);
    }
  }
  const page = healthy ?? (await context.newPage());
  attachPageListeners(page);
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(60_000);
  return page;
}

async function closeGlobalContext(): Promise<void> {
  if (!contextPromise) return;
  const p = contextPromise;
  contextPromise = null;
  const ctx = await p.catch(() => null);
  if (ctx) await ctx.close().catch(() => undefined);
}

async function closeUserContext(): Promise<void> {
  if (!activeUserContext) return;
  const cur = activeUserContext;
  activeUserContext = null;
  const ctx = await cur.promise.catch(() => null);
  if (ctx) await ctx.close().catch(() => undefined);
}

function scheduleIdleClose(): void {
  if (idleCloseTimer) clearTimeout(idleCloseTimer);
  idleCloseTimer = setTimeout(() => {
    idleCloseTimer = null;
    operationQueue = operationQueue
      .then(() => closeXhsBrowser())
      .catch(() => undefined);
  }, IDLE_CLOSE_MS);
  idleCloseTimer.unref?.();
}

async function launchPersistentProfile(
  dir: string,
  onClose: () => void,
): Promise<BrowserContext> {
  mkdirSync(dir, { recursive: true });
  clearStaleProfileLock(dir);
  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    throw new Error(
      "未找到 Chrome/Edge/Chromium，请安装浏览器或设置 XHS_BROWSER_PATH",
    );
  }
  const context = await chromium.launchPersistentContext(dir, {
    executablePath,
    headless,
    locale: "zh-CN",
    viewport: { width: 1440, height: 900 },
    args: [
      ...CHROMIUM_ARGS,
      ...(!headless ? ["--window-position=-32000,-32000"] : []),
    ],
  });
  context.on("close", onClose);
  return context;
}

/** 延迟初始化并复用一个持久化浏览器上下文（启动前关闭用户上下文以省内存）。 */
async function getBrowserContext(): Promise<BrowserContext> {
  if (!contextPromise) {
    await closeUserContext();
    const promise = launchPersistentProfile(profilePath, () => {
      if (contextPromise === promise) contextPromise = null;
    }).catch((error) => {
      if (contextPromise === promise) contextPromise = null;
      throw error;
    });
    contextPromise = promise;
  }
  return contextPromise;
}

/** 按用户隔离的持久化浏览器上下文（用于创作者中心私有扫码与数据同步/发布）。 */
async function getUserBrowserContext(userId: number): Promise<BrowserContext> {
  if (activeUserContext && activeUserContext.userId === userId) {
    return activeUserContext.promise;
  }
  await closeGlobalContext();
  await closeUserContext();
  const userProfilePath = getUserProfilePath(userId);
  const promise = launchPersistentProfile(userProfilePath, () => {
    if (activeUserContext?.promise === promise) activeUserContext = null;
  }).catch((error) => {
    if (activeUserContext?.promise === promise) activeUserContext = null;
    throw error;
  });
  activeUserContext = { userId, promise };
  return promise;
}

async function runQueuedPageAction<T>(
  getContext: () => Promise<BrowserContext>,
  resetContext: () => Promise<void>,
  action: (page: Page) => Promise<T>,
): Promise<T> {
  const previousOperation = operationQueue;
  let releaseOperation = (): void => undefined;
  operationQueue = new Promise<void>((resolve) => {
    releaseOperation = resolve;
  });
  await previousOperation;
  if (idleCloseTimer) {
    clearTimeout(idleCloseTimer);
    idleCloseTimer = null;
  }
  try {
    const attempt = async (): Promise<T> => {
      const context = await getContext();
      const page = await getHealthyPage(context);
      return action(page);
    };
    try {
      return await attempt();
    } catch (error) {
      if (!isCrashOrClosedError(error)) throw error;
      console.warn(
        "[xhs] 检测到浏览器页面崩溃或已关闭，自动重建会话后重试：",
        error instanceof Error ? error.message : error,
      );
      await resetContext();
      return await attempt();
    }
  } finally {
    scheduleIdleClose();
    releaseOperation();
  }
}

/** 串行使用同一页面，避免登录、状态轮询和采集互相导航。 */
export async function withCollectorPage<T>(action: (page: Page) => Promise<T>): Promise<T> {
  return runQueuedPageAction(getBrowserContext, closeGlobalContext, action);
}

/** 串行执行指定用户的创作者中心操作（按用户隔离会话与 Cookie）。 */
export async function withUserCollectorPage<T>(
  userId: number,
  action: (page: Page) => Promise<T>,
): Promise<T> {
  return runQueuedPageAction(
    () => getUserBrowserContext(userId),
    closeUserContext,
    action,
  );
}

/** 判断当前页面是否存在已登录用户入口。 */
export async function isLoggedInPage(page: Page): Promise<boolean> {
  return (await page.locator(".main-container .user .link-wrapper .channel").count()) > 0;
}

/** 读取平台安全限制页的明确错误，避免把它误报成二维码超时。 */
async function readSecurityRestriction(page: Page): Promise<string> {
  if (!page.url().includes("/website-login/error")) return "";
  const currentUrl = new URL(page.url());
  const urlMessage = currentUrl.searchParams.get("error_msg") || "";
  if (urlMessage) return urlMessage;
  const bodyText = await page.locator("body").innerText().catch(() => "");
  return bodyText.split("\n").filter(Boolean).slice(0, 2).join("：");
}

/** 获取登录二维码；已登录时不返回二维码。 */
export async function getXhsLoginQrCode(): Promise<{
  /** 当前是否已经登录。 */
  loggedIn: boolean;
  /** 二维码 PNG 的 Data URL。 */
  qrCode: string;
}> {
  return withCollectorPage(async (page) => {
    await page.goto("https://www.xiaohongshu.com/explore", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForTimeout(2_000);
    if (await isLoggedInPage(page)) return { loggedIn: true, qrCode: "" };

    const restriction = await readSecurityRestriction(page);
    if (restriction) throw new Error(`小红书安全限制：${restriction}`);

    const qrCode = page
      .locator(".login-container .qrcode-img, img.qrcode-img, .qrcode-img")
      .first();
    await qrCode.waitFor({ state: "visible", timeout: 15_000 });
    const screenshot = await qrCode.screenshot({ type: "png" });
    return {
      loggedIn: false,
      qrCode: `data:image/png;base64,${screenshot.toString("base64")}`,
    };
  });
}

/** 一条评论区内容。 */
export interface XhsComment {
  author: string;
  content: string;
  likeCount: number;
}

/**
 * 登录态采集笔记评论区：从 explore 信息流点进对应笔记详情后提取。
 * 游客态无法打开笔记详情（SEC 校验），因此此能力需要采集账号登录。
 */
export async function collectNoteComments(noteId: string): Promise<XhsComment[]> {
  return withCollectorPage(async (page) => {
    await page.goto("https://www.xiaohongshu.com/explore", {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.waitForTimeout(2_500);
    if (!(await isLoggedInPage(page))) {
      throw new Error("评论分析需要采集账号登录：请在管理后台扫码登录后使用");
    }

    const clicked = await page.evaluate((id) => {
      const card = [...document.querySelectorAll("section.note-item a[href]")].find(
        (a) => (a.getAttribute("href") ?? "").includes(id),
      );
      if (!card) return false;
      (card as HTMLElement).click();
      return true;
    }, noteId);
    if (!clicked) {
      throw new Error("当前热榜里没有这篇笔记的入口卡片，请稍后重试或先刷新榜单");
    }
    await page.waitForTimeout(4_000);

    // 滚动详情容器两次，触发评论懒加载
    await page.evaluate(() => {
      const scrollable =
        document.querySelector(".note-detail-mask, .interaction-container, .note-detail") ??
        document.scrollingElement;
      scrollable?.scrollBy?.(0, 800);
    });
    await page.waitForTimeout(1_500);

    const serialized = await page.evaluate(() => {
      const items = [
        ...document.querySelectorAll(
          ".comment-item, .comments-container .comment-item, [class*=comment-item]",
        ),
      ];
      const seen = new Set<string>();
      const out: Array<{ author: string; content: string; likeCount: number }> = [];
      for (const el of items) {
        const content = (
          el.querySelector(".note-text")?.textContent ??
          el.querySelector(".content")?.textContent ??
          ""
        ).trim();
        if (!content || seen.has(content)) continue;
        seen.add(content);
        const author = (el.querySelector(".name")?.textContent ?? "").trim();
        const likeRaw = (el.querySelector(".like .count")?.textContent ?? "0").trim();
        const like = likeRaw.endsWith("万")
          ? Math.round(parseFloat(likeRaw) * 10000)
          : parseInt(likeRaw.replace(/[^0-9]/g, ""), 10) || 0;
        out.push({ author, content: content.slice(0, 200), likeCount: like });
        if (out.length >= 60) break;
      }
      return JSON.stringify(out);
    });
    return JSON.parse(serialized) as XhsComment[];
  });
}

/** 检查持久化浏览器会话的登录状态（单飞去重 + 短缓存，防止反复刷新挤爆队列）。 */
export async function getXhsLoginStatus(): Promise<XhsLoginStatus> {
  if (lastStatusCache && Date.now() < lastStatusCache.expiresAt) {
    return lastStatusCache.value;
  }
  if (statusCheckInFlight) {
    return statusCheckInFlight;
  }
  statusCheckInFlight = (async (): Promise<XhsLoginStatus> => {
    try {
      const result = await withCollectorPage(async (page) => {
        if (!page.url().startsWith("https://www.xiaohongshu.com/")) {
          await page.goto("https://www.xiaohongshu.com/explore", {
            waitUntil: "domcontentloaded",
            timeout: 15_000,
          });
          await page.waitForTimeout(1_000);
        }
        const restriction = await readSecurityRestriction(page);
        if (restriction) {
          return {
            loggedIn: false,
            browserReady: true,
            message: `小红书安全限制：${restriction}`,
          };
        }
        const loggedIn = await isLoggedInPage(page);
        return {
          loggedIn,
          browserReady: true,
          message: loggedIn ? "采集账号已登录" : "等待管理员扫码登录",
        };
      });
      lastStatusCache = { value: result, expiresAt: Date.now() + 2_000 };
      return result;
    } catch (error) {
      return {
        loggedIn: false,
        browserReady: false,
        message: error instanceof Error ? error.message : "浏览器启动失败",
      };
    } finally {
      statusCheckInFlight = null;
    }
  })();
  return statusCheckInFlight;
}

/** 尝试在搜索页应用“最多点赞”筛选。筛选结构变化时仍返回当前结果。 */
async function tryApplyMostLikedFilter(page: Page): Promise<void> {
  try {
    const filterButton = page.locator("div.filter").first();
    await filterButton.hover({ timeout: 5_000 });
    const filterPanel = page.locator("div.filter-panel");
    await filterPanel.waitFor({ state: "visible", timeout: 5_000 });
    const sortGroup = filterPanel
      .locator("div.filters")
      .filter({ has: page.locator(":scope > span", { hasText: "排序依据" }) })
      .first();
    await sortGroup.locator("div.tags", { hasText: "最多点赞" }).first().click();
    await page.waitForTimeout(2_000);
  } catch (error) {
    console.warn(
      "[xhs] 未能应用最多点赞筛选，将按当前搜索结果计算热度：",
      error instanceof Error ? error.message : error,
    );
  }
}

/** 从搜索页面读取 Vue 注水后的 Feed 数据。 */
async function readSearchFeeds(page: Page): Promise<RawXhsFeed[]> {
  await page.waitForFunction(
    () => {
      const state = (globalThis as unknown as {
        __INITIAL_STATE__?: {
          search?: { feeds?: { value?: unknown; _value?: unknown } };
        };
      }).__INITIAL_STATE__;
      const feeds = state?.search?.feeds;
      return Boolean(feeds && (feeds.value !== undefined || feeds._value !== undefined));
    },
    undefined,
    { timeout: 30_000 },
  );
  const serializedFeeds = await page.evaluate(() => {
    const state = (globalThis as unknown as {
      __INITIAL_STATE__?: {
        search?: { feeds?: { value?: unknown; _value?: unknown } };
      };
    }).__INITIAL_STATE__;
    const feeds = state?.search?.feeds;
    const value = feeds?.value !== undefined ? feeds.value : feeds?._value;
    return JSON.stringify(value ?? []);
  });
  const parsed = JSON.parse(serializedFeeds) as unknown;
  return Array.isArray(parsed) ? (parsed as RawXhsFeed[]) : [];
}

/** 采集一个分类的真实搜索结果。 */
export async function collectXhsCategory(
  category: XhsCategory,
): Promise<CollectedHotPost[]> {
  return withCollectorPage(async (page) => {
    const searchUrl = new URL("https://www.xiaohongshu.com/search_result");
    searchUrl.searchParams.set("keyword", category.keyword);
    searchUrl.searchParams.set("source", "web_explore_feed");
    await page.goto(searchUrl.toString(), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_500);
    await tryApplyMostLikedFilter(page);
    const feeds = await readSearchFeeds(page);
    const posts: CollectedHotPost[] = [];
    const seenNoteIds = new Set<string>();
    for (const feed of feeds) {
      const post = normalizeXhsFeed(feed, category.id);
      if (!post || seenNoteIds.has(post.noteId)) continue;
      seenNoteIds.add(post.noteId);
      posts.push(post);
      if (posts.length >= maximumItemsPerCategory) break;
    }
    return posts;
  });
}

/** 关闭采集浏览器，主要用于进程优雅退出与空闲回收。 */
export async function closeXhsBrowser(): Promise<void> {
  if (idleCloseTimer) {
    clearTimeout(idleCloseTimer);
    idleCloseTimer = null;
  }
  await closeUserContext();
  await closeGlobalContext();
}
