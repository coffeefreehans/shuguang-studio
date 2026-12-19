import { afterAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const tempDir = mkdtempSync(path.join(tmpdir(), "xhs-insp-test-"));
process.env.XHS_PROFILE_PATH = path.join(tempDir, "xhs-profile");
process.env.REDNOTE_DB_PATH = path.join(tempDir, "test.db");

const {
  collectCreatorInspirations,
  parseActivityCenterPayload,
  parseInspirationTopicsPayload,
} = await import("../../server/creatorCollector");
const { listCreatorInspirations, replaceCreatorInspirations, upsertHotPost } = await import(
  "../../server/db"
);
const { buildInspirationsFromHotPosts, getHotPostInspirations } = await import(
  "../../server/hotPosts"
);

afterAll(() => {
  try {
    rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup errors
  }
});

describe("创作者中心官方灵感与活动解析", () => {
  it("parseInspirationTopicsPayload 能正确解析经典话题与示例笔记", () => {
    const items = parseInspirationTopicsPayload({
      code: 0,
      data: [
        {
          labelId: 101,
          labelName: "职场成长",
          selectTopics: [
            {
              title: "打工人自救指南",
              link: "https://www.xiaohongshu.com/topic?topic=65a1b2c3d4e5f67890123456",
              joinNum: "1.2万",
              viewNum: "350万",
              notes: [
                {
                  noteId: "65f111122223333444455551",
                  title: "工作3年才懂的向上管理清单",
                  likes: 4200,
                  type: "normal",
                  images_list: [{ url: "https://example.com/1.jpg" }],
                },
                {
                  noteId: "65f111122223333444455552",
                  title: "拒绝内耗的5个沟通话术",
                  likes: "1.5万",
                  type: "video",
                },
              ],
            },
          ],
        },
      ],
    });

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe("topic-65a1b2c3d4e5f67890123456");
    expect(items[0].category).toBe("职场成长");
    expect(items[0].officialTag).toBe("#打工人自救指南");
    expect(items[0].sourceKind).toBe("topic");
    expect(items[0].joinNum).toBe(12000);
    expect(items[0].viewNum).toBe(3500000);
    expect(items[0].titleCandidates).toEqual([
      "工作3年才懂的向上管理清单",
      "拒绝内耗的5个沟通话术",
    ]);
    expect(items[0].sampleNotes).toHaveLength(2);
    expect(items[0].sampleNotes?.[1].likes).toBe(15000);
    expect(items[0].goal).toBe("清单");
    expect(items[0].sourceUrl).toBe("https://www.xiaohongshu.com/topic?topic=65a1b2c3d4e5f67890123456");
  });

  it("parseActivityCenterPayload 能正确解析活动中心激励与关联话题", () => {
    const items = parseActivityCenterPayload({
      code: 0,
      data: {
        activityList: [
          {
            activityId: 40915,
            pageId: "act-2026-winter",
            activityName: "冬日变美计划征集",
            activityReward: "百亿流量曝光扶持 + 精选现金激励",
            startTime: 1796000000000,
            endTime: 1798500000000,
            pcPostLink: "https://creator.xiaohongshu.com/publish/publish?target=activity",
            topicInfos: [{ name: "冬日变美公式" }],
          },
        ],
      },
    });

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe("event-act-2026-winter");
    expect(items[0].category).toBe("官方活动");
    expect(items[0].officialTag).toBe("#冬日变美公式");
    expect(items[0].sourceKind).toBe("activity");
    expect(items[0].buff).toContain("百亿流量曝光扶持");
    expect(items[0].heatIndex).toBe(96);
    expect(items[0].recommendedTags).toContain("#冬日变美公式");
    expect(items[0].sourceUrl).toBe("https://creator.xiaohongshu.com/publish/publish?target=activity");
  });

  it("未连接用户调用 collectCreatorInspirations 直接抛出 NEED_CONNECT", async () => {
    await expect(collectCreatorInspirations(99908)).rejects.toThrow("NEED_CONNECT");
  });

  it("creator_inspirations 支持数据库替换写入与读取", () => {
    const parsed = parseActivityCenterPayload({
      activityList: [
        {
          pageId: "p1",
          activityName: "测试征集活动",
          activityReward: "流量扶持",
          topicInfos: [{ name: "测试话题" }],
        },
      ],
    });
    const ts = replaceCreatorInspirations(42, parsed);
    expect(ts).toBeGreaterThan(0);

    const loaded = listCreatorInspirations(42);
    expect(loaded.items).toHaveLength(1);
    expect(loaded.items[0].officialTag).toBe("#测试话题");
    expect(loaded.updatedAt).toBe(ts);
  });

  it("buildInspirationsFromHotPosts 与 getHotPostInspirations 免扫码从热榜提炼话题", () => {
    const mockRows = [
      {
        noteId: "65a000000000000000000001",
        category: "beauty",
        title: "早C晚A精简护肤清单！敏感肌亲测不踩雷",
        authorId: "u1",
        authorName: "博主A",
        authorAvatar: "",
        coverUrl: "",
        noteType: "normal",
        likeCount: 18500,
        favoriteCount: 6200,
        commentCount: 340,
        shareCount: 120,
        xsecToken: "",
        sourceUrl: "https://www.xiaohongshu.com/explore/65a000000000000000000001",
        heatScore: 29060,
        firstSeenAt: Date.now(),
        lastSeenAt: Date.now(),
      },
      {
        noteId: "65a000000000000000000002",
        category: "fashion",
        title: "#秋日松弛感穿搭 梨形身材显瘦5斤公式",
        authorId: "u2",
        authorName: "博主B",
        authorAvatar: "",
        coverUrl: "",
        noteType: "normal",
        likeCount: 9200,
        favoriteCount: 3100,
        commentCount: 150,
        shareCount: 80,
        xsecToken: "",
        sourceUrl: "https://www.xiaohongshu.com/explore/65a000000000000000000002",
        heatScore: 14460,
        firstSeenAt: Date.now(),
        lastSeenAt: Date.now(),
      },
    ];

    const built = buildInspirationsFromHotPosts(mockRows);
    expect(built).toHaveLength(2);
    expect(built[0].category).toBe("美妆个护");
    expect(built[0].sourceKind).toBe("hotposts");
    expect(built[0].goal).toBe("清单");
    expect(built[0].sampleNotes).toHaveLength(1);
    expect(built[1].officialTag).toBe("#秋日松弛感穿搭");

    for (const r of mockRows) upsertHotPost(r);
    const fromDb = getHotPostInspirations();
    expect(fromDb.items.length).toBeGreaterThanOrEqual(2);
  });
});
