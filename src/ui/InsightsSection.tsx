/** 数据洞察区：趋势折线（SVG）+ 话题表现 + 发布时机 + Top 笔记。 */
import { TrendingUp } from "lucide-react";
import type { InsightsReport } from "../domain/xhs/insights";

function TrendChart({ insights }: { insights: InsightsReport }) {
  const pts = insights.trend;
  if (pts.length < 2) {
    return (
      <p className="muted" style={{ fontSize: 13 }}>
        回填多于一天的数据后，这里会出现互动趋势曲线。
      </p>
    );
  }
  const W = 560;
  const H = 140;
  const pad = 8;
  const maxV = Math.max(...pts.map((p) => p.views), 1);
  const maxI = Math.max(...pts.map((p) => p.interactions), 1);
  const x = (i: number) => pad + (i / (pts.length - 1)) * (W - pad * 2);
  const y = (v: number, max: number) => H - pad - (v / max) * (H - pad * 2);
  const line = (get: (p: (typeof pts)[number]) => number, max: number) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(get(p), max).toFixed(1)}`).join(" ");

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto" }}
        role="img"
        aria-label="互动趋势折线图"
      >
        <path d={line((p) => p.views, maxV)} fill="none" stroke="#ff2442" strokeWidth="2.5" strokeLinecap="round" />
        <path
          d={line((p) => p.interactions, maxI)}
          fill="none"
          stroke="#2e9e5b"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="5 4"
        />
        {pts.map((p, i) => (
          <circle key={p.day} cx={x(i)} cy={y(p.views, maxV)} r="3" fill="#ff2442" />
        ))}
      </svg>
      <div className="row" style={{ gap: 16, fontSize: 12, color: "var(--text-3)", marginTop: 6 }}>
        <span className="row" style={{ gap: 6 }}>
          <span style={{ width: 14, height: 3, background: "#ff2442", borderRadius: 2 }} /> 曝光
        </span>
        <span className="row" style={{ gap: 6 }}>
          <span style={{ width: 14, height: 3, background: "#2e9e5b", borderRadius: 2 }} /> 互动
        </span>
        <span>
          {new Date(pts[0].day).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })} —{" "}
          {new Date(pts[pts.length - 1].day).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })}
        </span>
      </div>
    </div>
  );
}

export function InsightsSection({ insights }: { insights: InsightsReport }) {
  const maxLikeRate = Math.max(...insights.topTags.map((t) => t.avgLikeRate), 0.01);
  return (
    <div className="card card-pad mt16">
      <div className="row-between">
        <h2 className="card-title mb0">
          <TrendingUp size={16} aria-hidden style={{ verticalAlign: -3, marginRight: 6 }} />
          数据洞察
        </h2>
        <span className="badge">自动聚合你的回填数据</span>
      </div>

      <p style={{ fontSize: 13, margin: "10px 0 0", lineHeight: 1.7 }}>{insights.summary}</p>

      <div className="mt16">
        <div className="strong" style={{ fontSize: 13, marginBottom: 8 }}>互动趋势</div>
        <TrendChart insights={insights} />
      </div>

      {insights.topTags.length > 0 && (
        <div className="mt16">
          <div className="strong" style={{ fontSize: 13, marginBottom: 8 }}>话题表现（平均点赞率）</div>
          <div className="stack-12">
            {insights.topTags.map((t) => (
              <div key={t.tag}>
                <div className="row-between" style={{ fontSize: 13 }}>
                  <span>#{t.tag} <span className="muted">· {t.count} 篇</span></span>
                  <span className="strong">{(t.avgLikeRate * 100).toFixed(1)}%</span>
                </div>
                <div className="scorebar-track">
                  <div
                    className="scorebar-fill"
                    style={{ width: `${(t.avgLikeRate / maxLikeRate) * 100}%`, background: "var(--accent)" }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {insights.topNotes.length > 0 && (
        <div className="mt16">
          <div className="strong" style={{ fontSize: 13, marginBottom: 8 }}>表现最好的笔记</div>
          <div className="list">
            {insights.topNotes.map((n, i) => (
              <div className="list-item" key={n.noteId}>
                <div className="strong" style={{ width: 20 }}>{i + 1}</div>
                <div className="list-item-main">
                  <div className="list-item-title">{n.title}</div>
                  <div className="list-item-meta">
                    点赞率 {(n.likeRate * 100).toFixed(1)}% · 互动率 {(n.interactionRate * 100).toFixed(1)}% · 互动 {n.interactions}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
