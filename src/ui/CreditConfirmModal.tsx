import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertTriangle, X, Zap } from "lucide-react";
import { getFeatureCredit, getFeatureCreditAmount } from "../domain/credits";
import { getQuota, quotaRemaining } from "../domain/entitlements";
import type { Plan } from "../domain/types";
import { useStore } from "../store/store";

export interface CreditConfirmOptions {
  featureId: string;
  featureName?: string;
  cost?: number;
  onUpgrade?: () => void;
}

type ConfirmFn = (opts: CreditConfirmOptions) => Promise<boolean>;

const CreditConfirmContext = createContext<ConfirmFn>(async () => true);

export function useCreditConfirm(): ConfirmFn {
  return useContext(CreditConfirmContext);
}

interface PendingConfirm {
  featureName: string;
  cost: number;
  onUpgrade?: () => void;
  resolve: (ok: boolean) => void;
}

/**
 * 全局算力积分扣除二次确认弹窗 Provider。
 * 所有会扣除积分的 AI 操作在发起请求前统一通过 useCreditConfirm() 弹出确认。
 */
export function CreditConfirmProvider({
  onUpgrade,
  children,
}: {
  onUpgrade?: () => void;
  children: ReactNode;
}) {
  const { state } = useStore();
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);
  pendingRef.current = pending;

  const closeWith = useCallback((ok: boolean) => {
    const cur = pendingRef.current;
    if (!cur) return;
    pendingRef.current = null;
    setPending(null);
    cur.resolve(ok);
  }, []);

  const confirm = useCallback<ConfirmFn>(
    (opts) => {
      const cost = opts.cost ?? getFeatureCreditAmount(opts.featureId);
      if (cost <= 0) return Promise.resolve(true);

      if (pendingRef.current) {
        pendingRef.current.resolve(false);
      }

      const rule = getFeatureCredit(opts.featureId);
      const featureName = opts.featureName ?? rule?.name ?? "AI 生成";

      return new Promise<boolean>((resolve) => {
        const next: PendingConfirm = {
          featureName,
          cost,
          onUpgrade: opts.onUpgrade ?? onUpgrade,
          resolve,
        };
        pendingRef.current = next;
        setPending(next);
      });
    },
    [onUpgrade],
  );

  useEffect(() => {
    if (!pending) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeWith(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending, closeWith]);

  const plan = state.plan as Plan;
  const quota = getQuota(plan, "content.generate", state.quotaOverride);
  const remaining = quotaRemaining(
    plan,
    "content.generate",
    state.generateCount,
    state.quotaOverride,
  );
  const insufficient = pending ? remaining < pending.cost : false;
  const afterRemaining = pending
    ? Math.max(0, Math.round((remaining - pending.cost) * 10) / 10)
    : remaining;

  return (
    <CreditConfirmContext.Provider value={confirm}>
      {children}

      {pending && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="credit-confirm-title"
          onClick={() => closeWith(false)}
          style={{ zIndex: 1100 }}
        >
          <div
            className="modal"
            style={{ maxWidth: 440, padding: 22, borderRadius: 14 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head" style={{ marginBottom: 12 }}>
              <div className="row" style={{ alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    background: insufficient
                      ? "rgba(220, 38, 38, 0.12)"
                      : "rgba(217, 119, 6, 0.14)",
                    color: insufficient ? "var(--danger, #dc2626)" : "#d97706",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  {insufficient ? <AlertTriangle size={16} /> : <Zap size={16} />}
                </div>
                <h2 id="credit-confirm-title" className="modal-title mb0" style={{ fontSize: 17 }}>
                  {insufficient ? "算力积分不足" : "确认扣除算力积分"}
                </h2>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => closeWith(false)}
                aria-label="取消"
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: "14px 16px",
                fontSize: 13.5,
                lineHeight: 1.7,
              }}
            >
              <div className="row-between">
                <span className="muted">执行功能</span>
                <span className="strong">{pending.featureName}</span>
              </div>
              <div className="row-between mt4">
                <span className="muted">本次将扣除</span>
                <span
                  className="strong"
                  style={{
                    fontSize: 15,
                    color: insufficient ? "var(--danger, #dc2626)" : "#d97706",
                  }}
                >
                  {pending.cost} 积分
                </span>
              </div>
              <div
                className="row-between mt8"
                style={{
                  borderTop: "1px solid var(--border)",
                  paddingTop: 8,
                  fontSize: 13,
                }}
              >
                <span className="muted">当前可用积分</span>
                <span>
                  <b>{remaining}</b> / {quota} 积分
                </span>
              </div>
              {!insufficient && (
                <div className="row-between mt4" style={{ fontSize: 13 }}>
                  <span className="muted">扣除后预计剩余</span>
                  <span className="strong">{afterRemaining} 积分</span>
                </div>
              )}
            </div>

            <p className="muted mt10 mb0" style={{ fontSize: 12 }}>
              {insufficient
                ? `本次操作需消耗 ${pending.cost} 积分，当前剩余不足，请升级套餐补充算力额度。`
                : "提示：若模型未配置或生成失败，系统不会扣除您的积分。"}
            </p>

            <div
              className="row mt16"
              style={{ justifyContent: "flex-end", gap: 8 }}
            >
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => closeWith(false)}
              >
                取消
              </button>
              {insufficient ? (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    const upgrade = pending.onUpgrade;
                    closeWith(false);
                    upgrade?.();
                  }}
                >
                  去升级套餐
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => closeWith(true)}
                >
                  确认执行
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </CreditConfirmContext.Provider>
  );
}
