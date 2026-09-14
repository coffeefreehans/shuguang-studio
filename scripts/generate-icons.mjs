/**
 * 生成 PWA 图标：品牌红底 + 「红」字，输出到 public/icons/。
 * 用法：node scripts/generate-icons.mjs（需要本机 Chrome/Edge）
 */
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "icons");
mkdirSync(outDir, { recursive: true });

const executablePath = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  join(process.env.LOCALAPPDATA || "", "Google/Chrome/Application/chrome.exe"),
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((p) => p && existsSync(p));

const iconHtml = (size, maskable) => {
  // maskable 图标四周留 20% 安全区，圆裁切时不切到字形
  const pad = maskable ? size * 0.2 : size * 0.14;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin: 0; padding: 0; }
  body { width: ${size}px; height: ${size}px; overflow: hidden; }
  .box {
    width: ${size}px; height: ${size}px;
    background: linear-gradient(150deg, #ff2442, #e0102e);
    display: grid; place-items: center;
    font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
    font-weight: 800; color: #fff;
    font-size: ${size - pad * 2}px;
  }
  </style></head><body><div class="box">红</div></body></html>`;
};

const targets = [
  { size: 192, name: "icon-192.png" },
  { size: 512, name: "icon-512.png" },
  { size: 512, name: "icon-maskable-512.png", maskable: true },
  { size: 180, name: "apple-touch-icon.png" },
];

const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
for (const t of targets) {
  await page.setContent(iconHtml(t.size, Boolean(t.maskable)));
  await page.screenshot({ path: join(outDir, t.name), clip: { x: 0, y: 0, width: t.size, height: t.size } });
  console.log("generated", t.name);
}
await browser.close();
