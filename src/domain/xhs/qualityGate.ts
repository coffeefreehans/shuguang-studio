/**
 * 发布质量门禁：发布前自动检查（敏感词/标题/标签/正文/互动引导）。
 * 把「老手才知道的发布规则」变成自动化结论：pass / warn / fail。
 */
import { checkCompliance } from "../compliance";
import type { Note } from "../types";

export type GateStatus = "pass" | "warn" | "fail";

export interface GateItem {
  key: string;
  label: string;
  status: GateStatus;
  detail: string;
}

export interface GateReport {
  level: GateStatus;
  items: GateItem[];
  summary: string;
}

const TITLE_LIMIT = 20;
const BODY_MIN = 120;
const BODY_MAX = 1000;

export function runQualityGate(note: Note): GateReport {
  const items: GateItem[] = [];

  // 1. 敏感词（fail 级：发布即限流风险）
  const hits = checkCompliance(`${note.selectedTitle}\n${note.bodyText}`);
  items.push(
    hits.length === 0
      ? { key: "compliance", label: "敏感词扫描", status: "pass", detail: "未检出敏感/风险词" }
      : {
          key: "compliance",
          label: "敏感词扫描",
          status: "fail",
          detail: `检出 ${hits.length} 处：${hits.slice(0, 3).map((h) => `「${h.word}」`).join(" ")}，发布前必须处理`,
        },
  );

  // 2. 标题长度
  const titleLen = [...note.selectedTitle].length;
  items.push(
    titleLen <= TITLE_LIMIT
      ? { key: "title", label: "标题长度", status: "pass", detail: `${titleLen} 字，展示不会被截断` }
      : { key: "title", label: "标题长度", status: "warn", detail: `${titleLen} 字，超过 ${TITLE_LIMIT} 字在信息流会被截断` },
  );

  // 3. 正文长度
  const bodyLen = note.bodyText.replace(/\s/g, "").length;
  items.push(
    bodyLen < BODY_MIN
      ? { key: "body", label: "正文长度", status: "warn", detail: `仅 ${bodyLen} 字，信息量偏低，不利于收藏与搜索` }
      : bodyLen > BODY_MAX
        ? { key: "body", label: "正文长度", status: "fail", detail: `${bodyLen} 字超过平台 ${BODY_MAX} 字上限，会被截断` }
        : { key: "body", label: "正文长度", status: "pass", detail: `${bodyLen} 字，信息量适中` },
  );

  // 4. 话题标签
  const tagCount = note.tags.filter(Boolean).length;
  items.push(
    tagCount >= 3 && tagCount <= 6
      ? { key: "tags", label: "话题标签", status: "pass", detail: `${tagCount} 个，覆盖合理` }
      : tagCount === 0
        ? { key: "tags", label: "话题标签", status: "warn", detail: "没有话题标签，会损失搜索与推荐流量" }
        : { key: "tags", label: "话题标签", status: "warn", detail: `${tagCount} 个${tagCount > 6 ? "，偏多易被判营销" : "，偏少" }，建议 3-6 个` },
  );

  // 5. 评论引导
  items.push(
    note.commentGuide.trim()
      ? { key: "comment", label: "评论引导", status: "pass", detail: "已配置互动引导语" }
      : { key: "comment", label: "评论引导", status: "warn", detail: "缺少互动引导，发布后 1 小时的评论量影响二次推流" },
  );

  const level: GateStatus = items.some((i) => i.status === "fail")
    ? "fail"
    : items.some((i) => i.status === "warn")
      ? "warn"
      : "pass";
  const failCount = items.filter((i) => i.status === "fail").length;
  const warnCount = items.filter((i) => i.status === "warn").length;
  const summary =
    level === "pass"
      ? "质量门禁全部通过，可以发布"
      : level === "fail"
        ? `${failCount} 项必须处理后再发布${warnCount ? `，另有 ${warnCount} 项建议优化` : ""}`
        : `${warnCount} 项建议优化（不阻塞发布）`;

  return { level, items, summary };
}
