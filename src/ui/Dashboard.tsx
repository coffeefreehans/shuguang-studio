import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileEdit,
  FileText,
  Flame,
  PackageCheck,
  Send,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { getActiveProfile, useStore } from "../store/store";
import { getQuota, quotaRemaining } from "../domain/entitlements";
import { STATUS_LABELS } from "../domain/types";
import type { Page } from "./ui";
import { EmptyState, formatTime, StatCard } from "./ui";
import { CreditsRuleModal } from "./CreditsRuleModal";

export function Dashboard({
  onNavigate,
  onUpgrade,
  onOpenNote,
}: {
  onNavigate: (p: Page) => void;
  onUpgrade: () => void;
  /** 点击「最近内容」条目：跳转内容库并打开该笔记编辑 */
  onOpenNote: (noteId: string) => void;
}) {
  const { state } = useStore();
  const { notes, plan, generateCount, packages } = state;
  const profile = getActiveProfile(state);
  const [showCreditsModal, setShowCreditsModal] = useState(false);

  const count = (s: string) => notes.filter((n) => n.status === s).length;
  const draft = count("draft");
  const ready = count("ready");
  const published = count("published");
  const reviewing = count("reviewing");

  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 11
      ? "早上好"
      : hour < 14
        ? "中午好"
        : hour < 18
          ? "下午好"
          : "晚上好";

  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const todayQueue = notes
    .filter(
      (n) =>
        packages[n.id] &&
        packages[n.id].status === "pending" &&
        (packages[n.id].scheduledAt ?? "").startsWith(today),
    )
    .sort((a, b) =>
      (packages[a.id].scheduledAt ?? "").localeCompare(
        packages[b.id].scheduledAt ?? "",
      ),
    );

  const used = generateCount;
  const quota = getQuota(plan, "content.generate");
  const remaining = quotaRemaining(plan, "content.generate", used);
  const quotaPercent = Math.min(100, Math.round((used / Math.max(1, quota)) * 100));

  return (
    <div className="dashboard-wrapper">
      {/* 1. 顶部创作者 Hero 问候与账号身份卡 */}
      <div className="dashboard-hero">
        <div className="dashboard-hero-content">
          <div className="dashboard-hero-badge">
            <span className="badge-dot" />
            <span>薯光 · 小红书全链路运营智能台</span>
          </div>
          <h1 className="dashboard-hero-title">
            {greeting}，{profile.accountName || "创作者"}
          </h1>
          <p className="dashboard-hero-desc">
            赛道聚焦「<strong className="text-highlight">{profile.contentTrack}</strong>」· 目标人群「{profile.targetAudience || "精准目标受众"}」—— 涵盖起号定位、爆文生成到自动发布与复盘全链路闭环。
          </p>
        </div>
        <div className="dashboard-hero-actions">
          <button className="btn btn-primary btn-hero" onClick={() => onNavigate("generate")}>
            <Sparkles size={17} aria-hidden />
            <span>开始创作</span>
          </button>
          <button className="btn btn-hero-secondary" onClick={() => onNavigate("publish")}>
            <Calendar size={16} aria-hidden />
            <span>发布排期</span>
          </button>
        </div>
      </div>

      {/* 2. 核心资产数据指标卡 (4 列) */}
      <div className="grid grid-4 mt20">
        <StatCard
          label="草稿箱"
          value={draft}
          sub="灵感草稿随时提炼"
          icon={<FileEdit size={18} />}
          colorVariant="indigo"
          onClick={() => onNavigate("library")}
        />
        <StatCard
          label="待发布"
          value={ready}
          sub="已具备发布物料包"
          icon={<Clock size={18} />}
          colorVariant="amber"
          onClick={() => onNavigate("publish")}
        />
        <StatCard
          label="已发布"
          value={published}
          sub="内容已同步小红书"
          icon={<CheckCircle2 size={18} />}
          colorVariant="emerald"
          onClick={() => onNavigate("review")}
        />
        <StatCard
          label="复盘中"
          value={reviewing}
          sub="沉淀互动与播放数据"
          icon={<TrendingUp size={18} />}
          colorVariant="coral"
          onClick={() => onNavigate("review")}
        />
      </div>

      {/* 3. 现代化工作台双栏布局 (左 1.55fr / 右 1fr) */}
      <div className="dashboard-layout mt20">
        {/* 左侧主工作流列 */}
        <div className="dashboard-main-col">
          {/* 今日待发排期卡片 */}
          <div className="card card-pad">
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <h2 className="card-title mb0">今日待发排期</h2>
                <span className="badge badge-blue">{todayQueue.length} 篇</span>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => onNavigate("publish")}>
                发布中心 <ArrowRight size={14} aria-hidden />
              </button>
            </div>

            {todayQueue.length > 0 ? (
              <div className="list mt14">
                {todayQueue.map((n) => {
                  const timeStr = (packages[n.id].scheduledAt ?? "").slice(11, 16) || "今日待发";
                  return (
                    <div className="pending-schedule-item" key={n.id}>
                      <div className="pending-schedule-time">
                        <Clock size={14} aria-hidden />
                        <span>{timeStr}</span>
                      </div>
                      <div className="pending-schedule-info">
                        <div className="pending-schedule-title">{n.selectedTitle || n.topicTitle}</div>
                        <div className="pending-schedule-meta">
                          {n.track} · {n.goal}
                        </div>
                      </div>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => onNavigate("publish")}
                      >
                        立即发布
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="schedule-empty-banner mt14">
                <div className="schedule-empty-text">
                  <Calendar size={18} className="schedule-empty-icon" aria-hidden />
                  <span>今天暂无定时排期任务，去工作台为近期选题安排发布时间吧。</span>
                </div>
                <button
                  className="btn btn-sm"
                  onClick={() => onNavigate("generate")}
                >
                  去排期
                </button>
              </div>
            )}
          </div>

          {/* 最近创作内容 */}
          <div className="card card-pad mt20">
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <h2 className="card-title mb0">最近创作</h2>
                <span className="badge">{notes.length} 篇</span>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => onNavigate("library")}>
                查看全部 <ChevronRight size={14} aria-hidden />
              </button>
            </div>

            {notes.length === 0 ? (
              <EmptyState
                icon={<FileText size={28} aria-hidden />}
                title="还没有任何内容"
                hint="从 AI 选题生成开始，一键产出你的第一篇高质量小红书笔记。"
                action={
                  <button className="btn btn-primary btn-sm" onClick={() => onNavigate("generate")}>
                    <Sparkles size={14} aria-hidden />
                    去生成第一篇
                  </button>
                }
              />
            ) : (
              <div className="recent-notes-feed mt14">
                {notes.slice(0, 5).map((n) => {
                  const statusCls =
                    n.status === "published"
                      ? "badge-green"
                      : n.status === "ready"
                        ? "badge-amber"
                        : n.status === "reviewing"
                          ? "badge-red"
                          : "";
                  return (
                    <div
                      className="recent-note-row"
                      key={n.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenNote(n.id)}
                      onKeyDown={(e) => e.key === "Enter" && onOpenNote(n.id)}
                      title="点击打开编辑此笔记"
                    >
                      <div className="recent-note-media">
                        {n.coverThumb ? (
                          <img src={n.coverThumb} alt="封面缩略图" className="recent-note-thumb" />
                        ) : (
                          <div className="recent-note-thumb-placeholder">
                            <FileText size={18} aria-hidden />
                          </div>
                        )}
                      </div>
                      <div className="recent-note-content">
                        <div className="recent-note-title">
                          {n.selectedTitle || n.topicTitle || "未命名草稿"}
                        </div>
                        <div className="recent-note-tags">
                          <span className={`badge ${statusCls}`}>
                            {STATUS_LABELS[n.status] || n.status}
                          </span>
                          <span className="badge">{n.track}</span>
                          {n.goal ? <span className="badge">{n.goal}</span> : null}
                          <span className="recent-note-time">{formatTime(n.updatedAt)}</span>
                        </div>
                      </div>
                      <div className="recent-note-arrow">
                        <ChevronRight size={18} aria-hidden />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 右侧边栏效率列 */}
        <div className="dashboard-side-col">
          {/* 本月额度监控 */}
          <div className="card card-pad quota-widget-card">
            <div className="row-between">
              <h2 className="card-title mb0">AI 智作算力积分</h2>
              <button
                className="badge badge-blue"
                onClick={() => setShowCreditsModal(true)}
                style={{ cursor: "pointer", border: "none" }}
                title="点击查看各功能消耗规则"
              >
                剩余 {remaining} 积分 · 规则 ↗
              </button>
            </div>
            <div className="quota-metric-row mt14">
              <div className="quota-big-num">
                <span className="quota-used">{used}</span>
                <span className="quota-slash">/</span>
                <span className="quota-total">{quota} 积分</span>
              </div>
              <span className="quota-pct-pill">已用 {quotaPercent}%</span>
            </div>

            <div className="quota-progress-track mt10">
              <div
                className="quota-progress-fill"
                style={{ width: `${quotaPercent}%`, background: "var(--accent)" }}
              />
            </div>

            <div className="quota-meta-foot mt10">
              <span>每月重置周期</span>
              <button
                className="btn btn-link"
                onClick={() => setShowCreditsModal(true)}
                style={{ padding: 0, fontSize: 12, textDecoration: "underline" }}
              >
                查看各功能消耗明细
              </button>
            </div>
          </div>

          {/* 创作利器与灵感库快捷通道 (2x2 Grid) */}
          <div className="card card-pad mt20">
            <h2 className="card-title mb12">智能矩阵快捷通道</h2>
            <div className="shortcut-grid">
              <button className="shortcut-card" onClick={() => onNavigate("ranking")}>
                <div className="shortcut-icon-box shortcut-indigo">
                  <Flame size={18} aria-hidden />
                </div>
                <div className="shortcut-body">
                  <div className="shortcut-title">全网热榜</div>
                  <div className="shortcut-desc">爆文热度追踪</div>
                </div>
              </button>

              <button className="shortcut-card" onClick={() => onNavigate("cases")}>
                <div className="shortcut-icon-box shortcut-amber">
                  <BookOpen size={18} aria-hidden />
                </div>
                <div className="shortcut-body">
                  <div className="shortcut-title">爆款案例</div>
                  <div className="shortcut-desc">拆解对标模板</div>
                </div>
              </button>

              <button className="shortcut-card" onClick={() => onNavigate("publish")}>
                <div className="shortcut-icon-box shortcut-emerald">
                  <PackageCheck size={18} aria-hidden />
                </div>
                <div className="shortcut-body">
                  <div className="shortcut-title">发布中心</div>
                  <div className="shortcut-desc">一键打包唤起</div>
                </div>
              </button>

              <button className="shortcut-card" onClick={() => onNavigate("review")}>
                <div className="shortcut-icon-box shortcut-indigo">
                  <Send size={18} aria-hidden />
                </div>
                <div className="shortcut-body">
                  <div className="shortcut-title">数据复盘</div>
                  <div className="shortcut-desc">互动与爆款复盘</div>
                </div>
              </button>
            </div>
          </div>

          {/* 专属赋能卡片 */}
          <div className="pro-feature-card mt20">
            <div className="pro-feature-badge">
              <Zap size={14} aria-hidden />
              <span>Pro 专业算力赋能</span>
            </div>
            <h3 className="pro-feature-title">解锁 AI 批量创作与深度复盘</h3>
            <p className="pro-feature-desc">
              专享官方大模型高并发算力通道，支持一键批量生成选题成稿、作品全景数据复盘与改写建议。
            </p>
            <button className="btn btn-sm btn-primary mt10" onClick={onUpgrade}>
              查看套餐特权
            </button>
          </div>
        </div>
      </div>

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
