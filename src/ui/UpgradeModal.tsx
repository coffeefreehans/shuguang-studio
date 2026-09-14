import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import type { Plan } from "../domain/types";
import { PLAN_LABELS } from "../domain/types";
import { hasCapability, type Capability } from "../domain/entitlements";
import {
  PRO_PERIODS,
  monthlyEquivalentCents,
  type PeriodMeta,
} from "../domain/billing";
import {
  apiCheckout,
  apiCreatePay,
  apiEnabled,
  apiGetOrder,
  apiSubscribe,
  apiTriggerWebhook,
} from "../api/client";
import { useStore } from "../store/store";
import { BILLING_ENABLED, DEPLOYMENT_MODE } from "../config";

const COMPARISON_PLANS: Plan[] = ["free", "pro"];

const ROWS: Array<{ cap: Capability; label: string }> = [
  { cap: "account.multiple", label: "多账号档案" },
  { cap: "content.batch", label: "批量生成" },
  { cap: "publish.queue", label: "发布队列与排期" },
  { cap: "review.advanced", label: "高级复盘建议" },
];

function yuan(cents: number): string {
  const v = cents / 100;
  return Number.isInteger(v) ? `${v}` : v.toFixed(1);
}

export function UpgradeModal({
  current,
  onClose,
  notify,
}: {
  current: Plan;
  onClose: () => void;
  notify: (msg: string) => void;
}) {
  const { state, dispatch } = useStore();
  const [period, setPeriod] = useState<PeriodMeta>(PRO_PERIODS[0]);
  const [channel, setChannel] = useState<"wechat" | "alipay" | "mock">("wechat");
  const [payInfo, setPayInfo] = useState<{
    orderId: string;
    qrCodeUrl: string;
    channel: string;
    expireAt?: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const canSubscribe = apiEnabled && !!state.auth;

  // 轮询订单支付状态
  useEffect(() => {
    if (!payInfo?.orderId || !state.auth?.token) return;
    const token = state.auth.token;
    const timer = setInterval(async () => {
      try {
        const res = await apiGetOrder(token, payInfo.orderId);
        if (res.order.status === "paid") {
          clearInterval(timer);
          dispatch({ type: "setPlan", plan: "pro" });
          dispatch({ type: "setGenerate", count: 0 });
          notify("恭喜，已成功开通 Pro 专业版！");
          onClose();
        }
      } catch {}
    }, 2000);
    return () => clearInterval(timer);
  }, [payInfo?.orderId, state.auth?.token, dispatch, notify, onClose]);

  async function startPay() {
    if (!canSubscribe || !state.auth) return;
    setError("");
    setLoading(true);
    try {
      if (channel === "mock") {
        // 沙箱体验通道
        const res = await apiSubscribe(state.auth.token, "pro", period.id);
        dispatch({ type: "setPlan", plan: res.user.plan });
        dispatch({ type: "setGenerate", count: res.user.generateCount });
        notify(res.message);
        onClose();
        return;
      }
      // 商业网关订单流程
      const order = await apiCheckout(state.auth.token, "pro", period.id, channel);
      const pay = await apiCreatePay(state.auth.token, order.orderId, channel);
      setPayInfo({
        orderId: pay.orderId,
        qrCodeUrl: pay.qrCodeUrl,
        channel: pay.channel,
        expireAt: pay.expireAt,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "发起支付失败");
    } finally {
      setLoading(false);
    }
  }

  async function simulateSuccess() {
    if (!payInfo?.orderId || !state.auth?.token) return;
    try {
      await apiTriggerWebhook(state.auth.token, payInfo.orderId);
      dispatch({ type: "setPlan", plan: "pro" });
      dispatch({ type: "setGenerate", count: 0 });
      notify("模拟支付成功，订阅已激活！");
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "履约异常");
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="升级 Pro">
      <div className="modal">
        <div className="modal-head">
          <h2 className="modal-title">升级 Pro 专业版</h2>
          <button className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} aria-hidden />
          </button>
        </div>

        <p className="muted" style={{ fontSize: 13 }}>
          当前运行模式：{DEPLOYMENT_MODE === "cloud" ? "云端" : "Community 自部署"}。
          {canSubscribe
            ? " 已登录，选择周期点击即开通（模拟支付）。"
            : " 订阅能力由云端版提供。"}
        </p>

        <div className="period-grid mt12" role="radiogroup" aria-label="订阅周期">
          {PRO_PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={period.id === p.id}
              className={`period-card ${period.id === p.id ? "active" : ""}`}
              onClick={() => setPeriod(p)}
            >
              {p.badge && <span className="period-badge">{p.badge}</span>}
              <span className="period-label">{p.label}</span>
              <span className="period-price">
                ¥{yuan(p.priceCents)}
                {p.months > 1 && (
                  <span className="muted" style={{ fontSize: 12 }}>
                    {" / "}{p.months} 个月
                  </span>
                )}
              </span>
              <span className="period-sub">
                {p.months > 1
                  ? `折合 ¥${yuan(monthlyEquivalentCents(p))}/月`
                  : "按月订阅，随时停"}
              </span>
            </button>
          ))}
        </div>

        <div className="table-wrap mt12">
          <table className="table">
            <thead>
              <tr>
                <th>能力</th>
                {COMPARISON_PLANS.map((p) => (
                  <th key={p}>
                    {PLAN_LABELS[p]}
                    <div style={{ fontWeight: 400, fontSize: 11 }}>
                      {p === "free" ? "免费" : `¥${yuan(monthlyEquivalentCents(period))}/月 起`}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.cap}>
                  <td>{row.label}</td>
                  {COMPARISON_PLANS.map((p) => (
                    <td key={p}>
                      {hasCapability(p, row.cap) ? (
                        <Check size={16} style={{ color: "#15803d" }} aria-label="支持" />
                      ) : (
                        <span className="muted" aria-label="不支持">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 支付方式与收银台 */}
        <div className="mt16">
          {canSubscribe ? (
            <>
              {error && (
                <div className="strong" style={{ color: "var(--danger)", marginBottom: 12 }} role="alert">
                  {error}
                </div>
              )}

              {!payInfo ? (
                <>
                  <div className="field" style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 13, fontWeight: 600, display: "block", marginBottom: 6 }}>
                      选择支付方式
                    </label>
                    <div className="pill-group">
                      <button
                        type="button"
                        className={`pill ${channel === "wechat" ? "active" : ""}`}
                        onClick={() => setChannel("wechat")}
                      >
                        微信支付
                      </button>
                      <button
                        type="button"
                        className={`pill ${channel === "alipay" ? "active" : ""}`}
                        onClick={() => setChannel("alipay")}
                      >
                        支付宝
                      </button>
                      <button
                        type="button"
                        className={`pill ${channel === "mock" ? "active" : ""}`}
                        onClick={() => setChannel("mock")}
                      >
                        沙箱一键开通
                      </button>
                    </div>
                  </div>

                  <button
                    className="btn btn-primary btn-block"
                    onClick={startPay}
                    disabled={loading}
                  >
                    {loading
                      ? "生成收银台中…"
                      : channel === "mock"
                        ? `沙箱一键开通 Pro · ¥${yuan(period.priceCents)}`
                        : `立即支付 ¥${yuan(period.priceCents)} (${channel === "alipay" ? "支付宝" : "微信支付"})`}
                  </button>
                </>
              ) : (
                <div className="card card-pad" style={{ textAlign: "center", background: "var(--surface-sunken)" }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 8px" }}>
                    {channel === "alipay" ? "请使用支付宝扫码" : "请使用微信扫码"}
                  </h3>
                  <div style={{ margin: "12px auto", width: 220, height: 220, background: "#fff", padding: 8, borderRadius: 12, border: "1px solid var(--border)" }}>
                    <img src={payInfo.qrCodeUrl} alt="支付二维码" style={{ width: "100%", height: "100%" }} />
                  </div>
                  <p className="muted" style={{ fontSize: 12, margin: "4px 0 12px" }}>
                    订单号：{payInfo.orderId} · 扫码后系统将自动完成履约
                  </p>
                  <div className="row" style={{ gap: 8, justifyContent: "center" }}>
                    <button className="btn btn-sm" onClick={() => setPayInfo(null)}>
                      切换其他方式
                    </button>
                    <button className="btn btn-sm btn-primary" onClick={simulateSuccess}>
                      测试：模拟支付回调完成
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <button className="btn btn-primary btn-block" disabled>
              {BILLING_ENABLED ? "前往订阅" : "云端订阅：请先登录账号"}
            </button>
          )}
          <p className="muted mt8" style={{ fontSize: 12 }}>
            当前套餐：{PLAN_LABELS[current]}。同套餐续费从到期日自动顺延，剩余天数不浪费。
            支持电脑网页端与安卓手机端订阅状态实时同步。
          </p>
        </div>
      </div>
    </div>
  );
}
