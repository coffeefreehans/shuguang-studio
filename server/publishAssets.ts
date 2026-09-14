/**
 * 自动发布的图片资产存取：前端渲染出的 1080×1440 高清图按
 * 用户/笔记隔离存盘，自动发布时直接取用。
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const ASSET_ROOT =
  process.env.REDNOTE_ASSET_ROOT ||
  path.join(path.dirname(process.env.REDNOTE_DB_PATH || path.join(process.cwd(), "data", "rednote.db")), "publish-assets");

/** dataURL 前缀校验 + 解码（非法输入抛错）。 */
export function decodeImageDataUrl(dataUrl: string): Buffer {
  const m = /^data:image\/png;base64,(.+)$/.exec(dataUrl.trim());
  if (!m) throw new Error("图片格式无效（仅支持 png dataURL）");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length === 0) throw new Error("图片数据为空");
  if (buf.length > 5 * 1024 * 1024) throw new Error("单张图片超过 5MB 限制");
  return buf;
}

function noteDir(userId: number, noteId: string): string {
  const safe = noteId.replace(/[^0-9a-zA-Z_-]/g, "").slice(0, 64);
  if (!safe) throw new Error("笔记 ID 无效");
  return path.join(ASSET_ROOT, String(userId), safe);
}

/** 保存一套高清图（覆盖旧资产）；返回保存张数。 */
export function savePublishAssets(userId: number, noteId: string, dataUrls: string[]): number {
  const dir = noteDir(userId, noteId);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let saved = 0;
  for (const [i, dataUrl] of dataUrls.entries()) {
    writeFileSync(path.join(dir, `${i + 1}.png`), decodeImageDataUrl(dataUrl));
    saved += 1;
  }
  return saved;
}

/** 读取一套高清图（png Buffer 列表，按页序）；无资产返回空数组。 */
export function loadPublishAssets(userId: number, noteId: string): Buffer[] {
  const dir = noteDir(userId, noteId);
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith(".png"))
      .sort((a, b) => parseInt(a) - parseInt(b))
      .map((f) => readFileSync(path.join(dir, f)));
  } catch {
    return [];
  }
}

/** 删除一套资产（笔记删除时可调用）。 */
export function removePublishAssets(userId: number, noteId: string): void {
  try {
    rmSync(noteDir(userId, noteId), { recursive: true, force: true });
  } catch {
    // 不存在则忽略
  }
}
