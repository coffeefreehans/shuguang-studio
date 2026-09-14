/**
 * 我的号数据监听：登录态浏览器打开小红书创作者中心，抓取账号笔记数据。
 * 数据是私有数据，必须账号本人扫码连接（创作者中心登录页扫码）；
 * 连接一次后会话持久化，之后抓取全自动。
 */
import type { Page } from "playwright-core";
import { isLoggedInPage, withCollectorPage } from "./xiaohongshu";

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

function parseCount(raw: string): number {
  const t = raw.trim();
  if (!t || t === "-" || t === "--") return 0;
  if (t.endsWith("万")) return Math.round(parseFloat(t) * 10000);
  if (t.endsWith("亿")) return Math.round(parseFloat(t) * 100000000);
  const n = parseInt(t.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

/** 从笔记管理页提取数据（防御式：多套选择器兜底，页面改版时单点失败不至于全军覆没）。 */
async function extractNoteStats(page: Page): Promise<CreatorNoteStats[]> {
  return page.evaluate(() => {
    const readNum = (raw: string): number => {
      const t = raw.trim();
      if (!t || t === "-" || t === "--") return 0;
      if (t.endsWith("万")) return Math.round(parseFloat(t) * 10000);
      if (t.endsWith("亿")) return Math.round(parseFloat(t) * 100000000);
      const n = parseInt(t.replace(/[^0-9]/g, ""), 10);
      return Number.isFinite(n) ? n : 0;
    };

    // 结构 A：表格行
    const rows = [...document.querySelectorAll("tr")].filter((tr) =>
      tr.querySelector("a[href*='/search_result/'], a[href*='/explore/'], a[href*='/discovery/item/']"),
    );
    const out: Array<{
      noteId: string; title: string; views: number; likes: number;
      favorites: number; comments: number; shares: number; publishedLabel: string;
    }> = [];
    for (const tr of rows) {
      const a = tr.querySelector("a[href]") as HTMLAnchorElement | null;
      const href = a?.getAttribute("href") ?? "";
      const m = href.match(/([0-9a-f]{24})/);
      const title = (a?.textContent ?? tr.querySelector(".title, .note-title")?.textContent ?? "").trim();
      if (!m || !title) continue;
      const cells = [...tr.querySelectorAll("td")].map((td) => td.textContent?.trim() ?? "");
      out.push({
        noteId: m[1],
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

    // 结构 B：卡片列表（每张卡带链接+指标）
    if (out.length === 0) {
      const cards = [...document.querySelectorAll("[class*=note-item], [class*=NoteItem], li")].filter((el) =>
        el.querySelector("a[href*='/search_result/'], a[href*='/explore/'], a[href*='/discovery/item/']"),
      );
      for (const card of cards) {
        const a = card.querySelector("a[href]") as HTMLAnchorElement | null;
        const href = a?.getAttribute("href") ?? "";
        const m = href.match(/([0-9a-f]{24})/);
        const title = (a?.textContent ?? "").trim();
        if (!m || !title) continue;
        const text = card.textContent ?? "";
        const nums = [...text.matchAll(/([0-9,.]+万?|[0-9]+)/g)].map((x) => readNum(x[1]));
        out.push({
          noteId: m[1],
          title: title.slice(0, 60),
          views: nums[0] ?? 0,
          likes: nums[1] ?? 0,
          favorites: nums[2] ?? 0,
          comments: nums[3] ?? 0,
          shares: nums[4] ?? 0,
          publishedLabel: "",
        });
        if (out.length >= 50) break;
      }
    }
    return out;
  });
}

/** 抓取我的号笔记数据；未连接（未登录创作者中心）时抛带提示的错误。 */
export async function collectMyNoteStats(): Promise<CreatorNoteStats[]> {
  return withCollectorPage(async (page) => {
    await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(4_000);

    // 未登录：跳转 login 页
    if (page.url().includes("/login")) {
      throw new Error("NEED_CONNECT");
    }
    if (!(await isLoggedInPage(page))) {
      throw new Error("NEED_CONNECT");
    }

    // 滚动加载更多
    await page.evaluate(() => window.scrollBy(0, 1200));
    await page.waitForTimeout(1_500);

    return extractNoteStats(page);
  });
}

/**
 * 连接我的号：在创作者中心登录页展示二维码（账号本人在小红书 App 扫码）。
 * 返回二维码 dataURL；已登录直接返回空串。
 */
export async function getCreatorLoginQr(): Promise<string> {
  return withCollectorPage(async (page) => {
    await page.goto(NOTE_MANAGER, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(3_000);
    if (!page.url().includes("/login")) {
      return ""; // 已连接
    }

    // 尝试切到二维码登录 tab（默认可能是短信登录）
    for (const label of ["二维码登录", "扫码登录"]) {
      const tab = page.locator(`text=${label}`).first();
      if (await tab.count()) {
        await tab.click({ timeout: 3000 }).catch(() => undefined);
        break;
      }
    }
    await page.waitForTimeout(2_000);

    const qr = page.locator("img[class*=qr], img[src*='qrcode'], [class*=qrcode] img, canvas[class*=qr]").first();
    if (await qr.count()) {
      const buf = await qr.screenshot({ timeout: 10_000 }).catch(() => null);
      if (buf) return `data:image/png;base64,${buf.toString("base64")}`;
    }
    // 兜底：整页截图（用户仍可扫到二维码区域）
    const buf = await page.screenshot({ timeout: 10_000 }).catch(() => null);
    return buf ? `data:image/png;base64,${buf.toString("base64")}` : "";
  });
}
