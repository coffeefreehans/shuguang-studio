/**
 * 发布资产存取测试：dataURL 校验、按用户/笔记隔离、读写往返。
 * 服务端自动发布依赖这套资产（高清图），对应 UI：编辑弹窗渲染保存后的自动上传。
 */
import { afterAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "rednote-assets-"));
process.env.REDNOTE_ASSET_ROOT = path.join(dir, "assets");

const { decodeImageDataUrl, loadPublishAssets, removePublishAssets, savePublishAssets } =
  await import("../../server/publishAssets");

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // Windows 句柄延迟释放：残留交由系统临时目录清理
  }
});

describe("发布资产存取", () => {
  it("合法 png dataURL 保存后按页序读回", () => {
    expect(savePublishAssets(1, "note-1", [PNG, PNG])).toBe(2);
    const loaded = loadPublishAssets(1, "note-1");
    expect(loaded).toHaveLength(2);
    expect(loaded[0].slice(1, 4).toString()).toBe("PNG");
  });

  it("不同用户/笔记互相隔离", () => {
    expect(loadPublishAssets(2, "note-1")).toHaveLength(0);
    expect(loadPublishAssets(1, "note-other")).toHaveLength(0);
  });

  it("非法 dataURL 保存时抛错", () => {
    expect(() => savePublishAssets(1, "note-2", ["data:text/html;base64,AAAA"])).toThrow();
    expect(() => savePublishAssets(1, "note-2", ["not-a-dataurl"])).toThrow();
  });

  it("覆盖保存替换旧资产；删除后读空", () => {
    expect(savePublishAssets(1, "note-1", [PNG])).toBe(1);
    expect(loadPublishAssets(1, "note-1")).toHaveLength(1);
    removePublishAssets(1, "note-1");
    expect(loadPublishAssets(1, "note-1")).toHaveLength(0);
  });

  it("decodeImageDataUrl 拒绝空数据", () => {
    expect(() => decodeImageDataUrl("data:image/png;base64,")).toThrow();
  });

  it("排版 12 页上限内全量保存不丢页（自动发布依赖完整页数）", () => {
    const twelve = Array.from({ length: 12 }, () => PNG); // 12 页为服务端渲染上限
    expect(savePublishAssets(9, "note-12p", twelve)).toBe(12);
    expect(loadPublishAssets(9, "note-12p")).toHaveLength(12);
  });
});
