import { useEffect, useMemo, useState } from "react";
import { Copy, PenLine, Search, Save, Sparkles } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { useCreditConfirm } from "../CreditConfirmModal";
import { uid } from "../../domain/generator";
import { hasCapability } from "../../domain/entitlements";
import { checkCompliance, type ComplianceIssue } from "../../domain/compliance";
import { rewriteDeAI } from "../../domain/xhs/deai";
import { GOALS, type ContentGoal, type Note } from "../../domain/types";
import { BUILTIN_CASES, getCaseCategory, type CaseTemplate } from "../../domain/case";
import type { WriterResult } from "../../domain/xhs/registry";
import { apiGenerateBatch } from "../../api/client";
import { getProvider } from "../../providers";
import { NoteSeoOptimizer, RunError, useToolRun, type PanelEnv } from "./shared";
import { StepHint } from "../StepHint";

export function WriterPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
  }) {
  const { state, dispatch } = useStore();
  const confirmCredits = useCreditConfirm();
  const profile = getActiveProfile(state);
  const allCases: CaseTemplate[] = [...BUILTIN_CASES, ...state.cases];

  const [topic, setTopic] = useState((env.preset?.topic as string) ?? "");
  const [goal, setGoal] = useState<ContentGoal>((env.preset?.goal as ContentGoal) ?? "种草");
  const [caseId, setCaseId] = useState<string>((env.preset?.caseId as string) ?? "");
  const [titleHint, setTitleHint] = useState((env.preset?.titleHint as string) ?? "");
  const [deAI, setDeAI] = useState(true);
  /** 已入库的笔记 id：二次保存=更新，不会产生重复笔记 */
  const [savedId, setSavedId] = useState<string | null>((env.preset?.noteId as string) ?? null);

  const { loading, error, result, run } = useToolRun<WriterResult>("writer", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });

  // 编辑态（生成后可改）
  const [titleIndex, setTitleIndex] = useState(0);
  const [titleEdit, setTitleEdit] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [coverText, setCoverText] = useState("");
  const [commentGuide, setCommentGuide] = useState("");
  const [showAiSeo, setShowAiSeo] = useState(false);
  const [showManualSeo, setShowManualSeo] = useState(false);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError, setBatchError] = useState("");

  useEffect(() => {
    if (!result) return;
    setTitleIndex(0);
    setTitleEdit(result.titleOptions[0] ?? result.selectedTitle);
    setBody(result.bodyText);
    setTags(result.tags);
    setCoverText(result.coverText);
    setCommentGuide(result.commentGuide);
    setShowAiSeo(false);
  }, [result]);

  const selectedCase = allCases.find((c) => c.id === caseId) ?? null;

  async function handleRun() {
    if (!topic.trim()) {
      env.notify("请先输入选题");
      return;
    }
    const result = await run({
      profile,
      goal,
      topic,
      caseTemplate: selectedCase,
      titleHint,
      deAI,
    });
    if (result) setBody(deAI ? rewriteDeAI(result.bodyText) : result.bodyText);
  }

  const compliance: ComplianceIssue[] = useMemo(() => checkCompliance(body), [body]);

  /** 撰写方式：ai = AI 生成；manual = 手动撰写（不用 AI） */
  const [writerMode, setWriterMode] = useState<"ai" | "manual">("ai");
  const [manualTitle, setManualTitle] = useState((env.preset?.titleHint as string) || (env.preset?.topic as string) || "");
  const [manualBody, setManualBody] = useState("");
  const [manualTags, setManualTags] = useState("");
  const [manualCommentGuide, setManualCommentGuide] = useState("");

  function saveManual() {
    if (!manualTitle.trim() || !manualBody.trim()) {
      env.notify("标题和正文不能为空");
      return;
    }
    const now = Date.now();
    const note: Note = {
      id: uid(),
      track: profile.contentTrack,
      goal,
      topicTitle: manualTitle.trim(),
      selectedTitle: manualTitle.trim(),
      bodyText: manualBody,
      tags: manualTags.split(/[,，]/).map((x) => x.replace(/^#/, "").trim()).filter(Boolean).slice(0, 10),
      labels: ["手动创作"],
      coverText: "",
      commentGuide: manualCommentGuide.trim(),
      status: "draft",
      accountId: state.activeProfileId,
      createdAt: now,
      updatedAt: now,
    };
    dispatch({ type: "addNote", note });
    setManualTitle("");
    setManualBody("");
    setManualTags("");
    setManualCommentGuide("");
    setShowManualSeo(false);
    env.notify("已保存到内容库（草稿），可继续做封面、排版与发布");
  }

    /** 确保当前笔记已入库；再次保存为更新（幂等），返回保存后的记录。 */
  function ensureSaved() {
    if (!result) return null;
    const title = titleEdit.trim() || result.titleOptions[titleIndex] || result.selectedTitle;
    const base = savedId ? state.notes.find((n) => n.id === savedId) : undefined;
    const note: Note = base
      ? {
          ...base,
          selectedTitle: title,
          bodyText: body,
          tags,
          coverText,
          commentGuide,
          updatedAt: Date.now(),
        }
      : {
      id: uid(),
      track: profile.contentTrack,
      goal,
      topicTitle: topic || result.topic,
      selectedTitle: title,
      bodyText: body,
      tags,
      coverText,
      commentGuide,
      status: "draft",
      caseId: caseId || undefined,
      accountId: state.activeProfileId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
        };
    if (base) {
      dispatch({ type: "updateNote", note });
    } else {
      dispatch({ type: "addNote", note });
      setSavedId(note.id);
    }
    return note;
  }

function handleSave() {
    const saved = ensureSaved();
    if (saved) env.notify(savedId ? "已更新内容库" : "已保存到内容库");
  }

  function is402(e: unknown): boolean {
    return typeof e === "object" && e !== null && (e as { status?: number }).status === 402;
  }

  async function handleBatch() {
    if (!hasCapability(state.plan, "content.batch")) {
      env.onUpgrade();
      return;
    }
    if (official) {
      const ok = await confirmCredits({
        featureId: "writer_batch",
        onUpgrade: env.onUpgrade,
      });
      if (!ok) return;
    }
    setBatchError("");
    setBatchLoading(true);
    try {
      if (!official) {
        const provider = getProvider(state.llmConfig);
        const topics = await provider.generateTopics(profile, goal, 7);
        for (const t of topics) {
          const r = await provider.runTool({
            tool: "writer",
            input: { profile, goal, topic: t, caseTemplate: selectedCase },
          });
          saveOne(t, r as WriterResult);
        }
        env.notify("已批量生成 7 篇内容到内容库");
        return;
      }
      const r = await apiGenerateBatch(
        state.auth?.token ?? "",
        profile,
        goal,
        7,
        selectedCase ?? undefined,
        model || undefined,
      );
      r.notes.forEach((n) =>
        saveOne(n.topicTitle, {
          topic: n.topicTitle,
          titleOptions: n.titleOptions,
          selectedTitle: n.selectedTitle,
          bodyText: n.bodyText,
          tags: n.tags,
          coverText: n.coverText,
          commentGuide: n.commentGuide,
          outline: [],
          writingNotes: [],
        }),
      );
      dispatch({
        type: "setGenerate",
        count: r.usage.generateCount,
        quotaOverride: r.usage.quotaOverride ?? null,
      });
      env.notify(`已批量生成 ${r.notes.length} 篇内容到内容库`);
    } catch (e) {
      if (is402(e)) env.onUpgrade();
      else setBatchError(e instanceof Error ? e.message : "批量生成失败，请重试");
    } finally {
      setBatchLoading(false);
    }
  }

  function saveOne(topicTitle: string, w: WriterResult) {
    dispatch({
      type: "addNote",
      note: {
        id: uid(),
        track: profile.contentTrack,
        goal,
        topicTitle,
        selectedTitle: w.selectedTitle,
        bodyText: w.bodyText,
        tags: w.tags,
        coverText: w.coverText,
        commentGuide: w.commentGuide,
        status: "draft",
        caseId: caseId || undefined,
        accountId: state.activeProfileId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    });
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">笔记写作</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          先出正文框架再成稿，适配小红书内容模型；可套用爆款案例骨架。
        </p>
        <div className="field">
          <label>撰写方式</label>
          <div className="pill-group">
            <button type="button" className={`pill ${writerMode === "ai" ? "active" : ""}`} onClick={() => setWriterMode("ai")}>
              AI 生成
            </button>
            <button type="button" className={`pill ${writerMode === "manual" ? "active" : ""}`} onClick={() => setWriterMode("manual")}>
              手动撰写
            </button>
          </div>
        </div>
        {writerMode === "ai" && (
        <>
        <div className="field mt8">
          <label htmlFor="wr-topic">选题</label>
          <input
            id="wr-topic"
            className="input"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="从热点选题工具带入，或直接输入"
          />
        </div>
        <div className="grid grid-2 mt8">
          <div className="field">
            <label htmlFor="wr-goal">内容目标</label>
            <select id="wr-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as ContentGoal)}>
              {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="wr-hint">标题方向（可选）</label>
            <input id="wr-hint" className="input" value={titleHint} onChange={(e) => setTitleHint(e.target.value)} placeholder="如：数字清单型" />
          </div>
        </div>
        <div className="field">
          <label>套用爆款案例骨架</label>
          <div className="pill-group">
            <button className={`pill ${caseId === "" ? "active" : ""}`} onClick={() => setCaseId("")}>
              不使用（通用生成）
            </button>
            {allCases.map((c) => {
              const kind = getCaseCategory(c);
              const suffix = kind === "hot" ? " (热榜拆解)" : kind === "custom" ? " (自定义)" : "";
              return (
                <button key={c.id} className={`pill ${caseId === c.id ? "active" : ""}`} onClick={() => setCaseId(c.id)}>
                  {c.name}
                  {suffix}
                </button>
              );
            })}
          </div>
          {selectedCase && (
            <div className="hint-block mt8">
              <span className="strong">{selectedCase.name}</span>：{selectedCase.description}
              <div className="muted mt4">骨架：{selectedCase.outline.join(" → ")}</div>
            </div>
          )}
        </div>
        <div className="row wrap mt12">
          <div className="field">
            <span className="hint">正文处理</span>
            <div className="pill-group">
              <button type="button" className={`pill ${deAI ? "active" : ""}`} onClick={() => setDeAI(!deAI)}>
                {deAI ? "✓ " : ""}去 AI 味（清洗套话，更像真人）
              </button>
            </div>
          </div>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            <Sparkles size={16} aria-hidden />
            {loading ? "写作中…" : "生成笔记"}
          </button>
          <button className="btn" onClick={handleBatch} disabled={batchLoading || loading}>
            <PenLine size={16} aria-hidden />
            {batchLoading ? "批量生成中…" : "批量生成一周内容"}
          </button>
        </div>
        <RunError error={error} />
        {batchError && (
          <div className="mt8 strong" style={{ color: "var(--danger)" }}>{batchError}</div>
        )}
        </>
        )}

        {writerMode === "manual" && (
          <>
            <div className="field mt8">
              <label htmlFor="wr-m-title">标题（≤30 字）</label>
              <input
                id="wr-m-title"
                className="input"
                value={manualTitle}
                maxLength={30}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="例如：秋冬保湿不踩雷，干皮自救指南"
              />
            </div>
            <div className="field">
              <label htmlFor="wr-m-body">正文</label>
              <textarea
                id="wr-m-body"
                className="textarea"
                rows={10}
                value={manualBody}
                onChange={(e) => setManualBody(e.target.value)}
                placeholder="手写正文内容…"
              />
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="wr-m-goal">内容目标</label>
                <select id="wr-m-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value as ContentGoal)}>
                  {GOALS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="wr-m-tags">话题标签（逗号分隔）</label>
                <input
                  id="wr-m-tags"
                  className="input"
                  value={manualTags}
                  onChange={(e) => setManualTags(e.target.value)}
                  placeholder="例如：保湿, 干皮, 护肤"
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="wr-m-comment">首评引导（可选）</label>
              <input
                id="wr-m-comment"
                className="input"
                value={manualCommentGuide}
                onChange={(e) => setManualCommentGuide(e.target.value)}
                placeholder="发完后自己在评论区带入的截流词或互动引导"
              />
            </div>
            <div className="row wrap mt12" style={{ gap: 8 }}>
              <button className="btn btn-primary" onClick={saveManual}>
                <Save size={16} aria-hidden />
                保存到内容库（草稿）
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (!manualTitle.trim() && !manualBody.trim()) {
                    env.notify("先写好标题或正文，再来做搜索埋词检查");
                    return;
                  }
                  setShowManualSeo((v) => !v);
                }}
              >
                <Search size={15} aria-hidden />
                {showManualSeo ? "收起搜索埋词检查" : "写完了？检查搜索埋词"}
              </button>
            </div>
            {showManualSeo && (
              <div className="mt16" style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                <NoteSeoOptimizer
                  value={{
                    title: manualTitle,
                    body: manualBody,
                    tags: manualTags.split(/[,，]/).map((x) => x.replace(/^#/, "").trim()).filter(Boolean),
                    commentGuide: manualCommentGuide,
                  }}
                  goal={goal}
                  track={profile.contentTrack}
                  audience={profile.targetAudience}
                  product={profile.productName}
                  onChange={(next) => {
                    setManualTitle(next.title);
                    setManualBody(next.body);
                    setManualTags(next.tags.join(", "));
                    setManualCommentGuide(next.commentGuide);
                  }}
                  notify={env.notify}
                  official={official}
                  model={model}
                  onUpgrade={env.onUpgrade}
                />
              </div>
            )}
            <p className="muted mt8" style={{ fontSize: 12 }}>
              保存后到内容库继续做封面、排版与发布。
            </p>
          </>
        )}
      </div>

      {writerMode === "ai" && result && (
        <>
          <div className="mt16">
            <StepHint id="writer-next">
              写完了？点「保存到内容库」随时存草稿；直接点下一步也会自动保存，不会丢。
            </StepHint>
          </div>
          {result.outline.length > 0 && (
            <div className="card card-pad mt16">
              <h2 className="card-title">正文框架</h2>
              <div className="list mt8">
                {result.outline.map((o, i) => (
                  <div className="list-item" key={`${o.heading}-${i}`}>
                    <div className="list-item-main">
                      <div className="list-item-title">{i + 1}. {o.heading}</div>
                      <div className="list-item-meta">{o.intent}</div>
                    </div>
                  </div>
                ))}
              </div>
              {result.writingNotes.length > 0 && (
                <ul className="mt8" style={{ margin: 0, paddingLeft: 18, fontSize: 13 }} >
                  {result.writingNotes.map((n) => (
                    <li key={n} className="muted mt4">{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="card card-pad mt16">
            <div className="row-between">
              <h2 className="card-title mb0">笔记草稿</h2>
              <span className="badge">{goal}</span>
            </div>

            <div className="field mt12">
              <label>标题（点选备选或直接修改）</label>
              <div className="pill-group">
                {result.titleOptions.map((t, i) => (
                  <button
                    key={t}
                    className={`pill ${titleIndex === i ? "active" : ""}`}
                    onClick={() => {
                      setTitleIndex(i);
                      setTitleEdit(t);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <input
                className="input mt8"
                value={titleEdit}
                onChange={(e) => {
                  setTitleEdit(e.target.value);
                  setTitleIndex(-1);
                }}
                placeholder="直接编辑最终标题"
              />
            </div>

            <div className="field">
              <label htmlFor="wr-body">正文</label>
              <textarea id="wr-body" className="textarea" rows={10} value={body} onChange={(e) => setBody(e.target.value)} />
              <div className="row wrap">
                {tags.map((t) => <span key={t} className="badge">#{t}</span>)}
              </div>
            </div>

            {compliance.length > 0 && (
              <div className="card-pad" style={{ background: "var(--warning-soft)", borderRadius: 6 }}>
                <div className="strong" style={{ color: "var(--warning)" }}>
                  发布前检查：发现 {compliance.length} 处敏感词
                </div>
                <ul className="mt8" style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {compliance.map((c) => (
                    <li key={c.word}><span className="strong">{c.word}</span>：{c.suggestion}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-2 mt12">
              <div className="field">
                <label htmlFor="wr-cover">封面文案</label>
                <input id="wr-cover" className="input" value={coverText} onChange={(e) => setCoverText(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="wr-guide">评论引导</label>
                <input id="wr-guide" className="input" value={commentGuide} onChange={(e) => setCommentGuide(e.target.value)} />
              </div>
            </div>

            <div className="row wrap mt8">
                          <button className="btn" onClick={handleSave}>
              <Save size={16} aria-hidden />
              {savedId ? "更新内容库" : "保存到内容库"}
            </button>
              <button
                className="btn"
                onClick={async () => {
                  await navigator.clipboard.writeText(body);
                  env.notify("正文已复制");
                }}
              >
                <Copy size={16} aria-hidden />
                复制正文
              </button>
              <button type="button" className="btn" onClick={() => setShowAiSeo((v) => !v)}>
                <Search size={15} aria-hidden />
                {showAiSeo ? "收起搜索埋词" : "写完了？检查搜索埋词"}
              </button>
              <button className="btn" onClick={() => { const n = ensureSaved(); env.onOpenTool("cover", { noteId: n?.id, title: titleEdit || result.selectedTitle, goal, coverText }); }}>
                下一步：封面制作
              </button>
              <button className="btn" onClick={() => { const n = ensureSaved(); env.onOpenTool("layout", { noteId: n?.id, title: titleEdit || result.selectedTitle, goal, bodyText: body, tags }); }}>
                下一步：图文排版
              </button>
            </div>

            {showAiSeo && (
              <div className="mt16" style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                <NoteSeoOptimizer
                  value={{
                    title: titleEdit || result.selectedTitle,
                    body,
                    tags,
                    commentGuide,
                  }}
                  goal={goal}
                  track={profile.contentTrack}
                  audience={profile.targetAudience}
                  product={profile.productName}
                  onChange={(next) => {
                    setTitleEdit(next.title);
                    setTitleIndex(-1);
                    setBody(next.body);
                    setTags(next.tags);
                    setCommentGuide(next.commentGuide);
                  }}
                  notify={env.notify}
                  official={official}
                  model={model}
                  onUpgrade={env.onUpgrade}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
