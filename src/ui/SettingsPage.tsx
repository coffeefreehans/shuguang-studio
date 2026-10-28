import { useEffect, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { getActiveProfile, useStore } from "../store/store";
import { AccountSyncCard } from "./AutoSyncCard";
import {
  apiEnabled,
  apiLogout,
  apiMe,
} from "../api/client";
import {
  TRACKS,
  WRITING_STYLES,
  type AccountProfile,
  type WritingStyle,
} from "../domain/types";

export function SettingsPage({ notify }: { notify: (msg: string) => void }) {
  const { state, dispatch } = useStore();
  const { activeProfileId } = state;
  const profile = getActiveProfile(state);
  const [form, setForm] = useState<AccountProfile>({ ...profile });
  const [llm, setLlm] = useState({ ...state.llmConfig });
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!apiEnabled || !state.auth) return;
    apiMe(state.auth.token)
      .then(({ user }) => {
        setExpiresAt(user.subscription?.expiresAt ?? null);
      })
      .catch(() => {});
  }, [apiEnabled, state.auth?.token]);

  useEffect(() => {
    setForm({ ...profile });
  }, [activeProfileId, profile.id, profile.contentTrack, profile.accountName]);

  function patch(p: Partial<AccountProfile>) {
    setForm((f) => ({ ...f, ...p }));
  }

  function save(overrideForm?: AccountProfile) {
    const data = overrideForm || form;
    dispatch({ type: "saveProfile", profile: data });
    notify("账号资料已保存");
  }

  function handleSelectTrack(t: string) {
    const next = { ...form, contentTrack: t };
    setForm(next);
    dispatch({ type: "saveProfile", profile: next });
    notify(`内容赛道已更新为「${t}」并即时同步`);
  }

  function saveLlm() {
    const next =
      llm.provider === "openai"
        ? { ...llm, provider: "openai" as const }
        : { ...llm, provider: "official" as const };
    if (next.provider === "openai" && !next.baseUrl.trim()) {
      notify("请先填写自定义接口地址");
      return;
    }
    dispatch({ type: "setLlmConfig", config: next });
    notify(next.provider === "official" ? "已切换为官方模型" : "已切换为自定义模型");
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">账号与算力设置</h1>
          <p className="page-desc">云端账号、创作者画像档案与 AI 智作算力引擎配置。</p>
        </div>
      </div>

      {apiEnabled && state.auth && (
        <div className="card card-pad mt16">
          <h2 className="card-title">云端账号</h2>
          <div className="row-between wrap" style={{ gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span>
                已登录：<span className="strong">{state.auth.email}</span>
              </span>
              <span className={`badge ${state.plan === "pro" ? "badge-blue" : ""}`}>
                {state.plan === "pro" ? "Pro 专业版" : "免费版"}
              </span>
              {expiresAt ? (
                <span className="muted" style={{ fontSize: 13 }}>
                  订阅到期：{new Date(expiresAt).toLocaleDateString()}
                </span>
              ) : null}
            </div>
            <button
              className="btn"
              onClick={async () => {
                try {
                  await apiLogout(state.auth!.token);
                } catch {
                  /* ignore */
                }
                dispatch({ type: "setAuth", auth: null });
                dispatch({ type: "setPlan", plan: "free" });
                dispatch({ type: "setGenerate", count: 0 });
                notify("已退出登录");
              }}
            >
              退出登录
            </button>
          </div>
        </div>
      )}

      <AccountSyncCard notify={notify} />

      <div className="card card-pad mt16">
        <div className="row-between wrap" style={{ marginBottom: 16 }}>
          <h2 className="card-title mb0">创作者画像档案</h2>
          <button className="btn btn-sm btn-primary" onClick={() => save()}>
            <Save size={14} aria-hidden />
            保存资料
          </button>
        </div>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor="acc-name">账号名称</label>
            <input
              id="acc-name"
              className="input"
              value={form.accountName}
              onChange={(e) => patch({ accountName: e.target.value })}
              onBlur={() => dispatch({ type: "saveProfile", profile: form })}
            />
          </div>
          <div className="field">
            <label htmlFor="acc-pos">账号定位</label>
            <input
              id="acc-pos"
              className="input"
              value={form.accountPosition}
              onChange={(e) => patch({ accountPosition: e.target.value })}
              placeholder="例如：平价护肤好物分享"
            />
          </div>
          <div className="field">
            <label htmlFor="acc-aud">目标人群</label>
            <input
              id="acc-aud"
              className="input"
              value={form.targetAudience}
              onChange={(e) => patch({ targetAudience: e.target.value })}
              placeholder="例如：学生党、新手妈妈"
            />
          </div>
          <div className="field">
            <label htmlFor="acc-track">内容赛道</label>
            <input
              id="acc-track"
              className="input"
              value={form.contentTrack}
              onChange={(e) => patch({ contentTrack: e.target.value })}
              onBlur={() => dispatch({ type: "saveProfile", profile: form })}
              placeholder="例如：美妆、家居、宠物、健身、母婴…"
            />
            <div className="pill-group mt8">
              {TRACKS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`pill ${form.contentTrack === t ? "active" : ""}`}
                  onClick={() => handleSelectTrack(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <span className="hint">点击标签即时保存并同步右上角，也可直接输入。</span>
          </div>
          <div className="field">
            <label htmlFor="acc-product">产品或服务</label>
            <input
              id="acc-product"
              className="input"
              value={form.productName}
              onChange={(e) => patch({ productName: e.target.value })}
              placeholder="例如：某品牌精华 / 收纳箱"
            />
          </div>
          <div className="field">
            <label htmlFor="acc-style">写作风格</label>
            <select
              id="acc-style"
              className="select"
              value={form.writingStyle}
              onChange={(e) => patch({ writingStyle: e.target.value as WritingStyle })}
            >
              {WRITING_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="acc-sell">产品卖点</label>
          <textarea
            id="acc-sell"
            className="textarea"
            value={form.productSellingPoints}
            onChange={(e) => patch({ productSellingPoints: e.target.value })}
            placeholder="逐条列出产品卖点，生成内容会引用"
          />
        </div>
        <div className="field">
          <label htmlFor="acc-conv">转化目标</label>
          <input
            id="acc-conv"
            className="input"
            value={form.conversionGoal}
            onChange={(e) => patch({ conversionGoal: e.target.value })}
            placeholder="例如：引导私信咨询、促成下单"
          />
        </div>
        <button className="btn btn-primary" onClick={() => save()}>
          <Save size={16} aria-hidden />
          保存资料
        </button>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">大模型与算力配置</h2>
        <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
          选择驱动小红书 11 大工坊的底层模型。选择全局生效，平台全量工具共用。
        </p>

        <div className="stack-12" role="radiogroup" aria-label="模型来源">
          <button
            type="button"
            role="radio"
            aria-checked={llm.provider === "official"}
            className="card card-pad"
            style={{
              width: "100%",
              textAlign: "left",
              cursor: "pointer",
              outline: llm.provider === "official" ? "2px solid var(--accent)" : "1px solid var(--border)",
              outlineOffset: -2,
            }}
            onClick={() => setLlm({ ...llm, provider: "official" })}
          >
            <div className="row-between wrap" style={{ gap: 8 }}>
              <span className="strong">平台官方托管大模型（小红书专属创作引擎）</span>
              <span className="badge badge-green">当前生效</span>
            </div>
            <div className="muted mt8" style={{ fontSize: 13 }}>
              平台官方托管高性能大模型，针对小红书爆款网感、爆款标题与情绪钩子深度自研对齐，开箱即用。
            </div>
            {state.plan === "free" && (
              <div className="mt8" style={{ fontSize: 12, color: "var(--primary)" }}>
                💡 免费试用包含 100 算力积分，升级 Pro 套餐后每月享有 1,000 积分与独占高并发加速通道。
              </div>
            )}
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={llm.provider === "openai"}
            className="card card-pad"
            style={{
              width: "100%",
              textAlign: "left",
              cursor: "pointer",
              outline: llm.provider === "openai" ? "2px solid var(--accent)" : "1px solid var(--border)",
              outlineOffset: -2,
            }}
            onClick={() => setLlm({ ...llm, provider: "openai" })}
          >
            <div className="row-between wrap" style={{ gap: 8 }}>
              <span className="strong">自定义兼容模型</span>
              <span className="badge badge-green">OpenAI Chat Completions 协议兼容 · 免平台额度</span>
            </div>
            <div className="muted mt8" style={{ fontSize: 13 }}>
              接入你自己的第三方 API（如 DeepSeek、通义千问、Kimi 或本地 Ollama 等），免消耗平台额度。
            </div>
          </button>

          {llm.provider === "openai" && (
            <div className="card card-pad" style={{ outline: "1px solid var(--border)", outlineOffset: -2 }}>
              <div className="field">
                <label htmlFor="llm-base">接口地址</label>
                <input
                  id="llm-base"
                  className="input"
                  value={llm.baseUrl}
                  onChange={(e) => setLlm({ ...llm, baseUrl: e.target.value })}
                  placeholder="例如 http://localhost:11434/v1 或 https://api.deepseek.com/v1"
                />
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label htmlFor="llm-model">模型名</label>
                  <input
                    id="llm-model"
                    className="input"
                    value={llm.model}
                    onChange={(e) => setLlm({ ...llm, model: e.target.value })}
                    placeholder="例如 deepseek-chat / qwen2.5 / llama3.1"
                  />
                </div>
                <div className="field">
                  <label htmlFor="llm-key">API Key（可留空）</label>
                  <input
                    id="llm-key"
                    className="input"
                    type="password"
                    value={llm.apiKey}
                    onChange={(e) => setLlm({ ...llm, apiKey: e.target.value })}
                    placeholder="本地模型通常无需 Key"
                  />
                </div>
              </div>
              <p className="muted" style={{ fontSize: 12 }}>
                注意：Key 仅保存在当前浏览器。浏览器直连第三方接口可能受到 CORS 限制，也存在本地密钥暴露风险。
              </p>
            </div>
          )}
        </div>

        <button className="btn btn-primary mt12" onClick={saveLlm}>
          <Save size={16} aria-hidden />
          保存模型设置
        </button>
      </div>


      <div className="card card-pad mt16">
        <h2 className="card-title">危险操作</h2>
        <button className="btn btn-danger" onClick={() => setConfirmReset(true)}>
          <Trash2 size={16} aria-hidden />
          清空全部数据
        </button>
      </div>

      {confirmReset && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="确认清空">
          <div className="modal" style={{ maxWidth: 400 }}>
            <h2 className="modal-title">确认清空？</h2>
            <p className="muted mt8">将删除账号档案、全部内容、发布包与复盘记录。</p>
            <div className="row mt16">
              <button
                className="btn btn-danger"
                onClick={() => {
                  dispatch({ type: "resetAll" });
                  setConfirmReset(false);
                  notify("已清空");
                }}
              >
                清空
              </button>
              <button className="btn" onClick={() => setConfirmReset(false)}>
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
