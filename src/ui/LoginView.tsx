import { useState, useEffect } from "react";
import { ArrowLeft, BarChart3, PenLine, Sparkles, X } from "lucide-react";
import { useStore } from "../store/store";
import { BrandLogo } from "./BrandLogo";
import { PasswordInput } from "./PasswordInput";
import {
  apiLogin,
  apiRegister,
  apiResetPassword,
  apiSendCode,
} from "../api/client";

const HIGHLIGHTS = [
  { icon: Sparkles, title: "11 个 AI 运营工具", desc: "选题、埋词、写作、封面排版一次搞定" },
  { icon: PenLine, title: "笔记成品直出", desc: "3:4 封面与多页图文，渲染后直接发布" },
  { icon: BarChart3, title: "数据驱动复盘", desc: "基准线对比定位问题，沉淀爆款规律" },
];

export interface LoginViewProps {
  isModal?: boolean;
  onClose?: () => void;
  onSuccess?: (token?: string) => void;
  initialNotice?: string;
}

export function LoginView({ isModal = false, onClose, onSuccess, initialNotice = "" }: LoginViewProps) {
  const { dispatch } = useStore();
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [devCodeHint, setDevCodeHint] = useState("");
  const [message, setMessage] = useState(initialNotice);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  async function handleSendCode() {
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("请输入有效的邮箱地址");
      return;
    }
    setError("");
    setMessage("");
    setSendingCode(true);
    try {
      const codeType = mode === "register" ? "register" : "reset";
      const res = await apiSendCode(trimmed, codeType);
      setMessage(res.message || "验证码已成功发送至邮箱，请查收！");
      setDevCodeHint(res.code || "");
      setCountdown(60);
    } catch (e) {
      setError(e instanceof Error ? e.message : "验证码发送失败，请稍后重试");
    } finally {
      setSendingCode(false);
    }
  }

  function applyAuthSession(token: string, user: Awaited<ReturnType<typeof apiLogin>>["user"]) {
    dispatch({
      type: "setAuth",
      auth: { token, email: user.email },
    });
    dispatch({ type: "setPlan", plan: user.plan });
    dispatch({
      type: "setGenerate",
      count: user.generateCount,
      quotaOverride: user.quotaOverride ?? null,
    });
    dispatch({
      type: "setUserMeta",
      models: user.models,
      defaultModel: user.defaultModel,
      canChooseModel: user.canChooseModel,
      quotaOverride: user.quotaOverride ?? null,
    });
    onSuccess?.(token);
  }

  async function submit() {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const trimmedEmail = email.trim().toLowerCase();
      if (mode === "login") {
        const res = await apiLogin(trimmedEmail, password);
        applyAuthSession(res.token, res.user);
        return;
      } else if (mode === "register") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
          setError("请输入有效的邮箱地址");
          return;
        }
        if (password.length < 6) {
          setError("密码至少 6 位");
          return;
        }
        if (!confirmPassword) {
          setError("请再次输入确认密码");
          return;
        }
        if (password !== confirmPassword) {
          setError("两次输入的密码不一致，请核对");
          return;
        }
        const codeTrimmed = verificationCode.trim();
        if (!/^\d{6}$/.test(codeTrimmed)) {
          setError("请输入 6 位数字验证码");
          return;
        }
        const res = await apiRegister(trimmedEmail, password, confirmPassword, codeTrimmed);
        applyAuthSession(res.token, res.user);
        return;
      } else if (mode === "forgot") {
        const codeTrimmed = verificationCode.trim();
        if (!/^\d{6}$/.test(codeTrimmed)) {
          setError("请输入 6 位数字验证码");
          return;
        }
        if (newPassword.length < 6) {
          setError("新密码至少 6 位");
          return;
        }
        if (newPassword !== confirmPassword) {
          setError("两次输入的新密码不一致，请核对");
          return;
        }
        const res = await apiResetPassword(
          { email: trimmedEmail, code: codeTrimmed },
          newPassword,
        );
        if (res.token && res.user) {
          // 重置成功直接自动登录，无缝进入工作台
          applyAuthSession(res.token, res.user);
          return;
        }
        setMessage("密码重置成功，请直接登录");
        setPassword(newPassword);
        setTimeout(() => {
          setMode("login");
        }, 1000);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请重试");
    } finally {
      setLoading(false);
    }
  }

  function switchMode(next: "login" | "register" | "forgot") {
    setMode(next);
    setError("");
    setMessage("");
    setVerificationCode("");
    setConfirmPassword("");
    setNewPassword("");
    setDevCodeHint("");
    setCountdown(0);
  }

  const verificationCodeBlock = (
    <div className="field">
      <label htmlFor="login-code">6 位数字验证码</label>
      <div style={{ display: "flex", gap: "8px" }}>
        <input
          id="login-code"
          className="input"
          type="text"
          inputMode="numeric"
          maxLength={6}
          placeholder="输入 6 位数字验证码"
          value={verificationCode}
          onChange={(e) => setVerificationCode(e.target.value.trim())}
          onKeyDown={(e) => e.key === "Enter" && mode === "register" && submit()}
          style={{ flex: 1, letterSpacing: "2px", fontWeight: 600 }}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleSendCode}
          disabled={sendingCode || countdown > 0 || !email.trim() || !email.includes("@")}
          style={{ whiteSpace: "nowrap", minWidth: "115px", padding: "0 12px", fontSize: 13 }}
        >
          {sendingCode ? "发送中…" : countdown > 0 ? `${countdown}s 后重发` : "获取验证码"}
        </button>
      </div>
      {devCodeHint && (
        <div style={{ fontSize: 12, marginTop: 6, color: "var(--accent)", background: "rgba(37, 99, 235, 0.08)", padding: "6px 10px", borderRadius: "6px" }}>
          <span>💡 模拟测试环境验证码：</span>
          <button
            type="button"
            className="btn-text"
            style={{ fontWeight: "bold", textDecoration: "underline", color: "var(--accent)" }}
            onClick={() => setVerificationCode(devCodeHint)}
          >
            {devCodeHint} (点击填入)
          </button>
        </div>
      )}
    </div>
  );

  const formContent = (
    <div className="login-card" style={isModal ? { maxWidth: 460, margin: "0 auto", border: "none", boxShadow: "none", padding: "16px 8px" } : undefined}>
      {isModal && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BrandLogo size={28} />
            <div style={{ fontWeight: 700, fontSize: 16 }}>薯光 · Rednote Studio</div>
          </div>
          {onClose && (
            <button className="bm-btn-ghost-sm" onClick={onClose} aria-label="关闭" style={{ padding: "4px 8px" }}>
              <X size={18} />
            </button>
          )}
        </div>
      )}
      {!isModal && (
        <div className="login-brand-sm">
          <BrandLogo size={32} />
          <div className="strong" style={{ fontSize: 16 }}>薯光</div>
        </div>
      )}
          {mode === "forgot" && (
            <button
              type="button"
              className="auth-back-link"
              onClick={() => switchMode("login")}
            >
              <ArrowLeft size={14} aria-hidden />
              <span>返回登录</span>
            </button>
          )}

          <h2 className="login-heading">
            {mode === "login"
              ? "欢迎回来"
              : mode === "register"
                ? "创建账号"
                : "找回密码"}
          </h2>
          <p className="muted" style={{ fontSize: 13, margin: "4px 0 20px" }}>
            {mode === "login"
              ? "登录你的工作台，继续内容运营"
              : mode === "register"
                ? "注册即送免费额度，需通过邮箱验证码完成验证"
                : "验证码将发送至您的注册邮箱，验证后直接重置密码并自动登录"}
          </p>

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
              onKeyDown={(e) => e.key === "Enter" && mode === "login" && submit()}
            />
          </div>

          {(mode === "login" || mode === "register") && (
            <div className="field">
              <div className="row-between">
                <label htmlFor="login-password">密码</label>
                {mode === "login" && (
                  <button
                    type="button"
                    className="btn-text"
                    onClick={() => switchMode("forgot")}
                  >
                    忘记密码？
                  </button>
                )}
              </div>
              <PasswordInput
                id="login-password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "register" ? "设置至少 6 位密码" : "输入密码"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && mode === "login" && submit()}
              />
            </div>
          )}

          {mode === "register" && (
            <>
              <div className="field">
                <label htmlFor="register-confirm-password">确认密码</label>
                <PasswordInput
                  id="register-confirm-password"
                  autoComplete="new-password"
                  placeholder="再次输入密码确认"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                {confirmPassword && password !== confirmPassword && (
                  <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 4 }}>
                    两次输入的密码不一致
                  </div>
                )}
              </div>
              {verificationCodeBlock}
            </>
          )}

          {mode === "forgot" && (
            <>
              {verificationCodeBlock}

              <div className="field">
                <label htmlFor="reset-new-password">设置新密码</label>
                <PasswordInput
                  id="reset-new-password"
                  autoComplete="new-password"
                  placeholder="设置至少 6 位新密码"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="reset-confirm-password">再次确认新密码</label>
                <PasswordInput
                  id="reset-confirm-password"
                  autoComplete="new-password"
                  placeholder="再次输入新密码确认"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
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
              <div>{error}</div>
              {mode === "register" && error.includes("已注册") && (
                <button
                  type="button"
                  className="btn btn-sm btn-block mt8"
                  style={{ background: "var(--surface)", color: "var(--text)" }}
                  onClick={() => switchMode("login")}
                >
                  去登录此账号 →
                </button>
              )}
              {mode === "forgot" && error.includes("尚未注册") && (
                <button
                  type="button"
                  className="btn btn-sm btn-block mt8"
                  style={{ background: "var(--surface)", color: "var(--text)" }}
                  onClick={() => switchMode("register")}
                >
                  去注册此邮箱账号 →
                </button>
              )}
            </div>
          )}

          <button
            className="btn btn-primary btn-block"
            style={{ marginTop: 8 }}
            onClick={submit}
            disabled={
              loading ||
              (mode === "login" && (!email.trim() || !password)) ||
              (mode === "register" &&
                (!email.trim() || !password || !confirmPassword || !verificationCode.trim())) ||
              (mode === "forgot" && (!email.trim() || !verificationCode.trim() || !newPassword || !confirmPassword))
            }
          >
            {loading
              ? "处理中…"
              : mode === "login"
                ? "登录"
                : mode === "register"
                  ? "注册并登录"
                  : "重置密码并进入工作台"}
          </button>

          <div className="auth-switch-row">
            {mode === "login" && (
              <>
                <span>还没有账号？</span>
                <button type="button" className="btn-text" onClick={() => switchMode("register")}>
                  立即注册
                </button>
              </>
            )}
            {mode === "register" && (
              <>
                <span>已有账号？</span>
                <button type="button" className="btn-text" onClick={() => switchMode("login")}>
                  返回登录
                </button>
              </>
            )}
            {mode === "forgot" && (
              <>
                <span>想起密码了？</span>
                <button type="button" className="btn-text" onClick={() => switchMode("login")}>
                  返回登录
                </button>
                <span className="auth-switch-sep">·</span>
                <button type="button" className="btn-text" onClick={() => switchMode("register")}>
                  注册新账号
                </button>
              </>
            )}
          </div>

          <p className="muted" style={{ fontSize: 12, textAlign: "center", margin: "14px 0 0" }}>
            支持电脑端与安卓手机端无缝协同，笔记资产自动云端同步
          </p>
        </div>
  );

  if (isModal) {
    return (
      <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ zIndex: 1000 }}>
        <div
          className="modal"
          style={{ maxWidth: 480, padding: "20px 24px", maxHeight: "90vh", overflowY: "auto" }}
        >
          {formContent}
        </div>
      </div>
    );
  }

  return (
    <div className="login-page">
      <aside className="login-hero" aria-hidden>
        <div className="login-hero-inner">
          <div className="brand" style={{ padding: 0, margin: 0, border: "none" }}>
            <BrandLogo size={40} />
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

      <main className="login-form-wrap">
        {formContent}
      </main>
    </div>
  );
}
