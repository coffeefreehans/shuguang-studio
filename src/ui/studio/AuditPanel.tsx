import { useState } from "react";
import { Play, Stethoscope } from "lucide-react";
import { getToolMeta, type AuditReport } from "../../domain/xhs/registry";
import { useAccountContext, RunError, ScoreBar, useToolRun, type PanelEnv } from "./shared";

const STATUS_COLOR: Record<AuditReport["dimensions"][number]["status"], string> = {
  good: "#2e9e5b",
  warn: "#d97706",
  bad: "#dc2626",
};

const STATUS_LABEL = { good: "健康", warn: "待改进", bad: "风险" } as const;

export function AuditPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const ctx = useAccountContext();
  const { loading, error, result, run } = useToolRun<AuditReport>("audit", {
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
        <h2 className="card-title">账号体检</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          六个维度（定位 / 储备 / 节奏 / 执行 / 数据 / 合规）加权打分，定位增长卡点并给出速赢动作。
        </p>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Play size={16} aria-hidden />
            {loading ? "体检中…" : started ? "重新体检 (免费 · 0 积分)" : "开始体检 (免费 · 0 积分)"}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            六维算法规则引擎 · 0 积分消耗
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && (
        <>
          <div className="card card-pad mt16 audit-head">
            <Stethoscope size={28} aria-hidden />
            <div className="audit-score">{result.overallScore}</div>
            <div>
              <div className="strong" style={{ fontSize: 16 }}>综合评级：{result.grade}</div>
              <div className="muted mt4" style={{ fontSize: 13 }}>{result.summary}</div>
            </div>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">六维评分</h2>
            <div className="stack-12 mt8">
              {result.dimensions.map((d) => (
                <div key={d.key}>
                  <ScoreBar
                    label={`${d.label} · ${STATUS_LABEL[d.status]}（权重 ${(d.weight * 100).toFixed(0)}%）`}
                    value={d.score}
                    hint={`${d.score} 分`}
                    color={STATUS_COLOR[d.status]}
                  />
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 12 }}>
                    {d.findings.map((f) => <li key={f}>{f}</li>)}
                    {d.suggestions.map((s) => <li key={s} className="muted">→ {s}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-2 mt16">
            <div className="card card-pad">
              <h2 className="card-title">主要风险</h2>
              <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
                {result.topRisks.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </div>
            <div className="card card-pad">
              <h2 className="card-title">速赢动作</h2>
              <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
                {result.quickWins.map((q) => <li key={q}>{q}</li>)}
              </ul>
            </div>
          </div>

          <button
            className="btn btn-primary mt16"
            onClick={() => env.onOpenTool(result.nextToolId)}
          >
            下一步：{getToolMeta(result.nextToolId).name}（优先修复项）
          </button>
        </>
      )}
    </div>
  );
}
