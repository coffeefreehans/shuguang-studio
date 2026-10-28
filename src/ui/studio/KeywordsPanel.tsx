import { useState } from "react";
import { PenLine, Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { GOALS, type ContentGoal } from "../../domain/types";
import type { KeywordPlan } from "../../domain/xhs/registry";
import { CopyBtn, RunError, ScoreBar, useToolRun, type PanelEnv } from "./shared";

const TYPE_BADGE: Record<string, string> = {
  核心词: "badge-red",
  长尾词: "badge-amber",
  场景词: "",
  人群词: "",
};

export function KeywordsPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state } = useStore();
  const profile = getActiveProfile(state);
  const [topic, setTopic] = useState((env.preset?.topic as string) ?? "");
  const [goal, setGoal] = useState<ContentGoal>(env.preset?.goal as ContentGoal ?? profile.conversionGoal as ContentGoal ?? "种草");
  const [audience, setAudience] = useState((env.preset?.audience as string) ?? profile.targetAudience);
  const [product, setProduct] = useState((env.preset?.product as string) ?? profile.productName);

  const { loading, error, result, run } = useToolRun<KeywordPlan>("keywords", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });

  async function handleRun() {
    await run({ topic, goal, track: profile.contentTrack, audience, product });
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">关键词埋词</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          小红书一半以上流量来自搜索：布局核心词、长尾词、场景词，让笔记发布后持续被搜到。
        </p>
        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="kw-topic">主题 / 选题 *</label>
            <input
              id="kw-topic"
              className="input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="如：平价防晒实测"
            />
          </div>
          <div className="field">
            <label htmlFor="kw-goal">内容目标</label>
            <select id="kw-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as ContentGoal)}>
              {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="kw-audience">目标人群（可选）</label>
            <input id="kw-audience" className="input" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="如：学生党" />
          </div>
          <div className="field">
            <label htmlFor="kw-product">产品名（可选）</label>
            <input id="kw-product" className="input" value={product} onChange={(e) => setProduct(e.target.value)} placeholder="如：XX防晒霜" />
          </div>
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading || !topic.trim()}>
            <Sparkles size={16} aria-hidden />
            {loading ? "布局中…" : `生成关键词布局 (${official ? "10 积分" : "免扣积分"})`}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {official ? "单次扣除 10 积分" : "自建 Key 直连"}
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && <KeywordResult plan={result} env={env} />}
    </div>
  );
}

function KeywordResult({ plan, env }: { plan: KeywordPlan; env: PanelEnv }) {
  return (
    <>
      <div className="card card-pad mt16">
        <h2 className="card-title">主打核心词</h2>
        <div className="row mt8" style={{ gap: 10, alignItems: "center" }}>
          <span className="positioning-statement" style={{ fontSize: 22 }}>{plan.coreWord}</span>
          <CopyBtn text={plan.coreWord} notify={env.notify} />
        </div>
        <p className="muted mt8" style={{ fontSize: 13 }}>
          标题必须自然包含「{plan.coreWord}」；搜索快照主要抓取前 20 字，首句也要出现。
        </p>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">关键词布局（{plan.keywords.length} 个）</h2>
        <div className="list mt8">
          {plan.keywords.map((k) => (
            <div className="list-item" key={k.word}>
              <div className="list-item-main">
                <div className="list-item-title row" style={{ gap: 8 }}>
                  {k.word}
                  <span className={`badge ${TYPE_BADGE[k.type] ?? ""}`}>{k.type}</span>
                  {k.placement.map((p) => (
                    <span key={p} className="badge">{p}</span>
                  ))}
                </div>
                <div className="list-item-meta">{k.reason}</div>
                <div className="grid grid-2 mt8" style={{ gap: 12, maxWidth: 420 }}>
                  <ScoreBar label="搜索需求" value={k.demand} hint={`${k.demand}`} />
                  <ScoreBar
                    label="竞争度（越低越好）"
                    value={k.competition}
                    color={k.competition > 60 ? "var(--danger)" : k.competition > 35 ? "var(--warning)" : "var(--success)"}
                    hint={`${k.competition}`}
                  />
                </div>
              </div>
              <CopyBtn text={k.word} notify={env.notify} />
            </div>
          ))}
        </div>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">含词标题句式（可直接用）</h2>
        <div className="list mt8">
          {plan.titlePatterns.map((p) => (
            <div className="list-item" key={p}>
              <div className="list-item-main">
                <div className="list-item-title">{p}</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <CopyBtn text={p} notify={env.notify} />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => env.onOpenTool("writer", { topic: plan.topic, titleHint: p })}
                >
                  <PenLine size={14} aria-hidden />
                  去写作
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">标签组合</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          1 个大词 + 2-3 个精准长尾词，比 10 个泛标签更有用。建议直接复制：
        </p>
        <div className="row mt8" style={{ gap: 8, flexWrap: "wrap" }}>
          {plan.tagSuggestions.map((t) => <span key={t} className="headline-chip">{t}</span>)}
        </div>
        <div className="mt12">
          <CopyBtn text={plan.tagSuggestions.map((t) => `#${t}`).join(" ")} notify={env.notify} label="复制全部标签" />
        </div>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">评论区截流词</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          用小号或自己抢首评带上这些「用户会搜的词」，笔记进入搜索结果后评论区也是收录内容。
        </p>
        <div className="row mt8" style={{ gap: 8, flexWrap: "wrap" }}>
          {plan.commentKeywords.map((t) => <span key={t} className="headline-chip">{t}</span>)}
        </div>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">正文埋词说明</h2>
        <p style={{ fontSize: 13, lineHeight: 1.8 }}>{plan.bodyPlacement}</p>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">埋词技巧</h2>
        <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13, lineHeight: 1.9 }}>
          {plan.tips.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </div>
    </>
  );
}
