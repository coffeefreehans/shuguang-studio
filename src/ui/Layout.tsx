import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  Library,
  Send,
  Settings,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { Plan } from "../domain/types";
import { PLAN_LABELS } from "../domain/types";
import type { Page } from "./ui";
import { PAGE_TITLES } from "./ui";

const NAV: Array<{ page: Page; label: string; icon: typeof LayoutDashboard }> = [
  { page: "dashboard", label: "工作台", icon: LayoutDashboard },
  { page: "generate", label: "AI 工作台", icon: Sparkles },
  { page: "library", label: "内容库", icon: Library },
  { page: "publish", label: "发布中心", icon: Send },
  { page: "review", label: "数据复盘", icon: BarChart3 },
  { page: "ranking", label: "排行榜", icon: TrendingUp },
  { page: "cases", label: "案例库", icon: BookOpen },
  // 团队协作暂不开放入口：成员管理（移除/角色）未补全前先隐藏，代码保留
  // { page: "team", label: "团队协作", icon: Users },
];

interface LayoutProps {
  page: Page;
  onNavigate: (p: Page) => void;
  plan: Plan;
  onUpgrade: () => void;
  children: ReactNode;
}

export function Layout({
  page,
  onNavigate,
  plan,
  onUpgrade,
  children,
}: LayoutProps) {
  return (
    <div className="app">
      <aside className="sidebar" aria-label="主导航">
        <div className="brand">
          <div className="brand-mark">薯</div>
          <div>
            <div className="brand-name">薯光</div>
            <div className="brand-sub">小红书 AI 运营台</div>
          </div>
        </div>

        {NAV.map(
          (item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.page}
                className={`nav-item ${page === item.page ? "active" : ""}`}
                onClick={() => onNavigate(item.page)}
                aria-current={page === item.page ? "page" : undefined}
                style={{ position: "relative" }}
              >
                {page === item.page && (
                  <motion.span
                    layoutId="nav-active"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: "var(--radius-sm)",
                      background: "var(--accent-soft)",
                    }}
                  />
                )}
                <Icon size={18} aria-hidden style={{ position: "relative" }} />
                <span style={{ position: "relative" }}>{item.label}</span>
              </button>
            );
          },
        )}

        <button
          className={`nav-item ${page === "settings" ? "active" : ""}`}
          onClick={() => onNavigate("settings")}
          aria-current={page === "settings" ? "page" : undefined}
        >
          <Settings size={18} aria-hidden />
          账号设置
        </button>

        <div className="sidebar-foot">
          <div className="plan-card">
            <div className="plan-name">{PLAN_LABELS[plan]}</div>
            <div className="plan-hint">当前套餐</div>
          </div>
          <button className="btn btn-primary btn-block" onClick={onUpgrade}>
            升级套餐
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <span className="topbar-title">{PAGE_TITLES[page]}</span>
          <div className="topbar-right">
            <span className="badge badge-red">{PLAN_LABELS[plan]}</span>
          </div>
        </header>
        <main className="content">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <nav className="bottom-nav" aria-label="移动端导航">
        <div className="bottom-nav-inner">
          {NAV.slice(0, 5).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.page}
                className={`bottom-nav-item ${page === item.page ? "active" : ""}`}
                onClick={() => onNavigate(item.page)}
                aria-current={page === item.page ? "page" : undefined}
              >
                <Icon size={20} aria-hidden />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
