import { describe, expect, it } from "vitest";
import {
  calculateHeatScore,
  normalizeXhsFeed,
  parseXhsCount,
} from "../../server/xiaohongshu";

describe("小红书排行榜采集", () => {
  it("解析平台缩写计数", () => {
    expect(parseXhsCount("1.2万")).toBe(12_000);
    expect(parseXhsCount("3.5w")).toBe(35_000);
    expect(parseXhsCount("1,234")).toBe(1_234);
    expect(parseXhsCount("--")).toBe(0);
  });

  it("按照公开权重计算综合热度", () => {
    expect(calculateHeatScore(100, 20, 10, 5)).toBe(170);
  });

  it("把真实搜索卡片转换为榜单记录", () => {
    const result = normalizeXhsFeed(
      {
        id: "note-1",
        modelType: "note",
        xsecToken: "token-1",
        noteCard: {
          type: "normal",
          displayTitle: "真实笔记标题",
          user: {
            userId: "user-1",
            nickname: "作者",
            avatar: "https://example.com/avatar.jpg",
          },
          cover: {
            urlDefault: "https://example.com/cover.jpg",
          },
          interactInfo: {
            likedCount: "1.2万",
            collectedCount: "3000",
            commentCount: "200",
            sharedCount: "100",
          },
        },
      },
      "beauty",
    );

    expect(result).toMatchObject({
      noteId: "note-1",
      category: "beauty",
      title: "真实笔记标题",
      authorName: "作者",
      coverUrl: "https://example.com/cover.jpg",
      likeCount: 12_000,
      favoriteCount: 3_000,
      commentCount: 200,
      shareCount: 100,
      heatScore: 17_300,
    });
    expect(result?.sourceUrl).toContain("xsec_token=token-1");
  });

  it("过滤直播和无标题条目", () => {
    expect(
      normalizeXhsFeed(
        { id: "live-1", modelType: "live_v2", noteCard: {} },
        "beauty",
      ),
    ).toBeNull();
    expect(
      normalizeXhsFeed(
        { id: "note-2", modelType: "note", noteCard: {} },
        "beauty",
      ),
    ).toBeNull();
  });
});
