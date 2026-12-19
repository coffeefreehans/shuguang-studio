import { useEffect, useState } from "react";
import { Edit3, PenLine, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import { apiHotPosts } from "../../api/client";
import type { HotPost } from "../../domain/hotposts";
import { GOALS, type ContentGoal } from "../../domain/types";
import { generateHotspotIdeas, type HotspotTopic } from "../../domain/xhs/hotspot";
import type { HotspotIdeas } from "../../domain/xhs/registry";
import {
  EditableStringList,
  RunError,
  useStudioDraft,
  useToolRun,
  type PanelEnv,
} from "./shared";

function emptyTopic(goal: ContentGoal): HotspotTopic {
  return {
    title: "",
    hook: "",
    goal,
    score: 80,
    heatLevel: "高",
    angle: "手动选题",
    why: "",
  };
}

function heatLevelFromScore(score: number): HotspotTopic["heatLevel"] {
  if (score >= 80) return "高";
  if (score >= 60) return "中";
  return "基础";
}

export function HotspotPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state } = useStore();
  const profile = getActiveProfile(state);
  const [goal, setGoal] = useState<ContentGoal>((env.preset?.goal as ContentGoal) ?? "种草");
  const [keyword, setKeyword] = useState((env.preset?.keyword as string) ?? "");
  const [count, setCount] = useState(6);
  const [useRanking, setUseRanking] = useState(false);
  const [posts, setPosts] = useState<HotPost[]>([]);
  const [postsError, setPostsError] = useState("");

  const [draft, setDraft] = useStudioDraft<HotspotIdeas>(profile.id, "hotspot");
  /** 正在行内编辑的选题下标；null 表示全部处于预览卡片态 */
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  /** 手动添加新选题的表单 */
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newHook, setNewHook] = useState("");
  const [newAngle, setNewAngle] = useState("");

  const { loading, error, result, run } = useToolRun<HotspotIdeas>("hotspot", {
    official,
    model,
    onUpgrade: env.onUpgrade,
  });

  useEffect(() => {
    if (result) {
      setDraft(result);
      setEditingIdx(null);
    }
  }, [result, setDraft]);

  useEffect(() => {
    if (!useRanking || posts.length > 0) return;
    apiHotPosts("all", "total", 20)
      .then((r) => setPosts(r.posts))
      .catch(() => setPostsError("排行榜暂不可用，将按赛道常青需求生成"));
  }, [useRanking, posts.length]);

  function buildInput() {
    return {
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
    };
  }

  async function handleRunAI() {
    await run(buildInput());
  }

  function handleRunLocal() {
    const ideas = generateHotspotIdeas(buildInput());
    setDraft(ideas);
    setEditingIdx(null);
    env.notify("已免费生成选题列表，每条都能修改、增删或直接去写作");
  }

  function handleAddManualTopic() {
    const title = newTitle.trim();
    if (!title) {
      env.notify("请先填写选题标题");
      return;
    }
    const item: HotspotTopic = {
      ...emptyTopic(goal),
      title,
      hook: newHook.trim(),
      angle: newAngle.trim() || "个人灵感",
      why: "手动添加的选题",
    };
    setDraft((prev) => {
      if (!prev) {
        return {
          keyword: keyword.trim() || profile.contentTrack || "我的选题",
          trends: [],
          topics: [item],
        };
      }
      return { ...prev, topics: [item, ...prev.topics] };
    });
    setNewTitle("");
    setNewHook("");
    setNewAngle("");
    setShowAddForm(false);
    env.notify("已添加到你的选题池");
  }

  function updateTopic(idx: number, patch: Partial<HotspotTopic>) {
    setDraft((prev) => {
      if (!prev) return prev;
      const topics = prev.topics.map((t, i) => {
        if (i !== idx) return t;
        const next = { ...t, ...patch };
        if (patch.score !== undefined) {
          next.heatLevel = heatLevelFromScore(next.score);
        }
        return next;
      });
      return { ...prev, topics };
    });
  }

  function removeTopic(idx: number) {
    setDraft((prev) => (prev ? { ...prev, topics: prev.topics.filter((_, i) => i !== idx) } : prev));
    if (editingIdx === idx) setEditingIdx(null);
  }

  const quickHints = [
    profile.productName.trim(),
    profile.contentTrack.trim(),
    "新手入门",
    "平价替代",
    "避坑指南",
  ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">热点选题 · 下一步写什么</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          选一个你想写的方向，直接点「本地生成选题」或「自己写一条」，选好后点「去写」就能成稿。
        </p>

        <div className="field mt12">
          <label>1. 这篇笔记想达到什么目的？</label>
          <div className="pill-group mt4">
            {GOALS.map((g) => (
              <button
                key={g}
                type="button"
                className={`pill ${goal === g ? "active" : ""}`}
                onClick={() => setGoal(g)}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="field mt12">
          <label htmlFor="hs-keyword">2. 想围绕什么词来写？（不填则按当前赛道「{profile.contentTrack}」）</label>
          <input
            id="hs-keyword"
            className="input"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={`例如：${profile.productName || profile.contentTrack || "防晒"}、通勤穿搭、租房改造`}
          />
          <div className="row wrap mt8" style={{ gap: 6, alignItems: "center" }}>
            <span className="muted" style={{ fontSize: 12 }}>点一下快速填入：</span>
            {quickHints.map((h) => (
              <button
                key={h}
                type="button"
                className="pill"
                onClick={() => setKeyword(h)}
              >
                {h}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-2 mt12">
          <div className="field">
            <label>3. 要不要结合近期爆款热榜？</label>
            <div className="pill-group mt4">
              <button
                type="button"
                className={`pill ${!useRanking ? "active" : ""}`}
                onClick={() => setUseRanking(false)}
              >
                按赛道常青思路
              </button>
              <button
                type="button"
                className={`pill ${useRanking ? "active" : ""}`}
                onClick={() => setUseRanking(true)}
              >
                参考站内爆款热榜
              </button>
            </div>
            {useRanking && postsError && <span className="hint">{postsError}</span>}
            {useRanking && !postsError && (
              <span className="hint">已加载 {posts.length} 条热帖{posts.length === 0 ? "（加载中…）" : ""}</span>
            )}
          </div>
          <div className="field">
            <label htmlFor="hs-count">生成几条选题</label>
            <select id="hs-count" className="select" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[4, 6, 8, 10].map((n) => <option key={n} value={n}>{n} 条</option>)}
            </select>
          </div>
        </div>

        <div className="row wrap mt12" style={{ alignItems: "center", gap: 8 }}>
          <button type="button" className="btn btn-primary" onClick={handleRunLocal}>
            <Wand2 size={16} aria-hidden />
            本地生成选题
          </button>
          <button type="button" className="btn" onClick={() => setShowAddForm((v) => !v)}>
            <Plus size={16} aria-hidden />
            {showAddForm ? "收起手动添加" : "自己写一条选题"}
          </button>
          <button type="button" className="btn" onClick={handleRunAI} disabled={loading}>
            <Sparkles size={16} aria-hidden />
            {loading ? "AI 挖掘中…" : "AI 深度挖掘"}
          </button>
        </div>

        {showAddForm && (
          <div className="hint-block mt12" style={{ display: "grid", gap: 8 }}>
            <div className="strong" style={{ fontSize: 13 }}>手动加一条选题</div>
            <input
              className="input"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="选题标题（必填），如：油痘肌夏天千万别乱用这3类防晒"
            />
            <div className="grid grid-2" style={{ gap: 8 }}>
              <input
                className="input"
                value={newHook}
                onChange={(e) => setNewHook(e.target.value)}
                placeholder="开头第一句钩子（可选），如：踩了两年坑才发现…"
              />
              <input
                className="input"
                value={newAngle}
                onChange={(e) => setNewAngle(e.target.value)}
                placeholder="切入角度（可选），如：避坑反转"
              />
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleAddManualTopic}>
                添加到下方列表
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setShowAddForm(false)}>
                取消
              </button>
            </div>
          </div>
        )}

        <RunError error={error} />
      </div>

      {draft && (
        <>
          <div className="card card-pad mt16">
            <div className="row-between wrap" style={{ gap: 8 }}>
              <h2 className="card-title mb0">
                选题池（共 {draft.topics.length} 条 · 可点「编辑」自己改）
              </h2>
              <button type="button" className="btn btn-sm" onClick={() => setShowAddForm(true)}>
                <Plus size={14} aria-hidden />
                新增一条
              </button>
            </div>
            <div className="list mt12">
              {draft.topics.length === 0 && (
                <div className="muted" style={{ fontSize: 13 }}>
                  暂无选题，点击上方「本地生成选题」或「自己写一条选题」即可开始。
                </div>
              )}
              {draft.topics.map((t, idx) => {
                const isEditing = editingIdx === idx;
                return (
                  <div className="list-item" key={`${idx}-${t.title}`} style={{ alignItems: "flex-start" }}>
                    {isEditing ? (
                      <div style={{ flex: 1, display: "grid", gap: 8 }}>
                        <div className="grid grid-2" style={{ gap: 8 }}>
                          <input
                            className="input"
                            value={t.title}
                            placeholder="选题标题"
                            onChange={(e) => updateTopic(idx, { title: e.target.value })}
                          />
                          <div className="row" style={{ gap: 8 }}>
                            <select
                              className="select"
                              value={t.goal}
                              onChange={(e) => updateTopic(idx, { goal: e.target.value as ContentGoal })}
                            >
                              {GOALS.map((g) => <option key={g} value={g}>{g}</option>)}
                            </select>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              className="input"
                              style={{ width: 90 }}
                              value={t.score}
                              aria-label="机会分"
                              onChange={(e) =>
                                updateTopic(idx, { score: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })
                              }
                            />
                          </div>
                        </div>
                        <input
                          className="input"
                          value={t.hook}
                          placeholder="开头钩子（第一句话怎么吸引人）"
                          onChange={(e) => updateTopic(idx, { hook: e.target.value })}
                        />
                        <div className="grid grid-2" style={{ gap: 8 }}>
                          <input
                            className="input"
                            value={t.angle}
                            placeholder="切入角度"
                            onChange={(e) => updateTopic(idx, { angle: e.target.value })}
                          />
                          <input
                            className="input"
                            value={t.why}
                            placeholder="推荐理由 / 备忘"
                            onChange={(e) => updateTopic(idx, { why: e.target.value })}
                          />
                        </div>
                        <div className="row" style={{ gap: 8 }}>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditingIdx(null)}>
                            完成修改
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => removeTopic(idx)}>
                            <Trash2 size={14} aria-hidden />
                            删除
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="list-item-main">
                          <div className="list-item-title row wrap" style={{ gap: 8 }}>
                            <span>{t.title || "（未填标题，点编辑补充）"}</span>
                            <span className={`badge ${t.heatLevel === "高" ? "badge-red" : t.heatLevel === "中" ? "badge-amber" : ""}`}>
                              {t.score} 分
                            </span>
                            <span className="badge">{t.goal}</span>
                          </div>
                          {t.hook && <div className="mt4" style={{ fontSize: 13 }}>开头钩子：{t.hook}</div>}
                          {(t.angle || t.why) && (
                            <div className="list-item-meta mt4">
                              {t.angle ? `角度：${t.angle}` : ""}
                              {t.angle && t.why ? "｜" : ""}
                              {t.why}
                            </div>
                          )}
                          {t.sourceTitle && (
                            <div className="list-item-meta mt4">参考热帖：「{t.sourceTitle}」</div>
                          )}
                        </div>
                        <div className="row wrap" style={{ gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => env.onOpenTool("writer", { topic: t.title, goal: t.goal })}
                          >
                            <PenLine size={14} aria-hidden />
                            去写这篇
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setEditingIdx(idx)}
                          >
                            <Edit3 size={14} aria-hidden />
                            编辑
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            aria-label="删除选题"
                            onClick={() => removeTopic(idx)}
                          >
                            <Trash2 size={14} aria-hidden />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card card-pad mt16">
            <h2 className="card-title">趋势备忘（可自己改写）</h2>
            <EditableStringList
              items={draft.trends}
              onChange={(trends) => setDraft((prev) => (prev ? { ...prev, trends } : prev))}
              placeholder="记录一条行业趋势或选题提醒"
              addLabel="添加趋势备忘"
            />
          </div>
        </>
      )}
    </div>
  );
}
