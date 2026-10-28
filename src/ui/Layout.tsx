import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  LayoutDashboard,
  Library,
  Lightbulb,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import type { Plan } from "../domain/types";
import { PLAN_LABELS } from "../domain/types";
import { getQuota, quotaRemaining } from "../domain/entitlements";
import { getActiveProfile, useStore } from "../store/store";
import { BrandLogo } from "./BrandLogo";
import { CreditsRuleModal } from "./CreditsRuleModal";
import type { Page } from "./ui";
import { PAGE_TITLES } from "./ui";

interface SubNavItem {
  id: string;
  label: string;
}

interface NavItemDef {
  page: Page;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: string;
  subItems?: SubNavItem[];
}

interface NavGroup {
  label: string;
  items: NavItemDef[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "核心矩阵",
    items: [
      { page: "dashboard", label: "概览首页", icon: LayoutDashboard },
      { page: "generate", label: "运营工坊", icon: Sparkles },
    ],
  },
  {
    label: "内容运营",
    items: [
      { page: "library", label: "内容资产库", icon: Library },
      { page: "publish", label: "发布排期中心", icon: Send },
      {
        page: "review",
        label: "数据看板",
        icon: BarChart3,
        subItems: [
          { id: "overview", label: "账号概览" },
          { id: "content", label: "内容分析" },
          { id: "audience", label: "粉丝数据" },
        ],
      },
    ],
  },
  {
    label: "爆款情报",
    items: [
      { page: "inspiration", label: "笔记灵感", icon: Lightbulb, badge: "推流" },
      { page: "ranking", label: "全网热榜监控", icon: TrendingUp },
      { page: "cases", label: "对标案例库", icon: BookOpen },
    ],
  },
  {
    label: "服务与安全",
    items: [
      { page: "wiki", label: "创作百科", icon: ShieldCheck, badge: "合规" },
    ],
  },
];

interface LayoutProps {
  page: Page;
  onNavigate: (p: Page) => void;
  subTab?: string;
  onNavigateSubTab?: (p: Page, subTab: string) => void;
  plan: Plan;
  onUpgrade: () => void;
  onReturnPortal?: () => void;
  children: ReactNode;
}

