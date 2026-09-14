/**
 * 小红书游客态采集器（免登录）。
 *
 * 小红书网页版 explore 页在游客态（无登录 Cookie）会渲染分类频道的信息流卡片，
 * 包含笔记 ID、标题、作者、点赞与封面。本采集器用一次性浏览器上下文逐频道
 * 抓取这些卡片作为热榜数据源——部署后无需扫码即可出数。
 * 已登录的搜索采集（xiaohongshu.ts）数据更全（收藏/评论/分享），两者互补：
 * syncHotPosts 会优先用登录态采集，未登录时回退到这里。
 */
/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { chromium } from "playwright-core";
import type { CollectedHotPost, XhsCategory } from "./xiaohongshu";

/** 监测分类 → 小红书 explore 频道 tab 文案。 */
const CHANNEL_BY_CATEGORY: Record<string, string> = {
  beauty: "彩妆",
  fashion: "穿搭",
  food: "美食",
  home: "家居",
  career: "职场",
  travel: "旅行",
  movie: "影视",
  game: "游戏",
  fitness: "健身",
  emotion: "情感",
};

/** 「1.5万」「9122」→ 数字。 */
export function parseLikeCount(raw: string): number {
  const t = raw.trim();
  if (!t) return 0;
  if (t.endsWith("万")) {
    return Math.round(parseFloat(t) * 10000);
  }
  if (t.endsWith("亿")) {
    return Math.round(parseFloat(t) * 100000000);
  }
  const n = parseInt(t.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

interface VisitorCard {
  href: string;
  title: string;
  author: string;
  like: string;
}

async function extractCards(page: { evaluate: (fn: (max: number) => VisitorCard[], arg: number) => Promise<VisitorCard[]> }, limit: number): Promise<VisitorCard[]> {
  return page.evaluate((max) => {
    const items = [...document.querySelectorAll("section.note-item")];
    const out: Array<{ href: string; title: string; author: string; like: string }> = [];
    for (const el of items) {
      if (out.length >= max) break;
      const a = el.querySelector("a[href]") as HTMLAnchorElement | null;
      const title = el.querySelector(".title")?.textContent?.trim() ?? "";
      const author =
        el.querySelector(".author .name")?.textContent?.trim() ??
        el.querySelector(".name")?.textContent?.trim() ??
        "";
      const like = el.querySelector(".count")?.textContent?.trim() ?? "0";
      const href = a?.getAttribute("href") ?? "";
      if (href && title) out.push({ href, title, author, like });
    }
    return out;
  }, limit);
}

function cardToPost(card: VisitorCard, category: XhsCategory): CollectedHotPost | null {
  const noteIdMatch = card.href.match(/([0-9a-f]{24})/);
  if (!noteIdMatch) return null;
  const likeCount = parseLikeCount(card.like);
  return {
    noteId: noteIdMatch[1],
    category: category.id,
    title: card.title,
    authorId: "",
    authorName: card.author,
    authorAvatar: "",
    coverUrl: "",
    noteType: "note",
    likeCount,
    favoriteCount: 0,
    commentCount: 0,
    shareCount: 0,
    heatScore: likeCount,
    xsecToken: "",
    sourceUrl: `https://www.xiaohongshu.com/explore/${noteIdMatch[1]}`,
  };
}

/**
 * 游客态采集全部可映射分类。封面地址在卡片 DOM 的 img 上，
 * 与提取一并完成；每个分类取 perCategory 条，按点赞降序即该频道热榜。
 */
export async function collectVisitorRanking(
  categories: XhsCategory[],
  perCategory = 20,
): Promise<{ posts: CollectedHotPost[]; covered: string[]; skipped: string[] }> {
  const browser = await chromium.launch({
    executablePath:
      process.env.XHS_BROWSER_PATH ||
      (process.platform === "win32" ? "chrome.exe" : "/usr/bin/chromium"),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });

  const posts: CollectedHotPost[] = [];
  const covered: string[] = [];
  const skipped: string[] = [];

  try {
    const context = await browser.newContext({
      locale: "zh-CN",
      viewport: { width: 1440, height: 900 },
      userAgent: USER_AGENT,
    });
    const page = await context.newPage();

    for (const category of categories) {
      const channel = CHANNEL_BY_CATEGORY[category.id];
      if (!channel) {
        skipped.push(category.label);
        continue;
      }
      try {
        await page.goto("https://www.xiaohongshu.com/explore", {
          waitUntil: "domcontentloaded",
          timeout: 30000,
        });
        await page.waitForTimeout(2500);

        // 点击频道 tab：登录浮层的 .reds-mask 遮罩会拦截物理点击，
        // 因此用页面内 DOM click（JS 触发，不受 hit-test 限制），并过滤不可见的重复 tab
        const clicked = await page
          .evaluate((label) => {
            const all = [...document.querySelectorAll(".channel")];
            const els = all.filter(
              (e) =>
                e.textContent?.trim() === label &&
                (e as HTMLElement).offsetParent !== null,
            );
            if (els.length === 0) {
              // 频道栏可能需横向滚动后才渲染目标 tab：滚一遍再找
              const bar = all[0]?.parentElement;
              bar?.scrollBy?.({ left: 800 });
              const retry = [...document.querySelectorAll(".channel")].filter(
                (e) => e.textContent?.trim() === label,
              );
              if (retry.length === 0) return false;
              (retry[0] as HTMLElement).click();
              return true;
            }
            (els[0] as HTMLElement).click();
            return true;
          }, channel)
          .catch(() => false);
        if (!clicked) {
          skipped.push(category.label);
          continue;
        }
        await page.waitForTimeout(4500);

        // 关闭可能弹出的登录提示浮层（不关也不影响 DOM 提取，仅保险）
        await page
          .locator(".login-container .close-button, .close-button")
          .first()
          .click({ timeout: 2000 })
          .catch(() => undefined);

        const cards = await extractCards(page, perCategory);
        // 封面单独提取（与标题顺序一致）
        const covers = await page.evaluate((max) => {
          return [...document.querySelectorAll("section.note-item img")]
            .slice(0, max)
            .map((img) => (img as HTMLImageElement).src);
        }, perCategory);

        const categoryPosts: CollectedHotPost[] = [];
        cards.forEach((card, i) => {
          const post = cardToPost(card, category);
          if (post) {
            post.coverUrl = covers[i] || "";
            categoryPosts.push(post);
          }
        });
        // 游客流是推荐序，按点赞降序即得该频道热榜
        categoryPosts.sort((a, b) => b.likeCount - a.likeCount);
        posts.push(...categoryPosts);
        covered.push(category.label);
      } catch (error) {
        console.warn(
          `[xhs-visitor] 分类 ${category.label} 采集失败：`,
          error instanceof Error ? error.message : error,
        );
        skipped.push(category.label);
      }
    }
  } finally {
    await browser.close().catch(() => undefined);
  }

  return { posts, covered, skipped };
}
