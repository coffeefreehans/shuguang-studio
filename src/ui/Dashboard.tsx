import { FileText, PackageCheck, Send, Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../store/store";
import { getQuota, quotaRemaining } from "../domain/entitlements";
import { STATUS_LABELS } from "../domain/types";
import type { Page } from "./ui";
import { EmptyState, formatTime, StatCard } from "./ui";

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

  const count = (s: string) => notes.filter((n) => n.status === s).length;
  const draft = count("draft");
  const ready = count("ready");
  const published = count("published");
  const reviewing = count("reviewing");

  const now = new Date();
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

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">工作台</h1>
          <p className="page-desc">
            账号「{profile.accountName}」· 赛道「{profile.contentTrack}」——从选题、生成到发布复盘的日常入口。
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => onNavigate("generate")}>
          <Sparkles size={16} aria-hidden />
          打开 AI 工作台
        </button>
      </div>

            <div className="grid grid-4">
        <StatCard label="草稿" value={draft} />
        <StatCard label="待发布" value={ready} />
        <StatCard label="已发布" value={published} />
        <StatCard label="复盘中" value={reviewing} />
      </div>

      {todayQueue.length > 0 && (
        <div className="card card-pad mt16">
          <div className="row-between">
            <h2 className="card-title mb0">今天待发（{todayQueue.length}）</h2>
            <span className="badge badge-red">按排期</span>
          </div>
          <div className="list mt12">
            {todayQueue.map((n) => (
              <div className="list-item" key={n.id}>
                <div className="list-item-main">
                  <div className="list-item-title">{n.selectedTitle}</div>
                  <div className="list-item-meta">
                    {(packages[n.id].scheduledAt ?? "").replace("T", " ")}
                  </div>
                </div>
                <button
                  className="btn btn-sm"
                  onClick={() => onNavigate("publish")}
                >
                  去发布
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card card-pad mt16">
        <div className="card-title">本月生成额度</div>
        <div className="row-between">
          <span className="muted">
            已用 <span className="strong">{used}</span> / {quota} 次
          </span>
          <span className="badge badge-red">剩余 {remaining} 次</span>
        </div>
        <div
          className="mt8"
          style={{
            height: 6,
            borderRadius: 3,
            background: "#f0f0f2",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${Math.min(100, (used / Math.max(1, quota)) * 100)}%`,
              background: "var(--accent)",
            }}
          />
        </div>
      </div>

      <div className="card card-pad mt16">
        <div className="row-between">
          <h2 className="card-title mb0">最近内容</h2>
          <button className="btn btn-sm" onClick={() => onNavigate("library")}>
            查看全部
          </button>
        </div>

        {notes.length === 0 ? (
          <EmptyState
            icon={<FileText size={24} aria-hidden />}
            title="还没有内容"
            hint="从 AI 生成开始，创建你的第一篇笔记。"
            action={
              <button className="btn btn-primary btn-sm" onClick={() => onNavigate("generate")}>
                去生成
              </button>
            }
          />
        ) : (
          <div className="list mt12">
            {notes.slice(0, 5).map((n) => (
              <div
                className="list-item"
                key={n.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpenNote(n.id)}
                onKeyDown={(e) => e.key === "Enter" && onOpenNote(n.id)}
                style={{ cursor: "pointer" }}
                title="点击打开编辑"
              >
                <div className="list-item-main">
                  <div className="list-item-title">{n.selectedTitle || n.topicTitle}</div>
                  <div className="list-item-meta">
                    {n.track} · {STATUS_LABELS[n.status]} · {formatTime(n.updatedAt)}
                  </div>
                </div>
                <span className="badge">{n.goal}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-2 mt16">
        <div className="card card-pad">
          <div className="row-between">
            <h2 className="card-title mb0">待发布</h2>
            <PackageCheck size={18} style={{ color: "var(--text-3)" }} aria-hidden />
          </div>
          <p className="muted" style={{ fontSize: 13 }}>
            {ready} 篇内容已准备好发布包，可到发布中心复制发布。
          </p>
          <button className="btn btn-sm mt8" onClick={() => onNavigate("publish")}>
            去发布中心
          </button>
        </div>
        <div className="card card-pad">
          <div className="row-between">
            <h2 className="card-title mb0">数据复盘</h2>
            <Send size={18} style={{ color: "var(--text-3)" }} aria-hidden />
          </div>
          <p className="muted" style={{ fontSize: 13 }}>
            {published} 篇已发布，手动回填数据后可查看基础指标。
          </p>
          <button className="btn btn-sm mt8" onClick={() => onNavigate("review")}>
            去复盘
          </button>
        </div>
      </div>

      <div className="card card-pad mt16">
        <div className="row-between">
          <h2 className="card-title mb0">创作参考</h2>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          看排行榜挑爆款文章，加入案例提炼成模板，生成时直接套用。
        </p>
        <div className="row wrap mt8">
          <button className="btn btn-sm" onClick={() => onNavigate("ranking")}>
            排行榜
          </button>
          <button className="btn btn-sm" onClick={() => onNavigate("cases")}>
            案例库
          </button>
        </div>
      </div>

      <div className="card card-pad mt16">
        <div className="row-between">
          <h2 className="card-title mb0">升级解锁</h2>
          <span className="badge badge-amber">Pro</span>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>
          批量生成、发布队列、高级复盘 —— 这些是云端付费能力，支持月付 / 季付 / 年付，免费版的基础闭环永久可用。
        </p>
        <button className="btn btn-sm mt8" onClick={onUpgrade}>
          查看套餐
        </button>
      </div>
    </div>
  );
}
