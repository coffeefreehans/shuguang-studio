import { describe, expect, it } from "vitest";
import {
  getQuota,
  hasCapability,
  quotaRemaining,
} from "../domain/entitlements";

describe("entitlements", () => {
  it("free has no pro capabilities", () => {
    expect(hasCapability("free", "content.batch")).toBe(false);
    expect(hasCapability("free", "publish.queue")).toBe(false);
    expect(hasCapability("free", "review.advanced")).toBe(false);
    expect(hasCapability("free", "team.workspace")).toBe(false);
  });

  it("pro unlocks batch/queue/advanced but not team", () => {
    expect(hasCapability("pro", "content.batch")).toBe(true);
    expect(hasCapability("pro", "publish.queue")).toBe(true);
    expect(hasCapability("pro", "review.advanced")).toBe(true);
    expect(hasCapability("pro", "team.workspace")).toBe(false);
  });

  it("team unlocks team workspace", () => {
    expect(hasCapability("team", "team.workspace")).toBe(true);
  });

  it("quotas are monotonic by tier", () => {
    expect(getQuota("free", "content.generate")).toBe(100);
    expect(getQuota("pro", "content.generate")).toBe(1000);
    expect(getQuota("team", "content.generate")).toBe(6000);
  });

  it("quotaRemaining clamps at zero", () => {
    expect(quotaRemaining("free", "content.generate", 150)).toBe(0);
    expect(quotaRemaining("pro", "content.generate", 300)).toBe(700);
  });

  it("free is limited to one account", () => {
    expect(getQuota("free", "account.count")).toBe(1);
  });

  it("supports custom quota override for content.generate", () => {
    expect(getQuota("pro", "content.generate", 100000)).toBe(100000);
    expect(getQuota("pro", "content.generate", null)).toBe(1000);
    expect(getQuota("pro", "account.count", 100000)).toBe(10);
    expect(quotaRemaining("pro", "content.generate", 20, 100000)).toBe(99980);
  });
});
