import type { Plan } from "./types";

/**
 * 权益模型：能力（capability）与额度（quota）集中登记。
 * 客户端读能力只用于渲染展示；真正的授权边界必须由服务端 authorize() 执行。
 * 本 MVP 无后端，此处的纯函数即为唯一授权来源，供 UI 与后续服务端共用。
 */

export type Capability =
  | "account.multiple"
  | "content.batch"
  | "publish.queue"
  | "review.advanced"
  | "team.workspace";

const CAPABILITY_TIERS: Record<Capability, Plan[]> = {
  "account.multiple": ["pro", "team"],
  "content.batch": ["pro", "team"],
  "publish.queue": ["pro", "team"],
  "review.advanced": ["pro", "team"],
  "team.workspace": ["team"],
};

export const CAPABILITY_LABELS: Record<Capability, string> = {
  "account.multiple": "多账号档案",
  "content.batch": "批量生成",
  "publish.queue": "发布队列与排期",
  "review.advanced": "高级复盘建议",
  "team.workspace": "团队协作",
};

export function hasCapability(plan: Plan, cap: Capability): boolean {
  return CAPABILITY_TIERS[cap].includes(plan);
}

export type Quota = "content.generate" | "account.count";

const QUOTA_TIERS: Record<Quota, Record<Plan, number>> = {
  "content.generate": { free: 100, pro: 1000, team: 6000 },
  "account.count": { free: 1, pro: 10, team: 50 },
};

export function getQuota(
  plan: Plan,
  q: Quota,
  customQuota?: number | null,
): number {
  if (
    q === "content.generate" &&
    customQuota !== undefined &&
    customQuota !== null &&
    Number.isFinite(customQuota) &&
    customQuota >= 0
  ) {
    return customQuota;
  }
  return QUOTA_TIERS[q][plan];
}

export function quotaRemaining(
  plan: Plan,
  q: Quota,
  used: number,
  customQuota?: number | null,
): number {
  return Math.max(
    0,
    Math.round((getQuota(plan, q, customQuota) - used) * 10) / 10,
  );
}
