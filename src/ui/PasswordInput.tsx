import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  wrapperClassName?: string;
  toggleLabelShow?: string;
  toggleLabelHide?: string;
}

/**
 * 带显隐切换（小眼睛按钮）的密码输入框。
 */
export function PasswordInput({
  className = "input",
  wrapperClassName = "",
  toggleLabelShow = "显示密码",
  toggleLabelHide = "隐藏密码",
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const label = visible ? toggleLabelHide : toggleLabelShow;

  return (
    <div className={`password-input-wrap ${wrapperClassName}`.trim()}>
      <input
        {...rest}
        type={visible ? "text" : "password"}
        className={`${className} password-input-field`.trim()}
      />
      <button
        type="button"
        className="password-toggle-btn"
        onClick={() => setVisible((v) => !v)}
        aria-label={label}
        aria-pressed={visible}
        title={label}
      >
        {visible ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
      </button>
    </div>
  );
}
