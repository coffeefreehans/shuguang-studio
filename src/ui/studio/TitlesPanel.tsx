import { useState } from "react";
import { Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { GOALS, type ContentGoal } from "../../domain/types";
import type { TitleBatch, TitleCandidate } from "../../domain/xhs/registry";
import { CopyBtn, RunError, useToolRun, type PanelEnv } from "./shared";

const GRADE_CLS: Record<TitleCandidate["grade"], string> = {
  S: "badge-red",
  A: "badge-amber",
  B: "",
  C: "",
};

export function TitlesPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state } = useStore();
  const profile = getActiveProfile(state);
  const [topic, setTopic] = useState((env.preset?.topic as string) ?? "");
  const [goal, setGoal] = useState<ContentGoal>((env.preset?.goal as ContentGoal) ?? "种草");
  const [count, setCount] = useState(6);

  const { loading, error, result, run } = useToolRun<TitleBatch>("titles", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });

  async function handleRun() {
    if (!topic.trim()) {
      env.notify("请先输入主题");
      return;
    }
    await run({
      topic,
      goal,
      track: profile.contentTrack,
      audience: profile.targetAudience,
      product: profile.productName,
      count,
    });
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">爆款标题</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          批量生成多风格标题候选，按「钩子 / 长度 / 情绪 / 具体性」四维评分筛选。
        </p>
        <div className="field mt8">
          <label htmlFor="ti-topic">主题 / 选题</label>
          <input
            id="ti-topic"
            className="input"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="如：平价防晒怎么选"
          />
        </div>
        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="ti-goal">内容目标</label>
            <select id="ti-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as ContentGoal)}>
              {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ti-count">候选数量</label>
            <select id="ti-count" className="select" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[4, 6, 8].map((n) => <option key={n} value={n}>{n} 条</option>)}
            </select>
          </div>
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Sparkles size={16} aria-hidden />
            {loading ? "生成中…" : `批量生成标题 (${official ? "5 积分" : "免扣积分"})`}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {official ? "单次扣除 5 积分" : "自建 Key 直连"}
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && (
        <>
          <div className="card card-pad mt16">
            <h2 className="card-title">候选标题（{result.candidates.length}）</h2>
            <div className="list mt8">
              {result.candidates.map((c, i) => (
                <div className="list-item" key={`${c.text}-${i}`}>
                  <div className="list-item-main">
                    <div className="list-item-title row" style={{ gap: 8 }}>
                      <span>{c.text}</span>
                      <span className={`badge ${GRADE_CLS[c.grade]}`}>{c.grade} 级 · {c.score} 分</span>
                      <span className="badge">{c.style}</span>
                    </div>
                    <div className="title-breakdown mt4">
                      <span>钩子 {c.breakdown.hook}/30</span>
                      <span>长度 {c.breakdown.length}/20</span>
                      <span>情绪 {c.breakdown.emotion}/25</span>
                      <span>具体性 {c.breakdown.specificity}/25</span>
                    </div>
                    <div className="list-item-meta mt4">{c.suggestion}</div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <CopyBtn text={c.text} notify={env.notify} />
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => env.onOpenTool("writer", { topic: result.topic, titleHint: c.text, goal })}
                    >
                      去写作
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">用标题的方法</h2>
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
              {result.tips.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
