import { useState } from "react";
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
  apiEnabled,
  apiStripeCheckout,
} from "../api/client";
import { stripePriceCents } from "../domain/billing";
import { useStore } from "../store/store";
import { BILLING_ENABLED } from "../config";

const COMPARISON_PLANS: Plan[] = ["free", "pro"];

const ROWS: Array<{ cap: Capability | "credits"; label: string }> = [
  { cap: "credits", label: "每月算力积分" },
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
}: {
  current: Plan;
  onClose: () => void;
}) {
  const { state } = useStore();
  const [period, setPeriod] = useState<PeriodMeta>(PRO_PERIODS[0]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const canSubscribe = apiEnabled && !!state.auth;

  async function startStripeCheckout() {
    if (!canSubscribe || !state.auth) return;
    setError("");
    setLoading(true);
    try {
      const res = await apiStripeCheckout(state.auth.token, {
        plan: "pro",
        period: period.id,
      });
      window.location.href = res.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "发起支付失败");
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="升级 Pro">
      <div className="modal" style={{ maxWidth: 620 }}>
        <div className="modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 className="modal-title">升级 Pro 专业算力版</h2>
            <span className="badge badge-blue">独占高并发加速</span>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} aria-hidden />
          </button>
        </div>

        <p className="muted" style={{ fontSize: 13, margin: "4px 0 12px" }}>
          解锁小红书全链路 11 大工坊高级 AI 能力，获得专享高并发算力通道与自动化排期。
          {canSubscribe
            ? " 当前已登录，选择周期后通过 Stripe 国际标准安全支付。"
            : " 请先登录账号以绑定您的云端订阅。"}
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
                      {row.cap === "credits" ? (
                        <span style={{ fontWeight: 600, color: p === "pro" ? "var(--primary)" : "inherit" }}>
                          {p === "free" ? "50 积分 (试用)" : "1,000 积分 / 月"}
                        </span>
                      ) : hasCapability(p, row.cap) ? (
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

        {/* Stripe 支付 */}
        <div className="mt16">
          {canSubscribe ? (
            <>
              {error && (
                <div className="strong" style={{ color: "var(--danger)", marginBottom: 12 }} role="alert">
                  {error}
                </div>
              )}

              <button
                className="btn btn-primary btn-block"
                onClick={startStripeCheckout}
                disabled={loading}
              >
                {loading
                  ? "正在跳转 Stripe 收银台…"
                  : "前往 Stripe 支付 Pro · $" + (stripePriceCents(period.id) / 100).toFixed(2) + "（" + period.label + "）"}
              </button>
              <p className="muted mt8" style={{ fontSize: 12, textAlign: "center" }}>
                跳转至 Stripe 托管收银台完成卡支付，支付成功后自动回到本站开通订阅。
              </p>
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
