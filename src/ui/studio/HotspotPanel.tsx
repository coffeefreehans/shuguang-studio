import { useEffect, useState } from "react";
import { PenLine, Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { apiHotPosts } from "../../api/client";
import type { HotPost } from "../../domain/hotposts";
import { GOALS, type ContentGoal } from "../../domain/types";
import type { HotspotIdeas } from "../../domain/xhs/registry";
import { RunError, useToolRun, type PanelEnv } from "./shared";

export function HotspotPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state } = useStore();
  const profile = getActiveProfile(state);
  const [goal, setGoal] = useState<ContentGoal>(env.preset?.goal as ContentGoal ?? "种草");
  const [keyword, setKeyword] = useState((env.preset?.keyword as string) ?? "");
  const [count, setCount] = useState(6);
  const [useRanking, setUseRanking] = useState(false);
  const [posts, setPosts] = useState<HotPost[]>([]);
  const [postsError, setPostsError] = useState("");

  const { loading, error, result, run } = useToolRun<HotspotIdeas>("hotspot", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });

  useEffect(() => {
    if (!useRanking || posts.length > 0) return;
    apiHotPosts("all", "total", 20)
      .then((r) => setPosts(r.posts))
      .catch(() => setPostsError("排行榜数据暂不可用，将按赛道常青需求生成"));
  }, [useRanking, posts.length]);

  async function handleRun() {
    await run({
      profile,
      goal,
      keyword,
      count,
      hotPosts: useRanking
        ? posts.map((p) => ({
            title: p.title,
            heatScore: p.heatScore,
            categoryLabel: p.categoryLabel,
            likeCount: p.likeCount,
          }))
        : [],
    });
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">热点选题</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          挖掘热门趋势、判断内容机会。可叠加本站监测排行榜数据做差异化改写。
        </p>
        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="hs-goal">内容目标</label>
            <select id="hs-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as ContentGoal)}>
              {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="hs-keyword">关注词（可选）</label>
            <input id="hs-keyword" className="input" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={`如：${profile.contentTrack}里的具体品类`} />
          </div>
          <div className="field">
            <label htmlFor="hs-count">选题数量</label>
            <select id="hs-count" className="select" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[4, 6, 8, 10].map((n) => <option key={n} value={n}>{n} 条</option>)}
            </select>
          </div>
          <div className="field">
            <label>数据源</label>
            <div className="pill-group">
              <button type="button" className={`pill ${!useRanking ? "active" : ""}`} onClick={() => setUseRanking(false)}>
                赛道常青需求
              </button>
              <button type="button" className={`pill ${useRanking ? "active" : ""}`} onClick={() => setUseRanking(true)}>
                结合监测热榜
              </button>
            </div>
            {useRanking && postsError && <span className="hint">{postsError}</span>}
            {useRanking && !postsError && (
              <span className="hint">已加载 {posts.length} 条热帖{posts.length === 0 ? "（加载中…）" : ""}</span>
            )}
          </div>
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Sparkles size={16} aria-hidden />
            {loading ? "挖掘中…" : `生成选题机会 (${official ? "10 积分" : "免扣积分"})`}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {official ? "单次扣除 10 积分" : "自建 Key 直连 · 0 平台积分"}
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && (
        <>
          <div className="card card-pad mt16">
            <h2 className="card-title">趋势判断 · {result.keyword}</h2>
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
              {result.trends.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">选题机会（按机会分排序）</h2>
            <div className="list mt8">
              {result.topics.map((t) => (
                <div className="list-item" key={t.title}>
                  <div className="list-item-main">
                    <div className="list-item-title row" style={{ gap: 8 }}>
                      {t.title}
                      <span className={`badge ${t.heatLevel === "高" ? "badge-red" : t.heatLevel === "中" ? "badge-amber" : ""}`}>
                        {t.score} 分 · 热度{t.heatLevel}
                      </span>
                      <span className="badge">{t.goal}</span>
                    </div>
                    {t.hook && <div className="mt4" style={{ fontSize: 13 }}>钩子：{t.hook}</div>}
                    <div className="list-item-meta mt4">
                      角度：{t.angle}｜{t.why}
                    </div>
                    {t.sourceTitle && (
                      <div className="list-item-meta mt4">改写自：「{t.sourceTitle}」</div>
                    )}
                  </div>
                  <div className="row" style={{ gap: 6, flexDirection: "column" }}>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => env.onOpenTool("writer", { topic: t.title, goal: t.goal })}
                    >
                      <PenLine size={14} aria-hidden />
                      去写
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => env.onOpenTool("keywords", { topic: t.title, goal: t.goal })}
                    >
                      埋词
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