export function Layout({
  page,
  onNavigate,
  subTab,
  onNavigateSubTab,
  plan,
  onUpgrade,
  onReturnPortal,
  children,
}: LayoutProps) {
  const { state } = useStore();
  const profile = getActiveProfile(state);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showCreditsModal, setShowCreditsModal] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("xhs_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [createMenuOpen, setCreateMenuOpen] = useState(false);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("xhs_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  const isCustomKey = state.llmConfig.provider === "openai";
  const used = state.generateCount;
  const quota = getQuota(plan, "content.generate");
  const remaining = quotaRemaining(plan, "content.generate", used);
  const quotaPercent = Math.min(100, Math.round((used / Math.max(1, quota)) * 100));

  return (
    <div className={`app ${isCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className={`sidebar ${isCollapsed ? "collapsed" : ""}`} aria-label="主导航">
        <div
          className="brand"
          onClick={onReturnPortal}
          style={{ cursor: onReturnPortal ? "pointer" : "default" }}
          title={onReturnPortal ? "点击返回官网首页" : undefined}
        >
          <BrandLogo size={36} className="brand-logo-wrap" />
          {!isCollapsed && (
            <div>
              <div className="brand-name">薯光</div>
              <div className="brand-sub">AI 运营控制台</div>
            </div>
          )}
        </div>

        {/* 顶部醒目红色主操作按钮：[＋ 立即创作 ∨] */}
        <div className="sidebar-action-wrap">
          <button
            className={`sidebar-create-btn ${isCollapsed ? "collapsed" : ""}`}
            onClick={() => setCreateMenuOpen(!createMenuOpen)}
            title="＋ 立即创作：快捷发起 AI 创作与排查"
            aria-expanded={createMenuOpen}
          >
            <Sparkles size={16} aria-hidden />
            {!isCollapsed && <span>＋ 立即创作</span>}
            {!isCollapsed && <ChevronDown size={14} style={{ marginLeft: "auto", opacity: 0.8 }} />}
          </button>

          {createMenuOpen && (
            <div className="sidebar-create-dropdown">
              <div className="sidebar-dropdown-title">快捷创作通道</div>
              <button
                className="sidebar-dropdown-item"
                onClick={() => {
                  setCreateMenuOpen(false);
                  onNavigate("generate");
                }}
              >
                <FileText size={15} style={{ color: "#ff2442", flexShrink: 0 }} />
                <div>
                  <div className="strong" style={{ fontSize: 13 }}>AI 爆款成文</div>
                  <div className="muted" style={{ fontSize: 11 }}>一键生成万赞逻辑正文</div>
                </div>
              </button>
              <button
                className="sidebar-dropdown-item"
                onClick={() => {
                  setCreateMenuOpen(false);
                  onNavigate("inspiration");
                }}
              >
                <Lightbulb size={15} style={{ color: "#f59e0b", flexShrink: 0 }} />
                <div>
                  <div className="strong" style={{ fontSize: 13 }}>笔记灵感选题</div>
                  <div className="muted" style={{ fontSize: 11 }}>带官方推流扶持标签</div>
                </div>
              </button>
              <button
                className="sidebar-dropdown-item"
                onClick={() => {
                  setCreateMenuOpen(false);
                  onNavigate("wiki");
                }}
              >
                <ShieldCheck size={15} style={{ color: "#10b981", flexShrink: 0 }} />
                <div>
                  <div className="strong" style={{ fontSize: 13 }}>敏感词合规自查</div>
                  <div className="muted" style={{ fontSize: 11 }}>秒级排查违禁词与限流风险</div>
                </div>
              </button>
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, overflowY: "auto" }}>
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="nav-group">
              {!isCollapsed && <div className="nav-group-label">{group.label}</div>}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = page === item.page;
                return (
                  <div key={item.page}>
                    <button
                      className={`nav-item ${isActive ? "active" : ""}`}
                      onClick={() => onNavigate(item.page)}
                      aria-current={isActive ? "page" : undefined}
                      title={isCollapsed ? item.label : undefined}
                      style={{ position: "relative" }}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="nav-active"
                          transition={{ type: "spring", stiffness: 500, damping: 40 }}
                          style={{
                            position: "absolute",
                            inset: 0,
                            borderRadius: "9999px",
                            background: "#0b0f19",
                            zIndex: 0,
                          }}
                        />
                      )}
                      <Icon size={17} aria-hidden style={{ position: "relative", zIndex: 1, flexShrink: 0 }} />
                      {!isCollapsed && (
                        <span style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 6, flex: 1 }}>
                          {item.label}
                          {item.badge && (
                            <span
                              style={{
                                marginLeft: "auto",
                                fontSize: 10,
                                padding: "1px 5px",
                                borderRadius: 4,
                                background: item.badge === "推流" ? "#ff2442" : "#10b981",
                                color: "#fff",
                                fontWeight: 600,
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </span>
                      )}
                    </button>

                    {/* 二级菜单展开 */}
                    {item.subItems && !isCollapsed && isActive && (
                      <div className="nav-sub-list">
                        {item.subItems.map((sub) => {
                          const isSubActive = subTab === sub.id || (!subTab && sub.id === "overview");
                          return (
                            <button
                              key={sub.id}
                              className={`nav-sub-item ${isSubActive ? "active" : ""}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onNavigateSubTab) {
                                  onNavigateSubTab(item.page, sub.id);
                                } else {
                                  onNavigate(item.page);
                                }
                              }}
                            >
                              <span>{sub.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          <div className="nav-group" style={{ marginTop: "auto" }}>
            {!isCollapsed && <div className="nav-group-label">系统设置</div>}
            <button
              className={`nav-item ${page === "settings" ? "active" : ""}`}
              onClick={() => onNavigate("settings")}
              aria-current={page === "settings" ? "page" : undefined}
              title={isCollapsed ? "账号与算力设置" : undefined}
              style={{ position: "relative" }}
            >
              {page === "settings" && (
                <motion.span
                  layoutId="nav-active"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: "9999px",
                    background: "#0b0f19",
                    zIndex: 0,
                  }}
                />
              )}
              <Settings size={17} aria-hidden style={{ position: "relative", zIndex: 1, flexShrink: 0 }} />
              {!isCollapsed && <span style={{ position: "relative", zIndex: 1 }}>账号与算力设置</span>}
            </button>
          </div>
        </div>

        <div className="sidebar-foot" style={{ marginTop: 10 }}>
          {!isCollapsed && (
            <div
              className="plan-card"
              onClick={() => setShowCreditsModal(true)}
              style={{ cursor: "pointer" }}
              title="点击查看算力积分明细与消耗规则"
            >
              <div className="row-between" style={{ alignItems: "center" }}>
                <div className="plan-name">{PLAN_LABELS[plan]}</div>
                <span className="badge badge-amber" style={{ fontSize: 11, padding: "1px 6px" }}>
                  {isCustomKey ? "自建 Key" : `余 ${remaining} 积分`}
                </span>
              </div>
              <div className="plan-hint" style={{ marginTop: 4, fontSize: 11.5 }}>
                {isCustomKey ? "免扣平台积分直连" : `已用 ${used} / 上限 ${quota} 积分`}
              </div>
              {!isCustomKey && (
                <div className="quota-progress-track mt6" style={{ height: 4, background: "rgba(0,0,0,0.06)" }}>
                  <div
                    className="quota-progress-fill"
                    style={{ width: `${quotaPercent}%`, background: "var(--accent)" }}
                  />
                </div>
              )}
            </div>
          )}
          {!isCollapsed && (
            <button className="btn btn-primary btn-block" onClick={onUpgrade}>
              升级套餐
            </button>
          )}

          {/* 底部折叠切换按钮（小红书官方同款） */}
          <button
            className="sidebar-collapse-toggle"
            onClick={toggleCollapse}
            title={isCollapsed ? "展开侧边栏" : "收起侧边栏"}
          >
            {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            {!isCollapsed && <span>收起侧边栏</span>}
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left" style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {onReturnPortal && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={onReturnPortal}
                title="返回官网首页"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "5px 14px",
                  fontSize: 13,
                  fontWeight: 500,
                  borderRadius: 9999,
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  boxShadow: "var(--shadow-xs)",
                }}
              >
                <ArrowLeft size={14} />
                <span>官网首页</span>
              </button>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ color: "var(--text-3)", fontSize: 13 }}>运营工作台 /</span>
              <span className="topbar-title">{PAGE_TITLES[page]}</span>
            </div>
          </div>
          <div className="topbar-right">
            {/* 算力积分芯片 */}
            <button
              className="topbar-credits-btn"
              onClick={() => setShowCreditsModal(true)}
              title="点击查看当前算力积分与各功能消耗明细"
            >
              <Zap size={14} style={{ color: "#d97706" }} />
              <span>
                {isCustomKey ? "自建Key免扣" : `剩余 ${remaining} 积分`}
              </span>
              {!isCustomKey && (
                <span style={{ fontSize: 11, opacity: 0.75, fontWeight: 500 }}>
                  ({quota})
                </span>
              )}
            </button>

            <div className="topbar-status-chip" title="AI 创作运营引擎在线">
              <span className="badge-dot" style={{ background: "#10b981", boxShadow: "0 0 6px #10b981" }} />
              <span>AI 引擎在线</span>
            </div>

            <button
              className="topbar-theme-btn"
              onClick={() => setShowThemeModal(true)}
              title="切换界面皮肤与视觉主题"
              aria-label="换肤"
            >
              <Palette size={15} aria-hidden />
              <span>换肤</span>
            </button>

            <div
              className="topbar-profile-chip"
              onClick={() => onNavigate("settings")}
              role="button"
              tabIndex={0}
              title="点击进入账号设置"
            >
              <span className="topbar-avatar" style={{ background: "#0b0f19" }}>
                {profile?.accountName ? profile.accountName.slice(0, 1) : "创"}
              </span>
              <span className="topbar-name">{profile?.accountName || "创作者"}</span>
              <span className="topbar-track-tag">{profile?.contentTrack || "小红书"}</span>
            </div>
            <button
              className="topbar-plan-btn"
              onClick={onUpgrade}
              title="点击升级套餐"
            >
              <span className="badge badge-blue">{PLAN_LABELS[plan]}</span>
            </button>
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
          {FLAT_NAV.slice(0, 5).map((item) => {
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

      {showThemeModal && (
        <ThemeSelectorModal onClose={() => setShowThemeModal(false)} />
      )}
      {showCreditsModal && (
        <CreditsRuleModal
          onClose={() => setShowCreditsModal(false)}
          onUpgrade={onUpgrade}
          onOpenSettings={() => onNavigate("settings")}
        />
      )}
    </div>
  );
}

const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items);

