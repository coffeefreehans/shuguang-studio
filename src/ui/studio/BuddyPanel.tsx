import { useState } from "react";
import { Compass, Play } from "lucide-react";
import { getToolMeta, type BuddyReport } from "../../domain/xhs/registry";
import { useAccountContext, RunError, ScoreBar, SeverityBadge, useToolRun, type PanelEnv } from "./shared";

export function BuddyPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const ctx = useAccountContext();
  const { loading, error, result, run } = useToolRun<BuddyReport>("buddy", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });
  const [started, setStarted] = useState(false);

  async function handleRun() {
    setStarted(true);
    await run(ctx);
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">起号总控</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          基于账号「{ctx.profile.accountName}」的档案、内容库、发布与复盘数据，判断当前阶段与最大卡点，并给出下一步该用哪个工具。
        </p>
        <div className="row wrap mt8">
          <span className="badge">{ctx.notes.length} 篇内容</span>
          <span className="badge">{ctx.records.length} 条复盘记录</span>
          <span className="badge">
            {Object.values(ctx.packages).filter((p) => p.status === "pending").length} 个进行中发布包
          </span>
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Play size={16} aria-hidden />
            {loading ? "诊断中…" : started ? "重新诊断 (免费 · 0 积分)" : "开始诊断 (免费 · 0 积分)"}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            起号总控规则引擎 · 0 积分消耗
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && (
        <>
          <div className="card card-pad mt16">
            <div className="row-between">
              <h2 className="card-title mb0">当前阶段</h2>
              <span className="badge badge-red">{result.stage}</span>
            </div>
            <p className="mt8" style={{ fontSize: 14 }}>{result.stageSummary}</p>
            <div className="mt12">
              <ScoreBar
                label="档案完整度"
                value={result.readiness}
                hint={`${result.readiness}%`}
                color={result.readiness >= 80 ? "var(--ok, #2e9e5b)" : "var(--warning)"}
              />
            </div>
          </div>

          {result.blockers.length > 0 && (
            <div className="card card-pad mt16">
              <h2 className="card-title">卡点清单（按严重度排序）</h2>
              <div className="list mt8">
                {result.blockers.map((b) => (
                  <div className="list-item" key={b.id}>
                    <div className="list-item-main">
                      <div className="list-item-title row" style={{ gap: 8 }}>
                        {b.title}
                        <SeverityBadge severity={b.severity} />
                      </div>
                      <div className="list-item-meta">{b.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card card-pad mt16">
            <h2 className="card-title">下一步行动</h2>
            <p className="muted" style={{ fontSize: 13 }}>
              按优先级路由到对应工具，点击直接进入并预填参数。
            </p>
            <div className="grid grid-2 mt8">
              {result.actions.map((a) => (
                <button
                  key={a.toolId}
                  className="tool-route-card"
                  onClick={() => env.onOpenTool(a.toolId)}
                >
                  <div className="row" style={{ gap: 8 }}>
                    <Compass size={16} aria-hidden />
                    <span className="strong">{a.title}</span>
                    <span className="badge">{getToolMeta(a.toolId).name}</span>
                  </div>
                  <div className="muted mt4" style={{ fontSize: 13 }}>{a.reason}</div>
                </button>
              ))}
              {result.actions.length === 0 && (
                <div className="muted" style={{ fontSize: 13 }}>当前没有待办行动。</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
