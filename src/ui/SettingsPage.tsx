import { useEffect, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { getActiveProfile, useStore } from "../store/store";
import { AccountSyncCard } from "./AutoSyncCard";
import {
  apiEnabled,
  apiLogout,
  apiMe,
} from "../api/client";
import type { LlmProvider } from "../domain/llm";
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
  }, [activeProfileId]);

  function patch(p: Partial<AccountProfile>) {
    setForm((f) => ({ ...f, ...p }));
  }

  function save() {
    dispatch({ type: "saveProfile", profile: form });
    notify("账号资料已保存");
  }

  function saveLlm() {
    dispatch({ type: "setLlmConfig", config: llm });
    notify("模型配置已保存");
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">账号设置</h1>
          <p className="page-desc">账号档案是生成内容的上下文，越具体，生成结果越贴合。</p>
        </div>
      </div>

      <AccountSyncCard notify={notify} />

      <div className="card card-pad mt16">
        <h2 className="card-title">账号档案</h2>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor="acc-name">账号名称</label>
            <input
              id="acc-name"
              className="input"
              value={form.accountName}
              onChange={(e) => patch({ accountName: e.target.value })}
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
              placeholder="例如：美妆、家居、宠物、健身、母婴…"
            />
            <div className="pill-group mt8">
              {TRACKS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`pill ${form.contentTrack === t ? "active" : ""}`}
                  onClick={() => patch({ contentTrack: t })}
                >
                  {t}
                </button>
              ))}
            </div>
            <span className="hint">赛道可自由输入，上面只是常用建议。</span>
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
        <button className="btn btn-primary" onClick={save}>
          <Save size={16} aria-hidden />
          保存资料
        </button>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">自定义模型</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          接入你自己的模型（OpenAI Chat Completions 协议），生成时不消耗平台额度。模型服务商可能单独收费。
        </p>
        <div className="field mt12">
          <label htmlFor="llm-provider">自定义方式</label>
          <select
            id="llm-provider"
            className="select"
            value={llm.provider === "openai" ? "openai" : "openai"}
            onChange={(e) =>
              setLlm({ ...llm, provider: e.target.value as LlmProvider })
            }
          >
            <option value="openai">OpenAI 兼容接口（Chat Completions 协议）</option>
          </select>
        </div>
        {llm.provider === "openai" && (
          <>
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
          </>
        )}
        <button className="btn btn-primary mt8" onClick={saveLlm}>
          <Save size={16} aria-hidden />
          保存模型配置
        </button>
      </div>

      {apiEnabled && state.auth && (
        <div className="card card-pad mt16">
          <h2 className="card-title">云端账号</h2>
          <div className="row-between">
            <span>
              已登录：<span className="strong">{state.auth.email}</span>
              {expiresAt ? (
                <span className="muted" style={{ marginLeft: 8 }}>
                  订阅到期：{new Date(expiresAt).toLocaleString()}
                </span>
              ) : null}
            </span>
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
