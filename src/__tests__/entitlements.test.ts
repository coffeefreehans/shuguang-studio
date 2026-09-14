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
    expect(getQuota("free", "content.generate")).toBe(20);
    expect(getQuota("pro", "content.generate")).toBe(100);
    expect(getQuota("team", "content.generate")).toBe(500);
  });

  it("quotaRemaining clamps at zero", () => {
    expect(quotaRemaining("free", "content.generate", 99)).toBe(0);
    expect(quotaRemaining("pro", "content.generate", 30)).toBe(70);
  });

  it("free is limited to one account", () => {
    expect(getQuota("free", "account.count")).toBe(1);
  });
});
