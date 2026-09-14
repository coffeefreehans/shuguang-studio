/**
 * 云端同步往返：发布形态（mode）与封面/排版缩略图不得在 push/pull 中丢失；
 * 旧库（无新列）经 ALTER 平滑迁移后同样可用。
 */
import { afterAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
  DatabaseSync: typeof import("node:sqlite").DatabaseSync;
};

const dir = mkdtempSync(path.join(tmpdir(), "rednote-sync-"));
const dbPath = path.join(dir, "sync-test.db");
process.env.REDNOTE_DB_PATH = dbPath;

// 预建旧版 schema（无 mode / 缩略图列），验证 ALTER 平滑迁移
const raw = new DatabaseSync(dbPath);
raw.exec(`
  CREATE TABLE user_packages (
    note_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    scheduled_at TEXT,
    published_at INTEGER,
    publish_link TEXT NOT NULL DEFAULT '',
    checklist_json TEXT NOT NULL DEFAULT '[]',
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, note_id)
  );
`);
raw.close();

const { createUser, getUserCloudData, saveUserCloudData } = await import(
  "../../server/db"
);

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // Windows 下 sqlite 句柄可能未即时释放，残留文件交由系统临时目录清理
  }
});

describe("用户数据云端同步", () => {
  it("发布形态与缩略图 push 后 pull 不丢失（含旧库迁移）", () => {
    const user = createUser("sync@test.local", "hash", "salt");

    saveUserCloudData(user.id, {
      notes: [
        {
          id: "n1",
          track: "美妆个护",
          goal: "种草",
          topicTitle: "选题",
          selectedTitle: "标题",
          bodyText: "正文",
          tags: ["a"],
          labels: ["b"],
          coverThumb: "data:image/jpeg;base64,cover",
          layoutThumbs: ["data:image/jpeg;base64,p1", "data:image/jpeg;base64,p2"],
          coverText: "封面文案",
          commentGuide: "",
          status: "draft",
          createdAt: 1,
          updatedAt: 2,
        } as never,
      ],
      packages: {
        n1: {
          noteId: "n1",
          status: "pending",
          mode: "images",
          scheduledAt: null,
          publishedAt: null,
          publishLink: "",
          checklist: [{ id: "images-ready", label: "x", done: false }],
        },
      },
    });

    const data = getUserCloudData(user.id);
    expect(data.notes[0].coverThumb).toBe("data:image/jpeg;base64,cover");
    expect(data.notes[0].layoutThumbs).toEqual([
      "data:image/jpeg;base64,p1",
      "data:image/jpeg;base64,p2",
    ]);
    // 客户端时间戳原样往返，不被服务端写入时间覆盖（否则云端合并会误判新旧）
    expect(data.notes[0].createdAt).toBe(1);
    expect(data.notes[0].updatedAt).toBe(2);
    expect(data.packages.n1.mode).toBe("images");
  });

  it("非法/缺失的 mode 落库后按缺省处理（不回传脏值）", () => {
    const user = createUser("sync2@test.local", "hash", "salt");
    saveUserCloudData(user.id, {
      packages: {
        n2: {
          noteId: "n2",
          status: "pending",
          mode: "broken-value" as never,
          scheduledAt: null,
          publishedAt: null,
          publishLink: "",
          checklist: [],
        },
      },
    });
    const data = getUserCloudData(user.id);
    expect(data.packages.n2.mode).toBeUndefined();
  });
});
