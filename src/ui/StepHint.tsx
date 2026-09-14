/**
 * 就地弱引导：在流程发生的位置显示一次性提示条。
 * - 只在对应步骤未完成时出现，完成（或关闭）后不再打扰
 * - 关闭状态按 id 记忆在 localStorage
 */
import { useState, type ReactNode } from "react";
import { Lightbulb, X } from "lucide-react";

export function StepHint({
  id,
  children,
  action,
}: {
  id: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const KEY = `rednote-hint-${id}`;
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(KEY) === "1");
  if (dismissed) return null;

  return (
    <div
      className="step-hint"
      role="note"
      style={{
        display: "flex",
        gap: 10,
        alignItems: "flex-start",
        padding: "10px 14px",
        background: "var(--accent-soft)",
        borderLeft: "3px solid var(--accent)",
        borderRadius: "var(--radius-sm)",
        fontSize: 13,
        lineHeight: 1.6,
      }}
    >
      <Lightbulb size={15} style={{ color: "var(--accent)", flexShrink: 0, marginTop: 3 }} aria-hidden />
      <div style={{ flex: 1, minWidth: 0 }}>
        {children}
        {action && <div className="mt8">{action}</div>}
      </div>
      <button
        className="btn btn-ghost btn-icon"
        style={{ minHeight: 24, minWidth: 24, padding: 2 }}
        aria-label="关闭提示"
        onClick={() => {
          localStorage.setItem(KEY, "1");
          setDismissed(true);
        }}
      >
        <X size={13} aria-hidden />
      </button>
    </div>
  );
}
