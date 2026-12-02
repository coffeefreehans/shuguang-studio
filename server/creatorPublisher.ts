/**
 * 自动发布内核：复用采集基建的持久化登录态，驱动创作者中心发布页完成
 * 图文笔记的「直接发布」或「存入草稿箱」。
 *
 * ⚠️ 这是写操作：小红书无官方发布 API，行为由浏览器模拟，存在平台风控风险。
 * 防御式选择器 + 随机延时，尽量贴近人工节奏。
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { withCollectorPage, withUserCollectorPage } from "./xiaohongshu";

const PUBLISH_PAGE = "https://creator.xiaohongshu.com/publish/publish?target=note";

export interface AutoPublishInput {
  /** 笔记标题（≤20 字，超长截断） */
  title: string;
  /** 正文内容 */
  body: string;
  /** 话题标签（自动追加到正文末尾） */
  tags: string[];
  /** 图文模式的图片（PNG dataURL，≥1 张） */
  images: string[];
  /** publish = 直接发布；draft = 填好后存入草稿箱（人工最后确认） */
  mode: "publish" | "draft";
}

export interface AutoPublishResult {
  ok: boolean;
  /** 发布成功时尽力回填的笔记地址（拿不到则为空） */
  noteUrl: string;
  message: string;
}

/** dataURL → Buffer；非法输入抛错。 */
export function decodeDataUrl(dataUrl: string): Buffer {
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(dataUrl.trim());
  if (!m) throw new Error("图片格式无效（需要 png/jpg dataURL）");
  return Buffer.from(m[2], "base64");
}

function randomDelay(page: import("playwright-core").Page, min = 400, max = 1200): Promise<void> {
  return page.waitForTimeout(min + Math.floor(Math.random() * (max - min)));
}

/** 防御式取第一个命中的元素。 */
async function firstVisible(page: import("playwright-core").Page, selectors: string[]) {
  for (const s of selectors) {
    const loc = page.locator(s).first();
    if (await loc.count()) return loc;
  }
  return null;
}

export async function publishNoteViaCreator(
  input: AutoPublishInput,
  userId?: number,
): Promise<AutoPublishResult> {
  const title = input.title.trim().slice(0, 20);
  const tagLine = input.tags.length ? `\n${input.tags.map((t) => `#${t}`).join(" ")}` : "";
  const isImages = input.images.length > 0;

  const runPage = typeof userId === "number" && userId > 0
    ? (fn: (page: import("playwright-core").Page) => Promise<AutoPublishResult>) => withUserCollectorPage(userId, fn)
    : withCollectorPage;

  return runPage(async (page) => {
    await page.goto(PUBLISH_PAGE, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForTimeout(3_000);

    // 未登录创作者中心
    if (page.url().includes("/login")) {
      return { ok: false, noteUrl: "", message: "NEED_CONNECT" };
    }

    // 图文：上传图片
    if (isImages) {
      const dir = mkdtempSync(path.join(tmpdir(), "xhs-publish-"));
      try {
        const files = input.images.map((dataUrl, i) => {
          const p = path.join(dir, `img-${i}.png`);
          writeFileSync(p, decodeDataUrl(dataUrl));
          return p;
        });
        const fileInput = await firstVisible(page, [
          'input[type="file"]',
          'input[accept*="image"]',
        ]);
        if (!fileInput) throw new Error("发布页未找到图片上传入口（页面可能已改版）");
        await fileInput.setInputFiles(files);
        // 等待上传完成：出现已上传缩略图且数量匹配（宽松轮询，最多 60s）
        let uploaded = 0;
        for (let i = 0; i < 20; i++) {
          await page.waitForTimeout(3_000);
          uploaded = await page
            .locator("[class*=img-preview] img, [class*=upload] img, [class*= draggable] img")
            .count();
          if (uploaded >= input.images.length) break;
        }
        if (uploaded < input.images.length) {
          throw new Error(`图片上传未完成（${uploaded}/${input.images.length}），请稍后重试`);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
      await randomDelay(page);
    }

    // 标题
    const titleBox = await firstVisible(page, [
      "#title-textarea",
      "input[placeholder*='标题']",
      "[class*=title] textarea",
      "[class*=title] input",
    ]);
    if (!titleBox) throw new Error("发布页未找到标题输入框（页面可能已改版）");
    await titleBox.click();
    await titleBox.fill(title);
    await randomDelay(page);

    // 正文（富文本 contenteditable）
    const editor = await firstVisible(page, [
      ".ql-editor[contenteditable='true']",
      "[contenteditable='true'][class*=editor]",
      "#post-textarea",
    ]);
    if (!editor) throw new Error("发布页未找到正文输入框（页面可能已改版）");
    await editor.click();
    await page.keyboard.insertText(`${input.body.trim()}${tagLine}`);
    await randomDelay(page, 600, 1500);

    if (input.mode === "draft") {
      const draftBtn = await firstVisible(page, [
        'button:has-text("存草稿")',
        'text=存草稿',
      ]);
      if (!draftBtn) throw new Error("发布页未找到「存草稿」按钮（页面可能已改版）");
      await draftBtn.click();
      await page.waitForTimeout(3_000);
      return {
        ok: true,
        noteUrl: "",
        message: "已存入小红书创作者中心草稿箱，请到小红书 App / 创作者中心确认发布。",
      };
    }

    // 直接发布：精确匹配「发布」文字按钮，避免误点「存草稿」
    const publishBtn = page.locator('button', { hasText: /^发布$/ }).first();
    if (!(await publishBtn.count())) {
      const alt = await firstVisible(page, ['button:has-text("发布")', '[class*=submit] button']);
      if (!alt) throw new Error("发布页未找到发布按钮（页面可能已改版）");
      await alt.click();
    } else {
      await publishBtn.click();
    }

    // 等待发布结果：成功提示或跳转（最多 60s）
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(3_000);
      const text = (await page.locator("body").innerText().catch(() => "")).slice(0, 2000);
      if (/发布成功|成功发布/.test(text)) break;
      // 风控/验证码检测
      if (/验证码|安全验证|滑动验证/.test(text)) {
        throw new Error("小红书弹出安全验证，请在「账号设置 → 数据自动同步」重新扫码后重试");
      }
    }
    await page.waitForTimeout(2_000);

    // 尽力回填：从笔记管理页抓最新一篇的地址
    let noteUrl = "";
    try {
      await page.goto("https://creator.xiaohongshu.com/new/note-manager", {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      await page.waitForTimeout(3_000);
      const href = await page
        .locator(`a:has-text("${title.slice(0, 10)}")`)
        .first()
        .getAttribute("href")
        .catch(() => null);
      const id = href?.match(/([0-9a-f]{24})/)?.[1];
      if (id) noteUrl = `https://www.xiaohongshu.com/explore/${id}`;
    } catch {
      // 拿不到链接不影响发布成功
    }

    return {
      ok: true,
      noteUrl,
      message: noteUrl ? "发布成功，笔记链接已回填。" : "发布成功（未能自动取回链接，可手动回填）。",
    };
  });
}
