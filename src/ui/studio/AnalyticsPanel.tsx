import { useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { mergeMemory } from "../../domain/xhs/memory";
import { getToolMeta, type NoteDiagnosis } from "../../domain/xhs/registry";
import { RunError, ScoreBar, SeverityBadge, useToolRun, type PanelEnv } from "./shared";

export function AnalyticsPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state, dispatch } = useStore();
  const published = useMemo(
    () => state.notes.filter((n) => n.status === "published" || state.records.some((r) => r.noteId === n.id)),
    [state.notes, state.records],
  );
  const [noteId, setNoteId] = useState(
    (env.preset?.noteId as string) ?? published[0]?.id ?? "",
  );

  const note = state.notes.find((n) => n.id === noteId) ?? null;
  const records = useMemo(
    () => state.records.filter((r) => r.noteId === noteId),
    [state.records, noteId],
  );

  const { loading, error, result, run } = useToolRun<NoteDiagnosis>("analytics", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!noteId && published.length > 0) setNoteId(published[0].id);
  }, [noteId, published]);

  async function handleRun() {
    if (!note) {
      env.notify("请先选择一篇笔记（需已发布并回填数据）");
      return;
    }
    setStarted(true);
    await run({ note, records });
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">笔记复盘</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          拆解单篇数据表现（对照点赞率 3% / 收藏率 3% / 评论率 0.5% 参考线），定位问题环节并沉淀优化规律。
        </p>
        <div className="field mt8">
          <label htmlFor="an-note">选择笔记</label>
          <select id="an-note" className="select" value={noteId} onChange={(e) => setNoteId(e.target.value)}>
            {published.length === 0 && <option value="">（暂无已发布/有数据的笔记）</option>}
            {published.map((n) => (
              <option key={n.id} value={n.id}>
                {n.selectedTitle || n.topicTitle}
              </option>
            ))}
          </select>
          {note && (
            <span className="hint">
              已回填 {records.length} 条数据记录
            </span>
          )}
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading || !note}>
            <Sparkles size={16} aria-hidden />
            {loading ? "诊断中…" : started ? "重新诊断 (免费 · 0 积分)" : "生成诊断 (免费 · 0 积分)"}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            免费规则引擎 · 0 积分消耗
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && !result.hasData && (
        <div className="card card-pad mt16">
          <p className="muted">{result.verdict}</p>
        </div>
      )}

      {result && result.hasData && (
        <>
          <div className="card card-pad mt16">
            <div className="row-between">
              <h2 className="card-title mb0">数据总览</h2>
              <span className="badge badge-red">{result.score} 分</span>
            </div>
            <div className="grid grid-4 mt12">
              <div className="card stat"><div className="stat-label">曝光</div><div className="stat-value">{result.totals.views}</div></div>
              <div className="card stat"><div className="stat-label">点赞</div><div className="stat-value">{result.totals.likes}</div></div>
              <div className="card stat"><div className="stat-label">收藏</div><div className="stat-value">{result.totals.favorites}</div></div>
              <div className="card stat"><div className="stat-label">涨粉</div><div className="stat-value">{result.totals.followerGrowth}</div></div>
            </div>
            <div className="stack-12 mt12">
              <ScoreBar
                label={`点赞率 ${pct(result.rates.likeRate)}（参考线 ${pct(result.benchmarks.likeRate)}）`}
                value={result.rates.likeRate ?? 0}
                max={0.08}
                color={(result.rates.likeRate ?? 0) >= result.benchmarks.likeRate ? "#2e9e5b" : "#dc2626"}
                hint={pct(result.rates.likeRate)}
              />
              <ScoreBar
                label={`收藏率 ${pct(result.rates.favoriteRate)}（参考线 ${pct(result.benchmarks.favoriteRate)}）`}
                value={result.rates.favoriteRate ?? 0}
                max={0.08}
                color={(result.rates.favoriteRate ?? 0) >= result.benchmarks.favoriteRate ? "#2e9e5b" : "#d97706"}
                hint={pct(result.rates.favoriteRate)}
              />
              <ScoreBar
                label={`评论率 ${pct(result.rates.commentRate)}（参考线 ${pct(result.benchmarks.commentRate)}）`}
                value={result.rates.commentRate ?? 0}
                max={0.02}
                color={(result.rates.commentRate ?? 0) >= result.benchmarks.commentRate ? "#2e9e5b" : "#d97706"}
                hint={pct(result.rates.commentRate)}
              />
              <ScoreBar
                label={`综合互动率 ${pct(result.rates.interactionRate)}（参考线 ${pct(result.benchmarks.interactionRate)}）`}
                value={result.rates.interactionRate ?? 0}
                max={0.12}
                color={(result.rates.interactionRate ?? 0) >= result.benchmarks.interactionRate ? "#2e9e5b" : "#d97706"}
                hint={pct(result.rates.interactionRate)}
              />
            </div>
          </div>

          <p className="mt16 strong">{result.verdict}</p>

          {result.problems.length > 0 && (
            <div className="card card-pad mt16">
              <h2 className="card-title">问题定位（按严重度）</h2>
              <div className="list mt8">
                {result.problems.map((p) => (
                  <div className="list-item" key={`${p.area}-${p.fix}`}>
                    <div className="list-item-main">
                      <div className="list-item-title row" style={{ gap: 8 }}>
                        {p.area}
                        <SeverityBadge severity={p.severity} />
                      </div>
                      <div className="list-item-meta mt4">证据：{p.evidence}</div>
                      <div className="mt4" style={{ fontSize: 13 }}>诊断：{p.diagnosis}</div>
                      <div className="mt4" style={{ fontSize: 13 }}>改进：{p.fix}</div>
                    </div>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => env.onOpenTool(p.toolId)}
                    >
                      去{getToolMeta(p.toolId).name}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.strengths.length > 0 && (
            <div className="card card-pad mt16">
              <h2 className="card-title">做对了什么</h2>
              <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
                {result.strengths.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </div>
          )}

          <div className="card card-pad mt16">
            <div className="row-between wrap" style={{ gap: 8 }}>
              <h2 className="card-title mb0">沉淀的优化规律</h2>
              {result.rules.length > 0 && (
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    const profile = getActiveProfile(state);
                    dispatch({
                      type: "saveProfile",
                      profile: {
                        ...profile,
                        memory: mergeMemory(profile.memory, result.rules),
                      },
                    });
                    env.notify("已写入画像记忆，下次生成自动应用");
                  }}
                >
                  沉淀到画像记忆
                </button>
              )}
            </div>
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
              {result.rules.map((r) => <li key={r}>{r}</li>)}
            </ul>
            <p className="muted mt8" style={{ fontSize: 12 }}>
              写入后，工作台所有生成会自动带上这些已验证的经验。
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function pct(v: number | null): string {
  return v === null ? "—" : `${(v * 100).toFixed(1)}%`;
}
