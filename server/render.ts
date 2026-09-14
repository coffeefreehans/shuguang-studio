/**
 * 服务端渲染：把封面 / 图文排版方案画成 3:4 PNG。
 * 输入是前端生成好的 CoverPlan / LayoutPlan（纯数据），输出 base64 图片。
 * 渲染请求串行执行，避免并发拉起多个 Chromium 压垮小内存服务器。
 */
import { chromium } from "playwright-core";
import type { CoverPlan } from "../src/domain/xhs/cover";
import type { LayoutPage, LayoutPlan } from "../src/domain/xhs/layout";

const PAGE_W = 1080;
const PAGE_H = 1440;

const FONT_STACK =
  '"Noto Sans CJK SC","Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';

export interface RenderedImage {
  pageNo: number;
  label: string;
  dataUrl: string;
}

export type RenderPayload =
  | { kind: "cover"; title: string; plan: CoverPlan }
  | { kind: "layout"; title: string; plan: LayoutPlan };

/** 串行队列：所有渲染请求按顺序执行 */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function bgGradient(colors: string[]): string {
  const valid = colors.filter((c) => /^#[0-9a-fA-F]{3,8}$/.test(c));
  if (valid.length === 0) return "#FAFAFA";
  if (valid.length === 1) return valid[0];
  return `linear-gradient(165deg, ${valid.join(", ")})`;
}

function coverHtml(title: string, plan: CoverPlan, styleIndex: number): string {
  const style = plan.styles[styleIndex];
  const headline = (plan.headlineOptions[0] ?? title).trim();
  const sub = (plan.subheadlines[0] ?? plan.sellingPoint).trim();
  const headlineLen = [...headline].length;
  const headlineSize = headlineLen <= 4 ? 168 : headlineLen <= 8 ? 124 : 96;
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { width: ${PAGE_W}px; height: ${PAGE_H}px; }
.page {
  width: ${PAGE_W}px; height: ${PAGE_H}px; position: relative; overflow: hidden;
  background: ${bgGradient(style.bgColors)};
  font-family: ${FONT_STACK}; color: ${esc(style.textColor)};
  display: flex; flex-direction: column; justify-content: center; align-items: center;
  padding: 90px 80px;
}
.pill {
  position: absolute; top: 72px; left: 80px; max-width: ${PAGE_W - 160}px;
  font-size: 30px; font-weight: 600; letter-spacing: 1px;
  padding: 14px 34px; border-radius: 999px;
  border: 2px solid currentColor; opacity: .85;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.headline { font-size: ${headlineSize}px; font-weight: 900; line-height: 1.18;
  letter-spacing: 4px; text-align: center; max-width: 100%;
  word-break: break-all; }
.sub { margin-top: 44px; font-size: 34px; font-weight: 500; opacity: .8;
  max-width: 100%; text-align: center; }
.elements { position: absolute; bottom: 88px; left: 80px; right: 80px;
  display: flex; gap: 18px; justify-content: center; flex-wrap: wrap; }
.elements span {
  font-size: 26px; font-weight: 600; padding: 10px 26px;
  border-radius: 12px; background: rgba(255,255,255,.35);
}
.corner { position: absolute; bottom: 88px; right: 80px;
  width: 130px; height: 130px; border-radius: 50%;
  background: rgba(255,255,255,.3); }
</style></head>
<body><div class="page">
  <div class="pill">${esc(plan.sellingPoint || title)}</div>
  <div class="headline">${esc(headline)}</div>
  ${sub ? `<div class="sub">${esc(sub)}</div>` : ""}
  <div class="corner"></div>
  <div class="elements">${style.elements.slice(0, 3).map((e) => `<span>${esc(e)}</span>`).join("")}</div>
</div></body></html>`;
}

const ROLE_ACCENT: Record<string, string> = {
  封面: "#FF2442",
  目录: "#7C5CD6",
  正文: "#FF2442",
  总结: "#2E9E5B",
  互动: "#D97706",
};

function layoutPageHtml(p: LayoutPage, total: number): string {
  const bg = /^#[0-9a-fA-F]{3,8}$/.test(p.bgColor) ? p.bgColor : "#FAFAFA";
  const accent = ROLE_ACCENT[p.role] ?? "#FF2442";
  const isCover = p.role === "封面";
  const headlineLen = [...p.headline].length;
  const headlineSize = isCover
    ? headlineLen <= 4 ? 150 : headlineLen <= 8 ? 112 : 88
    : 72;
  // 排版引擎会把首行同时作为 headline 与 body[0]，渲染时去重
  const lines = p.body.filter((l, i) => !(i === 0 && l === p.headline));
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { width: ${PAGE_W}px; height: ${PAGE_H}px; }
.page {
  width: ${PAGE_W}px; height: ${PAGE_H}px; position: relative; overflow: hidden;
  background: ${bg}; font-family: ${FONT_STACK}; color: #26262b;
  display: flex; flex-direction: column; padding: 96px 84px;
}
.role { font-size: 28px; font-weight: 700; letter-spacing: 6px; color: ${accent};
  display: flex; align-items: center; gap: 18px; }
.role::before { content: ""; width: 46px; height: 8px; border-radius: 4px; background: ${accent}; }
.headline { margin-top: 48px; font-size: ${headlineSize}px; font-weight: 900;
  line-height: 1.22; letter-spacing: 2px; word-break: break-all; text-wrap: balance; }
.lines { margin-top: 52px; display: flex; flex-direction: column; gap: 34px; }
.line { font-size: 38px; font-weight: 500; line-height: 1.5;
  padding-left: 30px; border-left: 6px solid ${accent}22; }
.footer { position: absolute; bottom: 64px; left: 84px; right: 84px;
  display: flex; justify-content: space-between; align-items: center;
  font-size: 26px; color: #999; font-weight: 600; }
.deco { position: absolute; top: 0; right: 0; width: 240px; height: 240px;
  border-radius: 0 0 0 240px; background: ${accent}0d; }
</style></head>
<body><div class="page">
  <div class="deco"></div>
  ${isCover ? "" : `<div class="role">${esc(p.role)}</div>`}
  <div class="headline">${esc(p.headline)}</div>
  <div class="lines">${lines.slice(0, 6).map((l) => `<div class="line">${esc(l)}</div>`).join("")}</div>
  <div class="footer">
    <span>REDNOTE STUDIO</span>
    <span>${p.pageNo} / ${total}</span>
  </div>
</div></body></html>`;
}

function findChromium(): string {
  const configured = process.env.XHS_BROWSER_PATH;
  if (configured) return configured;
  return process.platform === "win32" ? "chrome.exe" : "/usr/bin/chromium";
}

/** 渲染入口：cover → 每个风格一张；layout → 每页一张。 */
export async function renderPayload(payload: RenderPayload): Promise<RenderedImage[]> {
  return enqueue(async () => {
    const browser = await chromium.launch({
      executablePath: findChromium(),
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    try {
      const page = await browser.newPage({
        viewport: { width: PAGE_W, height: PAGE_H },
        deviceScaleFactor: 1,
      });
      const images: RenderedImage[] = [];
      const shots: Array<{ pageNo: number; label: string; html: string }> = [];

      if (payload.kind === "cover") {
        const styles = payload.plan.styles ?? [];
        styles.slice(0, 3).forEach((s, i) => {
          shots.push({
            pageNo: i + 1,
            label: s.name || `风格${i + 1}`,
            html: coverHtml(payload.title, payload.plan, i),
          });
        });
      } else {
        payload.plan.pages.forEach((p) => {
          shots.push({ pageNo: p.pageNo, label: `${p.role}页`, html: layoutPageHtml(p, payload.plan.totalPages) });
        });
      }

      for (const shot of shots) {
        await page.setContent(shot.html, { waitUntil: "load", timeout: 15000 });
        const buf = await page.screenshot({ type: "png", timeout: 15000 });
        images.push({
          pageNo: shot.pageNo,
          label: shot.label,
          dataUrl: `data:image/png;base64,${buf.toString("base64")}`,
        });
      }
      return images;
    } finally {
      await browser.close().catch(() => undefined);
    }
  });
}

/** 服务端渲染入口的输入校验：只接受能安全转义的结构化数据。 */
export function parseRenderPayload(raw: unknown): RenderPayload {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("渲染输入必须是对象");
  }
  const o = raw as Record<string, unknown>;
  const kind = o.kind === "layout" ? "layout" : "cover";
  if (typeof o.plan !== "object" || o.plan === null) {
    throw new Error("缺少 plan 数据");
  }
  const plan = o.plan as Record<string, unknown>;
  if (kind === "cover") {
    const styles = Array.isArray(plan.styles) ? plan.styles : [];
    if (styles.length === 0) throw new Error("封面方案缺少风格数据");
    const styleOk = styles.some(
      (s) =>
        typeof s === "object" &&
        s !== null &&
        Array.isArray((s as Record<string, unknown>).bgColors),
    );
    if (!styleOk) throw new Error("封面方案数据不完整");
    return { kind, title: String(o.title ?? "").slice(0, 120), plan: plan as never };
  }
  const pages = Array.isArray(plan.pages) ? plan.pages : [];
  if (pages.length === 0) throw new Error("排版方案缺少页面数据");
  if (pages.length > 12) throw new Error("排版页数超出限制");
  return { kind, title: String(o.title ?? "").slice(0, 120), plan: plan as never };
}
