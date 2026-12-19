import { useEffect, useState } from "react";
import { Flame, PenLine, Save, Sparkles, Wand2 } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { WRITING_STYLES, type WritingStyle } from "../../domain/types";
import { generatePositioningPlan } from "../../domain/xhs/positioning";
import type { PositioningPlan } from "../../domain/xhs/registry";
import {
  CopyBtn,
  RunError,
  useStudioDraft,
  useToolRun,
  type PanelEnv,
} from "./shared";

export function PositioningPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state, dispatch } = useStore();
  const profile = getActiveProfile(state);

  const [track, setTrack] = useState(profile.contentTrack);
  const [audience, setAudience] = useState(profile.targetAudience);
  const [style, setStyle] = useState<WritingStyle>(profile.writingStyle);
  const [conversionGoal, setConversionGoal] = useState(profile.conversionGoal);
  const [product, setProduct] = useState(profile.productName);
  const [statement, setStatement] = useState(profile.accountPosition);

  useEffect(() => {
    setTrack(profile.contentTrack);
    setAudience(profile.targetAudience);
    setStyle(profile.writingStyle);
    setConversionGoal(profile.conversionGoal);
    setProduct(profile.productName);
    setStatement(profile.accountPosition);
  }, [profile.id]);

  const [draft, setDraft] = useStudioDraft<PositioningPlan>(profile.id, "positioning");
  const activePlan: PositioningPlan = draft ?? generatePositioningPlan({
    track: track || profile.contentTrack,
    audience: audience || profile.targetAudience,
    product,
    accountName: profile.accountName,
  });

  const { loading, error, result, run } = useToolRun<PositioningPlan>("positioning", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });

  useEffect(() => {
    if (!result) return;
    setDraft(result);
    if (result.statement) setStatement(result.statement);
  }, [result, setDraft]);

  function updateDraft(updater: (prev: PositioningPlan) => PositioningPlan) {
    setDraft((prev) => updater(prev ?? activePlan));
  }

  function handleSaveToProfile() {
    const nextStatement = statement.trim() || activePlan.statement.trim();
    dispatch({
      type: "saveProfile",
      profile: {
        ...profile,
        contentTrack: track.trim() || profile.contentTrack,
        targetAudience: audience.trim(),
        writingStyle: style,
        conversionGoal: conversionGoal.trim(),
        productName: product.trim(),
        accountPosition: nextStatement,
      },
    });
    if (nextStatement && nextStatement !== statement) setStatement(nextStatement);
    env.notify("已保存到账号档案，后续选题、写作与体检都会按此生成");
  }

  function handleFillLocal() {
    const plan = generatePositioningPlan({
      track,
      audience,
      product,
      tone: style,
      accountName: profile.accountName,
    });
    setDraft(plan);
    setStatement(plan.statement);
    env.notify("已生成定位句式与主页简介，可微调后保存");
  }

  async function handleRunAI() {
    await run({
      track,
      audience,
      product,
      tone: style,
      strength: conversionGoal,
      accountName: profile.accountName,
    });
  }

  const bioText = activePlan.persona.bioSuggestion;

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">账号定位</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          定清赛道、受众、口吻和转化目标；保存后，后续的 <b>热点选题</b>、<b>笔记写作</b>、<b>标题</b> 和 <b>账号体检</b> 都会直接读取这套设置。
        </p>

        <div className="grid grid-2 mt12">
          <div className="field">
            <label htmlFor="pos-track">内容赛道（影响选题词与标签）</label>
            <input
              id="pos-track"
              className="input"
              value={track}
              onChange={(e) => setTrack(e.target.value)}
              placeholder="如：美妆个护 / 租房改造 / AI 提效"
            />
          </div>
          <div className="field">
            <label htmlFor="pos-audience">写给谁看（影响痛点与钩子）</label>
            <input
              id="pos-audience"
              className="input"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="如：油痘肌学生党 / 刚入职新人"
            />
          </div>
          <div className="field">
            <label htmlFor="pos-style">说话口吻（影响正文文风）</label>
            <select
              id="pos-style"
              className="select"
              value={style}
              onChange={(e) => setStyle(e.target.value as WritingStyle)}
            >
              {WRITING_STYLES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="pos-conv">转化目标（影响结尾与体检评分）</label>
            <input
              id="pos-conv"
              className="input"
              value={conversionGoal}
              onChange={(e) => setConversionGoal(e.target.value)}
              placeholder="如：涨粉 / 引流私信 / 店铺下单"
            />
          </div>
        </div>

        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="pos-product">核心产品或服务（可选，带货/引流必填）</label>
            <input
              id="pos-product"
              className="input"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              placeholder="没有可留空"
            />
          </div>
          <div className="field">
            <label htmlFor="pos-stmt">一句话定位（体检必查项）</label>
            <input
              id="pos-stmt"
              className="input"
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="如：帮油痘肌学生党挑平价护肤品"
            />
          </div>
        </div>

        <div className="row wrap mt12" style={{ alignItems: "center", gap: 8 }}>
          <button type="button" className="btn btn-primary" onClick={handleSaveToProfile}>
            <Save size={15} aria-hidden />
            保存并同步到全站工具
          </button>
          <button type="button" className="btn" onClick={handleFillLocal}>
            <Wand2 size={15} aria-hidden />
            按模板生成简介与方向
          </button>
          <button type="button" className="btn" onClick={handleRunAI} disabled={loading}>
            <Sparkles size={15} aria-hidden />
            {loading ? "生成中…" : "AI 生成定位与简介"}
          </button>
        </div>
        <RunError error={error} />
      </div>

      <div className="card card-pad mt16">
        <div className="row-between wrap" style={{ gap: 8 }}>
          <h2 className="card-title mb0">可直接拿去用的内容</h2>
          <CopyBtn text={bioText} notify={env.notify} label="复制主页简介" />
        </div>

        <div className="field mt12">
          <label htmlFor="pos-bio">小红书主页简介（可直接改完复制）</label>
          <input
            id="pos-bio"
            className="input"
            value={bioText}
            onChange={(e) =>
              updateDraft((d) => ({
                ...d,
                persona: { ...d.persona, bioSuggestion: e.target.value },
              }))
            }
          />
        </div>

        <div className="mt12">
          <div className="strong" style={{ fontSize: 13 }}>按这个定位，现在可以直接写的方向：</div>
          <div className="list mt8">
            {activePlan.pillars.map((p, idx) => {
              const sampleTopic = p.exampleTopics[0] || `${track || "本赛道"}${p.name}`;
              return (
                <div className="list-item" key={`${p.name}-${idx}`}>
                  <div className="list-item-main">
                    <div className="list-item-title">
                      {p.name}
                      <span className="badge" style={{ marginLeft: 8 }}>{p.goal}</span>
                    </div>
                    <div className="list-item-meta">{sampleTopic}</div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => env.onOpenTool("hotspot", { goal: p.goal, keyword: track })}
                    >
                      <Flame size={14} aria-hidden />
                      出选题
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => env.onOpenTool("writer", { goal: p.goal, topic: sampleTopic })}
                    >
                      <PenLine size={14} aria-hidden />
                      直接写
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
