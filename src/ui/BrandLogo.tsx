import { useId, type CSSProperties } from "react";

export interface BrandLogoProps {
  /** 尺寸（像素数值或 CSS 字符串），默认 36 */
  size?: number | string;
  /** 显示模式：squircle = 带小红书珊瑚红超椭圆底板；glyph = 仅矢量光芒星徽标 */
  variant?: "squircle" | "glyph";
  /** 自定义类名 */
  className?: string;
  /** 自定义样式 */
  style?: CSSProperties;
  /** 点击事件 */
  onClick?: () => void;
  /** 无障碍说明 */
  title?: string;
}

/**
 * 薯光 · Rednote Studio 官方品牌矢量 Logo
 * 设计语言：小红书经典珊瑚红底色 + 极光灵感 4 点星芒 (✦) 与副星 (✧)，象征灵感汇聚与爆款出圈。
 */
export function BrandLogo({
  size = 36,
  variant = "squircle",
  className = "",
  style,
  onClick,
  title = "薯光",
}: BrandLogoProps) {
  const rawId = useId();
  const id = rawId.replace(/:/g, "_");

  const dim = typeof size === "number" ? `${size}px` : size;

  if (variant === "glyph") {
    return (
      <svg
        viewBox="0 0 512 512"
        width={dim}
        height={dim}
        className={className}
        style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0, ...style }}
        onClick={onClick}
        role="img"
        aria-label={title}
      >
        <defs>
          <linearGradient id={`${id}_gw`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#fff8f9" />
          </linearGradient>
          <linearGradient id={`${id}_gs`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffd9df" />
            <stop offset="100%" stopColor="#fca9b6" />
          </linearGradient>
        </defs>
        <g>
          {/* Top-Left Facet */}
          <path d="M 256 76 C 256 176, 186 256, 86 256 L 256 256 Z" fill={`url(#${id}_gw)`} />
          {/* Bottom-Right Facet */}
          <path d="M 256 436 C 256 336, 326 256, 426 256 L 256 256 Z" fill={`url(#${id}_gw)`} />
          {/* Top-Right Facet */}
          <path d="M 256 76 C 256 176, 326 256, 426 256 L 256 256 Z" fill={`url(#${id}_gs)`} />
          {/* Bottom-Left Facet */}
          <path d="M 256 436 C 256 336, 186 256, 86 256 L 256 256 Z" fill={`url(#${id}_gs)`} />
          {/* Companion Sparkle */}
          <g transform="translate(382, 102)">
            <path d="M 0 -38 C 0 -14, 14 0, 38 0 C 14 0, 0 14, 0 38 C 0 14, -14 0, -38 0 C -14 0, 0 -14, 0 -38 Z" fill="#ffffff" opacity="0.95" />
          </g>
          {/* Micro Accent Spark */}
          <g transform="translate(122, 386)">
            <path d="M 0 -22 C 0 -8, 8 0, 22 0 C 8 0, 0 8, 0 22 C 0 8, -8 0, -22 0 C -8 0, 0 -8, 0 -22 Z" fill="#ffffff" opacity="0.85" />
          </g>
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 512 512"
      width={dim}
      height={dim}
      className={className}
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        flexShrink: 0,
        borderRadius: "22%",
        boxShadow: "0 2px 8px rgba(255, 36, 66, 0.22)",
        ...style,
      }}
      onClick={onClick}
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id={`${id}_bg`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ff3b57" />
          <stop offset="45%" stopColor="#ff2442" />
          <stop offset="100%" stopColor="#d60023" />
        </linearGradient>

        <linearGradient id={`${id}_rim`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.38" />
          <stop offset="40%" stopColor="#ffffff" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>

        <linearGradient id={`${id}_fw`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#fff8f9" />
        </linearGradient>

        <linearGradient id={`${id}_fs`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffd9df" />
          <stop offset="100%" stopColor="#fca9b6" />
        </linearGradient>

        <filter id={`${id}_sh`} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="12" stdDeviation="22" floodColor="#720013" floodOpacity="0.38" />
        </filter>
      </defs>

      {/* Base Squircle */}
      <rect width="512" height="512" rx="118" fill={`url(#${id}_bg)`} />

      {/* Glass Rim Highlight */}
      <rect x="5" y="5" width="502" height="502" rx="114" fill="none" stroke={`url(#${id}_rim)`} strokeWidth="5" />

      {/* Master Radiance Star */}
      <g filter={`url(#${id}_sh)`}>
        <path d="M 256 76 C 256 176, 186 256, 86 256 L 256 256 Z" fill={`url(#${id}_fw)`} />
        <path d="M 256 436 C 256 336, 326 256, 426 256 L 256 256 Z" fill={`url(#${id}_fw)`} />
        <path d="M 256 76 C 256 176, 326 256, 426 256 L 256 256 Z" fill={`url(#${id}_fs)`} />
        <path d="M 256 436 C 256 336, 186 256, 86 256 L 256 256 Z" fill={`url(#${id}_fs)`} />
      </g>

      {/* Companion Sparkle */}
      <g transform="translate(382, 102)">
        <path d="M 0 -38 C 0 -14, 14 0, 38 0 C 14 0, 0 14, 0 38 C 0 14, -14 0, -38 0 C -14 0, 0 -14, 0 -38 Z" fill="#ffffff" opacity="0.95" />
      </g>

      {/* Micro Accent Spark */}
      <g transform="translate(122, 386)">
        <path d="M 0 -22 C 0 -8, 8 0, 22 0 C 8 0, 0 8, 0 22 C 0 8, -8 0, -22 0 C -8 0, 0 -8, 0 -22 Z" fill="#ffffff" opacity="0.82" />
      </g>
    </svg>
  );
}
