import { useState } from "react";
import { Check, RefreshCw, Sparkles, X } from "lucide-react";
import type { Plan } from "../domain/types";
import { PLAN_LABELS } from "../domain/types";
import {
  PRO_PERIODS,
  getPeriod,
  monthlyEquivalentCents,
  stripePriceCents,
  type BillingPeriod,
  type PeriodMeta,
} from "../domain/billing";
import {
  apiEnabled,
  apiStripeCheckout,
} from "../api/client";
import { useStore } from "../store/store";
import { BILLING_ENABLED } from "../config";

const COMPARISON_PLANS: Plan[] = ["free", "pro"];

interface FeatureRow {
  label: string;
  free: string | boolean;
  pro: string | boolean;
}

const ROWS: FeatureRow[] = [
  {
    label: "每月算力积分",
    free: "100 积分 (试用)",
    pro: "1,000 积分 / 月",
  },
  {
    label: "一键批量生成 (7篇)",
    free: false,
    pro: true,
  },
  {
    label: "AI 智能复盘与改写建议",
    free: false,
    pro: true,
  },
  {
    label: "11 大爆款运营工坊",
    free: "共享通道",
    pro: "专享高并发通道",
  },
];

function yuan(cents: number): string {
  const v = cents / 100;
  return Number.isInteger(v) ? `${v}` : v.toFixed(1);
}

export function UpgradeModal({
  current: _current,
  initialPeriod,
  onRequestLogin,
  onClose,
}: {
  current: Plan;
  initialPeriod?: BillingPeriod;
  onRequestLogin?: () => void;
  onClose: () => void;
}) {
  const { state } = useStore();
  const [period, setPeriod] = useState<PeriodMeta>(() =>
    initialPeriod ? getPeriod(initialPeriod) : (PRO_PERIODS[1] ?? PRO_PERIODS[0]),
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const canSubscribe = apiEnabled && !!state.auth;

  async function handleCheckout() {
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
      setError(e instanceof Error ? e.message : "发起支付失败，请稍后重试");
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="升级 Pro">
      <div className="modal" style={{ maxWidth: 620 }}>
        <div className="modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 className="modal-title" style={{ fontSize: 20, fontWeight: 700 }}>升级 Pro 专业算力版</h2>
            <span className="badge badge-blue" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Sparkles size={13} />
              独占高并发加速
            </span>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} aria-hidden />
          </button>
        </div>

        <p className="muted" style={{ fontSize: 13, margin: "6px 0 14px", lineHeight: 1.5 }}>
          解锁小红书全链路 11 大工坊高级 AI 创作能力，专享高并发算力通道。
          {canSubscribe
            ? " 当前已登录，选择订阅周期后即可在线快捷开通。"
            : " 请先登录账号以绑定您的云端订阅与算力权益。"}
        </p>

        {/* 周期选择卡片 */}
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
                  <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>
                    {" / "}{p.months} 个月
                  </span>
                )}
              </span>
              <span className="period-sub">
                {p.months > 1
                  ? `折合 ¥${yuan(monthlyEquivalentCents(p))}/月`
                  : "按月灵活订阅，随时退订"}
              </span>
            </button>
          ))}
        </div>

        {/* 真实权益对比表格 */}
        <div className="table-wrap mt12">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: "40%" }}>权益与功能</th>
                {COMPARISON_PLANS.map((p) => (
                  <th key={p} style={{ width: "30%", textAlign: "center" }}>
                    <div style={{ fontWeight: 700, color: p === "pro" ? "var(--primary)" : "inherit" }}>
                      {PLAN_LABELS[p]}
                    </div>
                    <div style={{ fontWeight: 400, fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                      {p === "free" ? "免费试用" : `¥${yuan(monthlyEquivalentCents(period))}/月 起`}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <td style={{ fontWeight: 500 }}>{row.label}</td>
                  <td style={{ textAlign: "center" }}>
                    {typeof row.free === "boolean" ? (
                      row.free ? (
                        <Check size={16} style={{ color: "#16a34a", margin: "0 auto" }} aria-label="支持" />
                      ) : (
                        <span className="muted" aria-label="不支持">—</span>
                      )
                    ) : (
                      <span style={{ fontSize: 13, color: "var(--muted)" }}>{row.free}</span>
                    )}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    {typeof row.pro === "boolean" ? (
                      row.pro ? (
                        <Check size={16} style={{ color: "#16a34a", margin: "0 auto" }} aria-label="支持" />
                      ) : (
                        <span className="muted" aria-label="不支持">—</span>
                      )
                    ) : (
                      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--primary)" }}>{row.pro}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 支付操作区 */}
        <div className="mt16">
          {canSubscribe ? (
            <>
              {error && (
                <div className="strong" style={{ color: "var(--danger)", marginBottom: 12, fontSize: 13 }} role="alert">
                  {error}
                </div>
              )}

              <button
                className="btn btn-primary btn-block"
                style={{
                  height: 44,
                  fontSize: 15,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  boxShadow: "0 4px 14px rgba(255, 36, 66, 0.25)",
                }}
                onClick={handleCheckout}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <RefreshCw className="spin" size={16} />
                    正在前往安全收银台…
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    立即开通 Pro · ¥{yuan(period.priceCents)}（{period.label}）
                  </>
                )}
              </button>
              <p className="muted" style={{ fontSize: 12, textAlign: "center", margin: "8px 0 0" }}>
                将跳转 Stripe 托管收银台，按美元实时汇率结算（实付 ${(stripePriceCents(period.id) / 100).toFixed(2)} USD）
              </p>
            </>
          ) : onRequestLogin ? (
            <button
              className="btn btn-primary btn-block"
              style={{ height: 44, fontSize: 15, fontWeight: 700 }}
              onClick={onRequestLogin}
            >
              请先登录账号后开通
            </button>
          ) : (
            <button className="btn btn-primary btn-block" style={{ height: 44, fontSize: 15 }} disabled>
              {BILLING_ENABLED ? "前往开通" : "云端订阅：请先登录账号"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