interface ThemeItem {
  id: string;
  name: string;
  tag: string;
  desc: string;
  bg: string;
  surface: string;
  accent: string;
  isDark?: boolean;
}

const THEMES: ThemeItem[] = [
  {
    id: "neo",
    name: "极简纯白",
    tag: "官方推荐",
    desc: "现代极简纯白视觉：科技曜黑胶囊按钮与深电光蓝高光渐变。",
    bg: "#f8fafc",
    surface: "#ffffff",
    accent: "linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)",
  },
  {
    id: "dark",
    name: "曜石深黑",
    tag: "极客暗黑",
    desc: "深邃黑曜夜色，搭配冷蓝霓虹微光，专注沉浸创作与夜间复盘。",
    bg: "#0b0f19",
    surface: "#111827",
    accent: "linear-gradient(135deg, #0ea5e9 0%, #38bdf8 100%)",
    isDark: true,
  },
  {
    id: "cyber",
    name: "极客科技蓝",
    tag: "前沿极客",
    desc: "前沿冷调画布，搭配深靛蓝与青蓝科技双色渐变，高效通透。",
    bg: "#f4f7fc",
    surface: "#ffffff",
    accent: "linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)",
  },
  {
    id: "cream",
    name: "暖调杂志",
    tag: "人文生活",
    desc: "温润柔和暖调质感，优雅高级的杂志视觉画风。",
    bg: "#faf7f2",
    surface: "#ffffff",
    accent: "linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)",
  },
];

