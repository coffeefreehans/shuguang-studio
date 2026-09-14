/** 探测2：用 homefeed 的 xsec_token 开详情页看评论。 */
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: process.env.XHS_BROWSER_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
});
try {
  const page = await (
    await browser.newContext({
      locale: "zh-CN",
      viewport: { width: 1440, height: 900 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    })
  ).newPage();
  await page.goto("https://www.xiaohongshu.com/explore", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(5000);

  const state = await page.evaluate(() => {
    const s = globalThis.__INITIAL_STATE__;
    const feeds = s?.homeFeed?.value ?? s?.feed?.value ?? [];
    const first = feeds[0] ?? {};
    return {
      feedKeys: Object.keys(s ?? {}).slice(0, 15),
      count: feeds.length,
      id: first.id,
      xsec: first.xsecToken ?? first.xsec_token ?? "",
      title: first.noteCard?.displayTitle ?? "",
    };
  });
  console.log("state:", JSON.stringify(state, null, 1));

  if (state.id && state.xsec) {
    const url = `https://www.xiaohongshu.com/explore/${state.id}?xsec_token=${state.xsec}&xsec_source=pc_feed`;
    console.log("goto detail:", url.slice(0, 90));
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(5000);
    console.log("url now:", page.url().slice(0, 90));
    const comments = await page.evaluate(() => {
      const sels = [".comment-item", "[class*=comment-item]"];
      for (const sel of sels) {
        const n = document.querySelectorAll(sel).length;
        if (n > 0) {
          const sample = [...document.querySelectorAll(sel)].slice(0, 4).map((el) => ({
            author: el.querySelector(".name")?.textContent?.trim() ?? "",
            content: el.querySelector(".content, .note-text")?.textContent?.trim().slice(0, 50) ?? "",
          }));
          return { sel, count: n, sample };
        }
      }
      return { sel: "none", count: 0, sample: [] };
    });
    console.log("comments:", JSON.stringify(comments, null, 1));
    await page.screenshot({ path: "/tmp/detail2.png" });
  }
} finally {
  await browser.close().catch(() => {});
}
