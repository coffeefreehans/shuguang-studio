import { useState } from "react";
import { Info, Sparkles, X, Zap } from "lucide-react";
import { FEATURE_CREDIT_RULES } from "../domain/credits";
import { getQuota, quotaRemaining } from "../domain/entitlements";
import { PLAN_LABELS, type Plan } from "../domain/types";
import { useStore } from "../store/store";

interface CreditsRuleModalProps {
  onClose: () => void;
  onUpgrade?: () => void;
}

export function CreditsRuleModal({
  onClose,
  onUpgrade,
}: CreditsRuleModalProps) {
  const { state } = useStore();
  const [filterCat, setFilterCat] = useState<string>("all");

  const plan = state.plan as Plan;
  const used = state.generateCount;
  const quota = getQuota(plan, "content.generate", state.quotaOverride);
  const remaining = quotaRemaining(plan, "content.generate", used, state.quotaOverride);
  const percent = Math.min(100, Math.round((used / Math.max(1, quota)) * 100));

  const filteredRules = FEATURE_CREDIT_RULES.filter((r) => {
    if (r.id === "custom_key") return false;
    if (filterCat === "all") return true;
    if (filterCat === "free") return r.isFree;
    return r.category === filterCat;
  });

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal"
        style={{ maxWidth: 760, padding: 24, borderRadius: 16 }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="row-between" style={{ alignItems: "flex-start", marginBottom: 16 }}>
          <div>
            <div className="row" style={{ alignItems: "center", gap: 8 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #f59e0b, #ef4444)",
                  color: "#fff",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <Zap size={18} />
              </div>
              <h2 className="modal-title mb0" style={{ fontSize: 18 }}>
                算力积分明细与功能消耗规则
              </h2>
            </div>
            <p className="muted mt4" style={{ fontSize: 13 }}>
              按功能消耗积分，基础工具免费使用。
            </p>
          </div>
          <button className="btn-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        {/* 1. 当前用户积分资产卡 */}
        <div
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: "16px 18px",
            marginBottom: 20,
          }}
        >
          <div className="row-between" style={{ alignItems: "center", marginBottom: 12 }}>
            <div className="row" style={{ alignItems: "center", gap: 8 }}>
              <span className="strong" style={{ fontSize: 14 }}>
                我的算力资产
              </span>
              <span className="badge badge-blue">{PLAN_LABELS[plan]}</span>
            </div>
            <span className="muted" style={{ fontSize: 12 }}>
              每月自动重置周期
            </span>
          </div>

          <div
            className="grid grid-4"
            style={{ gap: 12, textAlign: "center", marginBottom: 12 }}
          >
            <div style={{ background: "var(--surface)", padding: "10px 8px", borderRadius: 8 }}>
              <div className="muted" style={{ fontSize: 12 }}>当前可用积分</div>
              <div
                className="strong"
                style={{
                  fontSize: 20,
                  color: remaining > 10 ? "var(--accent)" : "var(--danger)",
                  marginTop: 2,
                }}
              >
                {remaining}
              </div>
            </div>
            <div style={{ background: "var(--surface)", padding: "10px 8px", borderRadius: 8 }}>
              <div className="muted" style={{ fontSize: 12 }}>本月额度上限</div>
              <div className="strong" style={{ fontSize: 20, marginTop: 2 }}>
                {quota}
              </div>
            </div>
            <div style={{ background: "var(--surface)", padding: "10px 8px", borderRadius: 8 }}>
              <div className="muted" style={{ fontSize: 12 }}>本期已用积分</div>
              <div className="strong" style={{ fontSize: 20, marginTop: 2 }}>
                {used}
              </div>
            </div>
            <div style={{ background: "var(--surface)", padding: "10px 8px", borderRadius: 8 }}>
              <div className="muted" style={{ fontSize: 12 }}>额度使用率</div>
              <div className="strong" style={{ fontSize: 20, marginTop: 2 }}>
                {percent}%
              </div>
            </div>
          </div>

          <div className="quota-progress-track" style={{ height: 6, borderRadius: 3 }}>
            <div
              className="quota-progress-fill"
              style={{
                width: `${percent}%`,
                background: "linear-gradient(90deg, #3b82f6, #f59e0b)",
              }}
            />
          </div>
        </div>

        {/* 2. 积分价值与计费原则 */}
        <div
          style={{
            background: "rgba(59, 130, 246, 0.05)",
            border: "1px solid rgba(59, 130, 246, 0.2)",
            borderRadius: 10,
            padding: "12px 14px",
            fontSize: 12.5,
            lineHeight: 1.6,
            marginBottom: 20,
            color: "var(--text-2)",
          }}
        >
          <div className="row" style={{ alignItems: "center", gap: 6, fontWeight: 600, color: "var(--accent)", marginBottom: 4 }}>
            <Info size={15} />
            <span>积分折算与承诺规则</span>
          </div>
          <div>
            • <b>新人体验额度</b>：新注册用户即送 <b>100 积分</b>，可写约 6 篇 AI 笔记或体验 3 篇全流程创作；Pro 会员每月享 <b>1,000 积分</b>。
          </div>
          <div>
            • <b>四档清晰扣点</b>：调用官方 AI 时按功能层级扣点——轻量辅助（标题/选题/搜词/拆解/封面）<b>5 积分</b>，结构方案（定位/排版/配图）<b>10 积分</b>，笔记成稿 <b>15 积分</b>，一周 7 篇批量 <b>90 积分</b>；执行前弹窗确认，失败不扣分。
          </div>
          <div>
            • <b>永久免费项目</b>：账号诊断、账号体检、笔记复盘、本地模板/拆词、手动创作、3:4 高清 PNG 导出<b>永久 0 积分</b>。
          </div>
        </div>

        {/* 3. 分类过滤标签 */}
        <div className="row-between" style={{ alignItems: "center", marginBottom: 10 }}>
          <span className="strong" style={{ fontSize: 14 }}>
            各功能模块积分定额表
          </span>
          <div className="pill-group">
            {[
              { id: "all", label: "全部功能" },
              { id: "策划", label: "策划阶段" },
              { id: "创作", label: "创作阶段" },
              { id: "制作", label: "制作阶段" },
              { id: "复盘", label: "复盘诊断" },
              { id: "free", label: "完全免费" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                className={`pill ${filterCat === p.id ? "active" : ""}`}
                onClick={() => setFilterCat(p.id)}
                style={{ fontSize: 12, padding: "2px 10px" }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4. 消耗明细表格 */}
        <div
          style={{
            border: "1px solid var(--border)",
            borderRadius: 10,
            overflow: "hidden",
            maxHeight: 280,
            overflowY: "auto",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                <th style={{ padding: "8px 12px", width: "24%" }}>功能模块</th>
                <th style={{ padding: "8px 12px", width: "14%" }}>阶段</th>
                <th style={{ padding: "8px 12px", width: "20%" }}>预计消耗</th>
                <th style={{ padding: "8px 12px", width: "42%" }}>计费机制与功能说明</th>
              </tr>
            </thead>
            <tbody>
              {filteredRules.map((r, i) => (
                <tr
                  key={r.id}
                  style={{
                    borderBottom: i === filteredRules.length - 1 ? "none" : "1px solid var(--border)",
                    background: i % 2 === 0 ? "transparent" : "var(--surface-2)",
                  }}
                >
                  <td style={{ padding: "8px 12px", fontWeight: 600 }}>{r.name}</td>
                  <td style={{ padding: "8px 12px" }}>
                    <span className="badge" style={{ fontSize: 11 }}>{r.category}</span>
                  </td>
                  <td style={{ padding: "8px 12px" }}>
                    {r.isFree ? (
                      <span className="badge badge-green" style={{ fontSize: 11 }}>
                        免费
                      </span>
                    ) : (
                      <span className="badge badge-blue" style={{ fontSize: 11 }}>
                        {r.credits} 积分 / {r.unit}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: "8px 12px", fontSize: 12, color: "var(--text-2)" }}>
                    {r.description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 底部操作区 */}
        <div
          className="row-between mt16"
          style={{ alignItems: "center", justifyContent: "flex-end", borderTop: "1px solid var(--border)", paddingTop: 14 }}
        >
          <div className="row" style={{ gap: 10 }}>
            <button className="btn btn-sm" onClick={onClose}>
              我知道了
            </button>
            {onUpgrade && plan === "free" && (
              <button
                className="btn btn-sm btn-primary"
                onClick={() => {
                  onClose();
                  onUpgrade();
                }}
              >
                <Sparkles size={14} />
                <span>升级 Pro</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