export function ThemeSelectorModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState(() => {
    return (
      document.documentElement.getAttribute("data-theme") ||
      localStorage.getItem("rednote_theme") ||
      "neo"
    );
  });

  function selectTheme(id: string) {
    setCurrent(id);
    document.documentElement.setAttribute("data-theme", id);
    localStorage.setItem("rednote_theme", id);
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="选择界面皮肤与视觉主题"
      onClick={onClose}
    >
      <div
        className="modal"
        style={{ maxWidth: 580 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <div className="row" style={{ gap: 8 }}>
            <Palette size={20} style={{ color: "var(--accent)" }} aria-hidden />
            <h2 className="modal-title mb0">界面皮肤与视觉主题</h2>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="关闭">
            <X size={18} aria-hidden />
          </button>
        </div>
        <p className="muted mt8" style={{ fontSize: 13 }}>
          选择你喜爱的视觉风格，系统将即刻响应并永久保存。
        </p>

        <div className="theme-modal-grid mt16">
          {THEMES.map((t) => {
            const active = current === t.id;
            return (
              <div
                key={t.id}
                className={`theme-card-option ${active ? "active" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => selectTheme(t.id)}
                onKeyDown={(e) => e.key === "Enter" && selectTheme(t.id)}
              >
                {active && (
                  <div className="theme-active-check" title="当前激活">
                    <Check size={12} aria-hidden />
                  </div>
                )}
                <div
                  className="theme-swatch"
                  style={{
                    background: t.bg,
                    border: `1px solid ${t.isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)"}`,
                  }}
                >
                  <div
                    className="theme-swatch-dot"
                    style={{ background: t.accent }}
                  />
                  <div
                    className="theme-swatch-bar"
                    style={{
                      background: t.surface,
                      border: `1px solid ${t.isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.06)"}`,
                    }}
                  />
                </div>
                <div className="row" style={{ alignItems: "center" }}>
                  <span className="theme-option-name">{t.name}</span>
                  <span className="theme-option-tag">{t.tag}</span>
                </div>
                <div className="theme-option-desc">{t.desc}</div>
              </div>
            );
          })}
        </div>

        <div className="row mt20" style={{ justifyContent: "flex-end" }}>
          <button className="btn btn-primary" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
