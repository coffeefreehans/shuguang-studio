import { useState } from "react";
import { Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import type { PositioningPlan } from "../../domain/xhs/registry";
import { RunError, ScoreBar, useToolRun, type PanelEnv } from "./shared";

export function PositioningPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state } = useStore();
  const profile = getActiveProfile(state);
  const [track, setTrack] = useState(profile.contentTrack);
  const [audience, setAudience] = useState(profile.targetAudience);
  const [strength, setStrength] = useState("");
  const [product, setProduct] = useState(profile.productName);
  const [tone, setTone] = useState("");

  const { loading, error, result, run } = useToolRun<PositioningPlan>("positioning", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });

  async function handleRun() {
    await run({ track, audience, strength, product, tone, accountName: profile.accountName });
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">账号定位</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          拆解赛道、人设与内容支柱，产出长期增长方向。定位是所有生成功能的源头输入。
        </p>
        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="pos-track">赛道</label>
            <input id="pos-track" className="input" value={track} onChange={(e) => setTrack(e.target.value)} placeholder="如：美妆个护" />
          </div>
          <div className="field">
            <label htmlFor="pos-audience">目标人群</label>
            <input id="pos-audience" className="input" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="如：护肤新手 / 学生党" />
          </div>
          <div className="field">
            <label htmlFor="pos-strength">差异化优势（可选）</label>
            <input id="pos-strength" className="input" value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="如：成分党、5 年从业经验" />
          </div>
          <div className="field">
            <label htmlFor="pos-product">变现产品（可选）</label>
            <input id="pos-product" className="input" value={product} onChange={(e) => setProduct(e.target.value)} placeholder="如：自有课程 / 带货品类" />
          </div>
          <div className="field">
            <label htmlFor="pos-tone">期望调性（可选）</label>
            <input id="pos-tone" className="input" value={tone} onChange={(e) => setTone(e.target.value)} placeholder="如：轻松幽默" />
          </div>
        </div>
        <div className="row mt12" style={{ alignItems: "center", gap: 10 }}>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Sparkles size={16} aria-hidden />
            {loading ? "生成中…" : `生成定位方案 (${official ? "50 积分" : "免扣积分"})`}
          </button>
          <span className="muted" style={{ fontSize: 12.5 }}>
            {official ? "全案交付扣除 50 积分" : "自建 Key 直连"}
          </span>
        </div>
        <RunError error={error} />
      </div>

      {result && (
        <>
          <div className="card card-pad mt16">
            <h2 className="card-title">一句话定位</h2>
            <p className="positioning-statement">{result.statement}</p>
            <p className="muted mt8" style={{ fontSize: 13 }}>
              定位公式：{result.positioningFormula}
            </p>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">人设卡 · {result.persona.personaName}</h2>
            <p style={{ fontSize: 14 }}>{result.persona.oneLiner}</p>
            <div className="row wrap mt8">
              {result.persona.toneTags.map((t) => (
                <span key={t} className="badge badge-red">{t}</span>
              ))}
            </div>
            <div className="field mt12">
              <label>简介文案建议</label>
              <div className="hint-block">{result.persona.bioSuggestion}</div>
            </div>
            <div className="grid grid-2 mt8">
              <div>
                <div className="strong" style={{ fontSize: 13 }}>视觉关键词</div>
                <div className="muted mt4" style={{ fontSize: 13 }}>{result.persona.avatarKeywords.join(" · ")}</div>
              </div>
              <div>
                <div className="strong" style={{ fontSize: 13 }}>人设雷区</div>
                <ul className="mt4" style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {result.persona.doNot.map((d) => <li key={d}>{d}</li>)}
                </ul>
              </div>
            </div>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">人群分层</h2>
            <div className="list mt8">
              {result.segments.map((s) => (
                <div className="list-item" key={s.label}>
                  <div className="list-item-main">
                    <div className="list-item-title">{s.label}</div>
                    <div className="list-item-meta">
                      痛点：{s.painPoint}｜场景：{s.scenario}
                    </div>
                    <div className="mt4" style={{ fontSize: 13 }}>钩子：{s.contentHook}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">内容支柱</h2>
            <div className="mt8 stack-12">
              {result.pillars.map((p) => (
                <ScoreBar
                  key={p.name}
                  label={`${p.name}（${p.goal}）· ${p.purpose}`}
                  value={p.share}
                  max={100}
                  hint={`${p.share}%`}
                />
              ))}
            </div>
            {result.pillars.some((p) => p.exampleTopics.length > 0) && (
              <div className="mt12">
                {result.pillars.filter((p) => p.exampleTopics.length > 0).map((p) => (
                  <div key={p.name} className="mt4" style={{ fontSize: 13 }}>
                    <span className="strong">{p.name}示例：</span>
                    <span className="muted">{p.exampleTopics.join("；")}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-2 mt16">
            <div className="card card-pad">
              <h2 className="card-title">差异化打法</h2>
              <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
                {result.differentiation.map((d) => <li key={d}>{d}</li>)}
              </ul>
            </div>
            <div className="card card-pad">
              <h2 className="card-title">定位风险</h2>
              <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
                {result.risks.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </div>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">增长路径</h2>
            <div className="list mt8">
              {result.growthPath.map((g) => (
                <div className="list-item" key={g.phase}>
                  <div className="list-item-main">
                    <div className="list-item-title">{g.phase}</div>
                    <div className="list-item-meta">{g.focus}</div>
                    <div className="mt4 muted" style={{ fontSize: 13 }}>
                      周产量：{g.weeklyOutput}｜里程碑：{g.milestone}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <button
              className="btn btn-primary mt12"
              onClick={() => env.onOpenTool("hotspot", { keyword: track })}
            >
              下一步：基于定位生成选题
            </button>
          </div>
        </>
      )}
    </div>
  );
}
