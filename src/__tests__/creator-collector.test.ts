/**
 * 创作者中心数据同步防护测试：
 * 1) 未连接用户绝不冷启动 Chromium 导致内存爆炸或无意义报错；
 * 2) 前端未连接态显示「扫码连接小红书号」，连接后才出现「立即同步」。
 */
import { afterAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const tempDir = mkdtempSync(path.join(tmpdir(), "xhs-creator-test-"));
process.env.XHS_PROFILE_PATH = path.join(tempDir, "xhs-profile");

const { checkCreatorLoginStatus, collectMyNoteStats, normalizeBodyAndTags, parseApiNotesPayload } = await import(
  "../../server/creatorCollector"
);
const { getUserProfilePath } = await import("../../server/xiaohongshu");

afterAll(() => {
  try {
    rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup errors
  }
});

describe("creatorCollector 未连接快速判定", () => {
  it("无配置目录时 checkCreatorLoginStatus 直接返回 false，不启动浏览器", async () => {
    const connected = await checkCreatorLoginStatus(99901);
    expect(connected).toBe(false);
  });

  it("无配置目录时 collectMyNoteStats 直接抛出 NEED_CONNECT", async () => {
    await expect(collectMyNoteStats(99901)).rejects.toThrow("NEED_CONNECT");
  });

  it("标记为 disconnected 时直接跳过冷启动返回 false / NEED_CONNECT", async () => {
    const userDir = getUserProfilePath(99902);
    mkdirSync(userDir, { recursive: true });
    writeFileSync(path.join(userDir, ".creator-auth-state"), "disconnected", "utf8");

    expect(await checkCreatorLoginStatus(99902)).toBe(false);
    await expect(collectMyNoteStats(99902)).rejects.toThrow("NEED_CONNECT");
  });
});

describe("AutoSyncCard 与 QR 提取防护契约", () => {
  it("未连接态提供「扫码连接小红书号」，仅已连接态展示「立即同步」", () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
    const src = readFileSync(path.join(root, "src/ui/AutoSyncCard.tsx"), "utf8");
    expect(src).toContain("扫码连接小红书号");
    expect(src).toContain('connStatus === "connected"');
    expect(src).toContain("立即同步");
    // 必须显式校验 qr.connected，不能因 qrCode 为空就误判已连接并触发同步
    expect(src).toContain("if (qr.connected)");
  });

  it("getCreatorLoginQr 不得降级整页截图且不得把游客 a1 Cookie 当已登录", () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
    const collectorSrc = readFileSync(path.join(root, "server/creatorCollector.ts"), "utf8");
    expect(collectorSrc).not.toContain("page.screenshot(");
    expect(collectorSrc).not.toContain("loginCard.screenshot(");
    expect(collectorSrc).not.toContain('"a1"');
    expect(collectorSrc).toContain("CREATOR_LOGIN");
  });
});

describe("parseApiNotesPayload 正文与标签提取", () => {
  it("从 data.notes 提取 desc 与话题标签并清理 [话题]# 标记", () => {
    const parsed = parseApiNotesPayload({
      code: 0,
      data: {
        notes: [
          {
            id: "645a11112222333344445555",
            display_title: "做爆款笔记，不用自己写",
            desc: "第一段正文内容。\n第二段干货 #爆款文案[话题]# #小红书运营[话题]#",
            tag_list: [{ name: "自媒体" }],
            view_count: 1200,
            likes: 45,
            collected_count: 20,
            comments_count: 5,
            share_count: 3,
          },
        ],
      },
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe("做爆款笔记，不用自己写");
    expect(parsed[0].bodyText).toBe("第一段正文内容。\n第二段干货 #爆款文案 #小红书运营");
    expect(parsed[0].tags).toEqual(["自媒体", "爆款文案", "小红书运营"]);
  });

  it("支持 data.note_infos 与 note_desc/content 备选字段", () => {
    const parsed = parseApiNotesPayload({
      data: {
        note_infos: [
          {
            note_id: "645a11112222333344446666",
            title: "复盘测试",
            note_desc: "这里是完整正文 #干货分享",
            read_count: "1.2万",
          },
        ],
      },
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].bodyText).toBe("这里是完整正文 #干货分享");
    expect(parsed[0].tags).toEqual(["干货分享"]);
    expect(parsed[0].views).toBe(12000);
  });

  it("normalizeBodyAndTags 空正文返回空串与空标签", () => {
    expect(normalizeBodyAndTags("   ", [])).toEqual({ bodyText: "", tags: [] });
  });
});
