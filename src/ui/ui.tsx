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
  | "inspiration"
  | "team"
  | "publish"
  | "review"
  | "wiki"
  | "safety"
  | "settings";

export interface PageMeta {
  title: string;
}

export const PAGE_TITLES: Record<Page, string> = {
  dashboard: "首页",
  generate: "工坊矩阵",
  library: "内容库",
  ranking: "全网热榜监控",
  cases: "对标案例库",
  inspiration: "笔记灵感",
  team: "团队协作",
  publish: "发布排期中心",
  review: "数据看板",
  wiki: "创作百科",
  safety: "限流与风控指南",
  settings: "账号与设置",
};

export function StatCard({
  label,
  value,
  sub,
  icon,
  colorVariant = "default",
  onClick,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon?: ReactNode;
  colorVariant?: "default" | "indigo" | "amber" | "emerald" | "coral";
  onClick?: () => void;
}) {
  return (
    <motion.div
      className={`card stat stat-${colorVariant} ${onClick ? "stat-clickable" : ""}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="stat-header">
        <div className="stat-label">{label}</div>
        {icon ? <div className={`stat-icon-box stat-icon-${colorVariant}`}>{icon}</div> : null}
      </div>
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
