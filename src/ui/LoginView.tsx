import { useState } from "react";
import { BarChart3, PenLine, Sparkles } from "lucide-react";
import { useStore } from "../store/store";
import {
  apiForgotPassword,
  apiLogin,
  apiRegister,
  apiResetPassword,
} from "../api/client";

const HIGHLIGHTS = [
  { icon: Sparkles, title: "11 个 AI 运营工具", desc: "选题、埋词、写作、封面排版一次搞定" },
  { icon: PenLine, title: "笔记成品直出", desc: "3:4 封面与多页图文，渲染后直接发布" },
  { icon: BarChart3, title: "数据驱动复盘", desc: "基准线对比定位问题，沉淀爆款规律" },
];

export function LoginView() {
  const { dispatch } = useStore();
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      if (mode === "login" || mode === "register") {
        const res =
          mode === "login"
            ? await apiLogin(email, password)
            : await apiRegister(email, password);
        dispatch({
          type: "setAuth",
          auth: { token: res.token, email: res.user.email },
        });
        dispatch({ type: "setPlan", plan: res.user.plan });
        dispatch({ type: "setGenerate", count: res.user.generateCount });
        dispatch({
          type: "setUserMeta",
          models: res.user.models,
          defaultModel: res.user.defaultModel,
          canChooseModel: res.user.canChooseModel,
        });
      } else if (mode === "forgot") {
        const res = await apiForgotPassword(email);
        setMessage(res.message);
        if (res.token) {
          setResetToken(res.token);
          setMode("reset");
        }
      } else if (mode === "reset") {
        const res = await apiResetPassword(resetToken, newPassword);
        setMessage(res.message);
        setPassword(newPassword);
        setTimeout(() => {
          setMode("login");
          setMessage("密码重置成功，请直接点击登录");
        }, 1200);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      {/* 品牌展示区（桌面端显示） */}
      <aside className="login-hero" aria-hidden>
        <div className="login-hero-inner">
          <div className="brand" style={{ padding: 0, margin: 0, border: "none" }}>
            <div className="brand-mark">薯</div>
            <div>
              <div className="brand-name" style={{ color: "#fff" }}>薯光</div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.72)" }}>小红书 AI 运营台</div>
            </div>
          </div>
          <h1 className="login-hero-title">
            从选题到复盘，
            <br />
            一个工作台跑通小红书增长。
          </h1>
          <ul className="login-hero-list">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title}>
                <span className="login-hero-icon">
                  <h.icon size={17} aria-hidden />
                </span>
                <span>
                  <strong>{h.title}</strong>
                  <em>{h.desc}</em>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* 表单区 */}
      <main className="login-form-wrap">
        <div className="login-card">
          <div className="login-brand-sm">
            <div className="brand-mark">薯</div>
            <div className="strong" style={{ fontSize: 16 }}>薯光</div>
          </div>
          <h2 className="login-heading">
            {mode === "login"
              ? "欢迎回来"
              : mode === "register"
                ? "创建账号"
                : mode === "forgot"
                  ? "找回密码"
                  : "设置新密码"}
          </h2>
          <p className="muted" style={{ fontSize: 13, margin: "4px 0 18px" }}>
            {mode === "login"
              ? "登录你的工作台，继续内容运营"
              : mode === "register"
                ? "注册即送免费额度，数据自动云端同步"
                : mode === "forgot"
                  ? "输入注册邮箱，生成重置凭证"
                  : "请输入新密码完成重置"}
          </p>

          <div className="pill-group" style={{ marginBottom: 18 }}>
            <button
              type="button"
              className={`pill ${mode === "login" ? "active" : ""}`}
              onClick={() => {
                setMode("login");
                setError("");
                setMessage("");
              }}
            >
              登录
            </button>
            <button
              type="button"
              className={`pill ${mode === "register" ? "active" : ""}`}
              onClick={() => {
                setMode("register");
                setError("");
                setMessage("");
              }}
            >
              注册
            </button>
            <button
              type="button"
              className={`pill ${mode === "forgot" || mode === "reset" ? "active" : ""}`}
              onClick={() => {
                setMode("forgot");
                setError("");
                setMessage("");
              }}
            >
              找回密码
            </button>
          </div>

          {mode !== "reset" && (
            <div className="field">
              <label htmlFor="login-email">邮箱</label>
              <input
                id="login-email"
                className="input"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submit()}
              />
            </div>
          )}

          {(mode === "login" || mode === "register") && (
            <div className="field">
              <div className="row-between">
                <label htmlFor="login-password">密码</label>
                {mode === "login" && (
                  <button
                    type="button"
                    className="btn-text"
                    style={{ fontSize: 12, color: "var(--accent)" }}
                    onClick={() => {
                      setMode("forgot");
                      setError("");
                      setMessage("");
                    }}
                  >
                    忘记密码？
                  </button>
                )}
              </div>
              <input
                id="login-password"
                className="input"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "register" ? "至少 6 位" : "输入密码"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submit()}
              />
            </div>
          )}

          {mode === "reset" && (
            <>
              <div className="field">
                <label htmlFor="reset-token">重置令牌</label>
                <input
                  id="reset-token"
                  className="input"
                  placeholder="重置凭证 Token"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="reset-new-password">新密码</label>
                <input
                  id="reset-new-password"
                  className="input"
                  type="password"
                  placeholder="设置至少 6 位新密码"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
                />
              </div>
            </>
          )}

          {message && (
            <div className="badge badge-green" style={{ marginBottom: 12, display: "block", textAlign: "center", padding: "8px" }}>
              {message}
            </div>
          )}

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button
            className="btn btn-primary btn-block"
            style={{ marginTop: 8 }}
            onClick={submit}
            disabled={
              loading ||
              (mode === "login" && (!email.trim() || !password)) ||
              (mode === "register" && (!email.trim() || !password)) ||
              (mode === "forgot" && !email.trim()) ||
              (mode === "reset" && (!resetToken.trim() || !newPassword))
            }
          >
            {loading
              ? "处理中…"
              : mode === "login"
                ? "登录"
                : mode === "register"
                  ? "注册并登录"
                  : mode === "forgot"
                    ? "获取重置凭证"
                    : "重置密码并登录"}
          </button>

          <p className="muted" style={{ fontSize: 12, textAlign: "center", margin: "14px 0 0" }}>
            支持电脑端与安卓手机端无缝协同，笔记资产自动云端同步
          </p>
        </div>
      </main>
    </div>
  );
}
