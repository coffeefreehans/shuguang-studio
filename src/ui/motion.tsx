/**
 * 动效共享件（framer-motion 封装）。
 * 原则：动效只表达因果（进场=新内容、切换=空间移动），150-300ms，只动 transform/opacity；
 * 全局 MotionConfig reducedMotion="user" 兜底，用户关闭动效时自动停用。
 */
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { type ReactNode, useEffect } from "react";

/** 页面/面板进场：轻微上移淡入 */
export function FadeUp({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

/** 列表容器：子项按 40ms 逐个进场 */
export function StaggerGroup({
  children,
  className,
  step = 0.04,
}: {
  children: ReactNode;
  className?: string;
  step?: number;
}) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: step } },
      }}
    >
      {children}
    </motion.div>
  );
}

/** 列表子项：配合 StaggerGroup 使用 */
export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 8 },
        show: { opacity: 1, y: 0, transition: { duration: 0.22, ease: [0.2, 0.8, 0.2, 1] } },
      }}
    >
      {children}
    </motion.div>
  );
}

/** 数字滚动：值变化时从旧值数到新值（统计卡用） */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const mv = useMotionValue(value);
  const rounded = useTransform(mv, (v) => Math.round(v).toString());

  useEffect(() => {
    const controls = animate(mv, value, { duration: 0.5, ease: [0.2, 0.8, 0.2, 1] });
    return () => controls.stop();
  }, [value, mv]);

  return <motion.span className={className}>{rounded}</motion.span>;
}
