import { describe, expect, it } from "vitest";
import { interactionCount, summarize } from "../domain/metrics";
import type { PerformanceRecord } from "../domain/types";

function record(over: Partial<PerformanceRecord>): PerformanceRecord {
  return {
    id: "1",
    noteId: "n1",
    viewCount: 100,
    likeCount: 10,
    favoriteCount: 5,
    commentCount: 2,
    shareCount: 1,
    followerGrowth: 0,
    note: "",
    recordedAt: 0,
    ...over,
  };
}

describe("metrics", () => {
  it("interactionCount sums four signals", () => {
    expect(interactionCount(record({}))).toBe(18);
  });

  it("summarize computes rates and nulls for missing views", () => {
    const s = summarize([
      record({ viewCount: 100, likeCount: 10, favoriteCount: 5 }),
      record({ id: "2", viewCount: 100, likeCount: 10, favoriteCount: 5 }),
    ]);
    expect(s.viewCount).toBe(200);
    expect(s.likeRate).toBeCloseTo(0.1);
    expect(s.favoriteRate).toBeCloseTo(0.05);
    expect(s.favoriteSaveRatio).toBeCloseTo(0.5);
  });

  it("rate is null when no views", () => {
    const s = summarize([record({ viewCount: 0 })]);
    expect(s.likeRate).toBeNull();
  });
});
