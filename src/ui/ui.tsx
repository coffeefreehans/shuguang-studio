import { motion } from "framer-motion";
import { CountUp } from "./motion";
import type { ReactNode } from "react";
import type { Plan } from "../domain/types";
import { PLAN_LABELS } from "../domain/types";

export type Page =
  | "dashboard"
  | "generate"
  | "library"
  | "ranking"
  | "cases"
  | "team"
  | "publish"
  | "review"
  | "settings";

export interface PageMeta {
  title: string;
}

export const PAGE_TITLES: Record<Page, string> = {
  dashboard: "工作台",
  generate: "AI 工作台",
  library: "内容库",
  ranking: "排行榜",
  cases: "案例库",
  team: "团队协作",
  publish: "发布中心",
  review: "数据复盘",
  settings: "账号设置",
};

export function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <motion.div
      className="card stat"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {typeof value === "number" ? <CountUp value={value} /> : value}
      </div>
      {sub ? <div className="stat-sub">{sub}</div> : null}
    </motion.div>
  );
}

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <div className="strong">{title}</div>
      {hint ? <div className="mt8 muted">{hint}</div> : null}
      {action ? <div className="mt12">{action}</div> : null}
    </div>
  );
}

export function PlanBadge({ plan }: { plan: Plan }) {
  return <span className="badge badge-red">{PLAN_LABELS[plan]}</span>;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
