/** 探测：登录态浏览器打开小红书创作者中心数据页。 */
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

  for (const url of [
    "https://creator.xiaohongshu.com/publish/publish",
    "https://creator.xiaohongshu.com/new/note-manager",
    "https://creator.xiaohongshu.com/statistics/notes",
  ]) {
    console.log("== goto", url);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 }).catch((e) => console.log("  nav fail:", String(e).slice(0, 80)));
    await page.waitForTimeout(4000);
    console.log("  final url:", page.url().slice(0, 90));
    const info = await page.evaluate(() => {
      const text = document.body.innerText.slice(0, 300).replace(/\n+/g, " | ");
      const rows = document.querySelectorAll("tr, .note-item, [class*=note-list] > *").length;
      return { title: document.title.slice(0, 40), rows, text: text.slice(0, 160) };
    }).catch(() => null);
    console.log("  ", JSON.stringify(info));
  }
  await page.screenshot({ path: "/tmp/creator-probe.png" });
} finally {
  await browser.close().catch(() => {});
}
