/** 竞品监控：监控词 ↔ 热榜数据匹配，快照历史看命中趋势。 */
import { useEffect, useMemo, useState } from "react";
import { Eye, Plus, Trash2 } from "lucide-react";
import { useStore } from "../store/store";
import type { HotPostRanking } from "../domain/hotposts";

interface MonitorHit {
  title: string;
  authorName: string;
  likeCount: number;
  categoryLabel: string;
  sourceUrl: string;
  keyword: string;
}

function matchPosts(ranking: HotPostRanking | null, keyword: string): MonitorHit[] {
  if (!ranking) return [];
  const kw = keyword.trim().toLowerCase();
  if (!kw) return [];
  return ranking.posts
    .filter(
      (p) =>
        p.title.toLowerCase().includes(kw) ||
        p.authorName.toLowerCase().includes(kw),
    )
    .map((p) => ({
      title: p.title,
      authorName: p.authorName,
      likeCount: p.likeCount,
      categoryLabel: p.categoryLabel,
      sourceUrl: p.sourceUrl,
      keyword,
    }));
}

function MiniTrend({ points }: { points: Array<{ t: number; hits: number }> }) {
  if (points.length < 2) return null;
  const max = Math.max(...points.map((p) => p.hits), 1);
  return (
    <svg viewBox="0 0 120 28" style={{ width: 120, height: 28 }} aria-label="命中趋势">
      <polyline
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2"
        points={points
          .map((p, i) => `${(i / (points.length - 1)) * 116 + 2},${26 - (p.hits / max) * 22}`)
          .join(" ")}
      />
    </svg>
  );
}

export function MonitorPanel({
  ranking,
  onOpenNote,
}: {
  ranking: HotPostRanking | null;
  onOpenNote: (url: string) => void;
}) {
  const { state, dispatch } = useStore();
  const [draft, setDraft] = useState("");

  const results = useMemo(
    () =>
      state.monitors.map((keyword) => ({
        keyword,
        hits: matchPosts(ranking, keyword),
      })),
    [state.monitors, ranking],
  );

  // 快照历史：榜单更新后记录各监控词的命中数（30 分钟内去重）
  useEffect(() => {
    if (!ranking || state.monitors.length === 0) return;
    for (const keyword of state.monitors) {
      const hits = matchPosts(ranking, keyword).length;
      const list = state.monitorHistory[keyword] ?? [];
      const last = list[list.length - 1];
      if (!last || Date.now() - last.t >= 30 * 60 * 1000) {
        dispatch({ type: "recordMonitorHits", keyword, hits });
      }
    }
  }, [ranking, state.monitors, state.monitorHistory, dispatch]);

  function add() {
    const kw = draft.trim();
    if (!kw) return;
    dispatch({ type: "addMonitor", keyword: kw });
    setDraft("");
  }

  return (
    <div>
      <div className="card card-pad">
        <div className="row-between wrap" style={{ gap: 8 }}>
          <div>
            <h2 className="card-title mb0">
              <Eye size={16} aria-hidden style={{ verticalAlign: -3, marginRight: 6 }} />
              竞品监控
            </h2>
            <p className="muted mt8" style={{ fontSize: 13, margin: "8px 0 0" }}>
              添加竞品品牌名、对标账号名或品类词，每次查看时自动与最新热榜匹配。命中代表竞品内容正在上榜，值得点开研究。
            </p>
          </div>
        </div>

        <div className="row mt12" style={{ gap: 8 }}>
          <input
            className="input"
            style={{ maxWidth: 280 }}
            placeholder="输入监控词，如：竞品品牌名 / 对手账号名"
            value={draft}
            maxLength={20}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <button className="btn btn-primary" onClick={add} disabled={!draft.trim()}>
            <Plus size={16} aria-hidden />
            添加监控
          </button>
          <span className="muted" style={{ fontSize: 12 }}>
            {state.monitors.length}/10
          </span>
        </div>
      </div>

      {state.monitors.length === 0 ? (
        <div className="empty mt16">
          <Eye size={24} className="empty-icon" aria-hidden />
          <div className="strong">还没有监控词</div>
          <div className="mt8">添加后自动盯住热榜上的竞品动态</div>
        </div>
      ) : (
        <div className="stack-12 mt16">
          {results.map(({ keyword, hits }) => {
            const history = state.monitorHistory[keyword] ?? [];
            return (
              <div className="card card-pad" key={keyword}>
                <div className="row-between wrap" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 10 }}>
                    <span className="strong">{keyword}</span>
                    <span className={`badge ${hits.length > 0 ? "badge-red" : ""}`}>
                      当前命中 {hits.length} 条
                    </span>
                    <MiniTrend points={history} />
                  </div>
                  <button
                    className="btn btn-sm"
                    onClick={() => dispatch({ type: "removeMonitor", keyword })}
                    aria-label={`删除监控词 ${keyword}`}
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                </div>

                {hits.length > 0 ? (
                  <div className="list mt12">
                    {hits
                      .slice()
                      .sort((a, b) => b.likeCount - a.likeCount)
                      .slice(0, 5)
                      .map((hit) => (
                        <div className="list-item" key={`${hit.sourceUrl}`}>
                          <div className="list-item-main">
                            <div className="list-item-title">{hit.title}</div>
                            <div className="list-item-meta">
                              {hit.categoryLabel} · {hit.authorName || "未知作者"} · 赞 {hit.likeCount}
                            </div>
                          </div>
                          <button className="btn btn-sm" onClick={() => onOpenNote(hit.sourceUrl)}>
                            查看
                          </button>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="muted mt8" style={{ fontSize: 13 }}>
                    当前热榜暂无命中。热榜每次同步后自动重新匹配。
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
