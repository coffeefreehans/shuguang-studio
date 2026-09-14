import { describe, expect, it } from "vitest";
import {
  generateNote,
  generateTopics,
  DEFAULT_PROFILE,
} from "../domain/generator";
import type { AccountProfile } from "../domain/types";

const PROFILE: AccountProfile = {
  ...DEFAULT_PROFILE,
  accountName: "测试号",
  accountPosition: "平价护肤",
  targetAudience: "学生党",
  contentTrack: "美妆个护",
  productName: "保湿精华",
  productSellingPoints: "补水、清爽",
  writingStyle: "素人分享",
  conversionGoal: "种草",
};

describe("generator", () => {
  it("generateTopics is deterministic", () => {
    const a = generateTopics(PROFILE, "种草", 6);
    const b = generateTopics(PROFILE, "种草", 6);
    expect(a).toEqual(b);
    expect(a.length).toBe(6);
  });

  it("generateTopics fills product placeholder", () => {
    const topics = generateTopics(PROFILE, "教程", 10);
    expect(topics.every((t) => t.includes("保湿精华"))).toBe(true);
  });

  it("generateNote is deterministic for same topic", () => {
    const a = generateNote(PROFILE, "种草", "保湿精华值不值");
    const b = generateNote(PROFILE, "种草", "保湿精华值不值");
    expect(a).toEqual(b);
  });

  it("generateNote produces tags and body", () => {
    const n = generateNote(PROFILE, "种草", "保湿精华值不值");
    expect(n.bodyText.length).toBeGreaterThan(20);
    expect(n.tags.length).toBe(4);
    expect(n.titleOptions.length).toBeGreaterThan(0);
  });
});
