import { useState } from "react";
import { Info, Sparkles, X, Zap } from "lucide-react";
import { FEATURE_CREDIT_RULES } from "../domain/credits";
import { getQuota, quotaRemaining } from "../domain/entitlements";
import { PLAN_LABELS, type Plan } from "../domain/types";
import { useStore } from "../store/store";

interface CreditsRuleModalProps {
  onClose: () => void;
  onUpgrade?: () => void;
  onOpenSettings?: () => void;
}

export function CreditsRuleModal({
  onClose,
  onUpgrade,
  onOpenSettings,
}: CreditsRuleModalProps) {
  const { state } = useStore();
  const [filterCat, setFilterCat] = useState<string>("all");

  const plan = state.plan as Plan;
  const isCustomKey = state.llmConfig.provider === "openai";
  const used = state.generateCount;
  const quota = getQuota(plan, "content.generate");
  const remaining = quotaRemaining(plan, "content.generate", used);
  const percent = Math.min(100, Math.round((used / Math.max(1, quota)) * 100));

  const filteredRules = FEATURE_CREDIT_RULES.filter((r) => {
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
              透明计费 · 按业务交付价值整数扣除 · 规则引擎与自建 Key 零消耗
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
              {isCustomKey && (
                <span className="badge badge-green">已开启自建 Key · 免扣平台积分</span>
              )}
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
            • <b>标准折算率</b>：<strong>100 积分 = 1 元人民币</strong>。新注册用户即送 <b>100 积分</b>，可满足 5 篇完整笔记成稿或 10~20 次爆款灵感策划。
          </div>
          <div>
            • <b>业务价值整数扣点</b>：调用官方 AI 大模型时，按交付价值整数扣除（标题 5 积分、选题 10 积分、成稿 20 积分、定位 50 积分、批量 120 积分），扣费透明稳定，生成失败不扣积分。
          </div>
          <div>
            • <b>永久免费项目</b>：起号总控、账号体检、笔记复盘、3:4 高清 PNG 渲染与手动编辑<b>永久 0 积分</b>。
          </div>
          <div>
            • <b>自建 Key 零扣费</b>：在「设置 → 账号与算力」配置您自己的 DeepSeek / OpenAI Key 后，所有 AI 功能直连，<b>免扣平台积分</b>。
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
              { id: "free", label: "完全免费 (0积分)" },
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
                        免费 · 0 积分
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
          style={{ alignItems: "center", borderTop: "1px solid var(--border)", paddingTop: 14 }}
        >
          <div className="row" style={{ gap: 8 }}>
            {onOpenSettings && (
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
              >
                配置自建 Key（免扣积分）
              </button>
            )}
          </div>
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
                <span>升级 Pro (享 1,000 积分/月)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
