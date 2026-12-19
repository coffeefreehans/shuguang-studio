import { useState } from "react";
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  autoFixCompliance,
  checkCompliance,
  replaceComplianceIssue,
  type ComplianceIssue,
} from "../../domain/compliance";
import {
  analyzeAiFlavor,
  humanizeNoteText,
  type AiDetectionReport,
  type HumanizeOptions,
  type HumanizeResult,
} from "../../domain/xhs/deai";

type WikiTab = "compliance" | "detect" | "deai";

const COMPLIANCE_SAMPLE = `【全网第一好用！保证百分百暴瘦的神仙减脂汤】
姐妹们，这款汤真的是世界上最牛的刮油神器，立竿见影，喝一周直接暴瘦10斤，而且根治便秘，排毒养颜！
国家级老中医独家秘方，央视推荐配方。
想领完整食谱的姐妹赶紧加微信获取，私信领高清PDF，评论区回复666免费领取，点击链接直达！`;

const AI_SAMPLE = `### 通勤党秋冬抗初老精华怎么选？
在这个快节奏的时代，**熬夜暗沉**已经成为许多打工人面临的困扰，因此选对修护精华非常重要。
首先，值得一提的是这款精华不仅质地轻盈，而且能够全方位为您赋能肌肤屏障，带来无与伦比的使用体验。其次，不可否认它在抗氧提亮方面也发挥着至关重要的作用——质地清爽不黏腻——吸收速度显著提升，让素颜状态也能脱颖而出。早上出门之前涂抹两滴，配合简单的提拉按摩手法，到了下午依然能维持水润透亮感，哪怕在空调房待一整天也不容易拔干起皮，非常适合干敏肌和经常加班的姐妹长期坚持使用。
总而言之，赶紧收藏起来吧！让我们一起开启精致护肤之旅吧！希望这篇笔记对你有所帮助！`;

interface CreationWikiPageProps {
  notify: (msg: string) => void;
  onNavigateToStudio?: () => void;
}

export function CreationWikiPage({ notify, onNavigateToStudio }: CreationWikiPageProps) {
  const [activeTab, setActiveTab] = useState<WikiTab>("compliance");

  // 1. 敏感词合规自查（独立状态）
  const [compText, setCompText] = useState("");
  const [compResults, setCompResults] = useState<ComplianceIssue[] | null>(null);
  const [compCopied, setCompCopied] = useState(false);

  // 2. AI 味检测（独立状态）
  const [detectText, setDetectText] = useState("");
  const [detectReport, setDetectReport] = useState<AiDetectionReport | null>(null);

  // 3. 去 AI 改写（独立状态）
  const [deaiInput, setDeaiInput] = useState("");
  const [deaiPrevInput, setDeaiPrevInput] = useState<string | null>(null);
  const [deaiResult, setDeaiResult] = useState<HumanizeResult | null>(null);
  const [deaiCopied, setDeaiCopied] = useState(false);
  const [deaiOptions, setDeaiOptions] = useState<Required<HumanizeOptions>>({
    cleanCliches: true,
    stripMarkdown: true,
    splitLongParagraphs: true,
  });

  // ---- 合规检测操作 ----
  const handleCompScan = () => {
    if (!compText.trim()) {
      notify("请先输入或粘贴需要检测的文案内容");
      return;
    }
    const issues = checkCompliance(compText);
    setCompResults(issues);
    if (issues.length === 0) {
      notify("检测完毕：未发现明显违禁或限流风险词！");
    } else {
      notify(`检测完毕：发现 ${issues.length} 处合规与限流风险点`);
    }
  };

  const handleCompReplaceOne = (word: string, replacement?: string) => {
    if (!replacement) return;
    const newText = replaceComplianceIssue(compText, word, replacement);
    setCompText(newText);
    setCompResults(checkCompliance(newText));
    notify(`已将「${word}」安全替换为「${replacement}」`);
  };

  const handleCompAutoFixAll = () => {
    if (!compText.trim()) return;
    const { fixedText, replacedCount } = autoFixCompliance(compText);
    setCompText(fixedText);
    setCompResults(checkCompliance(fixedText));
    notify(`一键修稿完成！已自动替换 ${replacedCount} 处高危用词`);
  };

  const handleCompCopy = () => {
    if (!compText) return;
    navigator.clipboard.writeText(compText);
    setCompCopied(true);
    notify("合规文案已复制到剪贴板");
    setTimeout(() => setCompCopied(false), 2000);
  };

  const loadCompSample = () => {
    setCompText(COMPLIANCE_SAMPLE);
    setCompResults(checkCompliance(COMPLIANCE_SAMPLE));
    notify("已载入合规测试样本，已自动触发风险扫描");
  };

  const compScore = (() => {
    if (!compResults) return 100;
    let deduction = 0;
    for (const r of compResults) {
      deduction += r.level === "error" ? 15 : 6;
    }
    return Math.max(0, 100 - deduction);
  })();
  const errorCount = compResults?.filter((r) => r.level === "error").length ?? 0;
  const warnCount = compResults?.filter((r) => r.level === "warn").length ?? 0;

  // ---- AI 味检测操作 ----
  const handleAiDetect = () => {
    if (!detectText.trim()) {
      notify("请先输入或粘贴需要检测 AI 味的文案内容");
      return;
    }
    const report = analyzeAiFlavor(detectText);
    setDetectReport(report);
    if (report.issues.length === 0) {
      notify("检测完毕：整体自然口语，未发现明显 AI 味特征！");
    } else {
      notify(`检测完毕：AI 味指数 ${report.aiScore}%，发现 ${report.issues.length} 项 AI 特征`);
    }
  };

  const loadDetectSample = () => {
    setDetectText(AI_SAMPLE);
    setDetectReport(analyzeAiFlavor(AI_SAMPLE));
    notify("已载入 AI 味测试样本，已自动执行检测");
  };

  // ---- 去 AI 改写操作 ----
  const handleDeaiRewrite = () => {
    if (!deaiInput.trim()) {
      notify("请先输入或粘贴需要去 AI 改写的文案");
      return;
    }
    setDeaiPrevInput(deaiInput);
    const res = humanizeNoteText(deaiInput, deaiOptions);
    setDeaiResult(res);
    notify(
      `去 AI 改写完成！AI 味指数 ${res.beforeReport.aiScore}% → ${res.afterReport.aiScore}%`,
    );
  };

  const handleDeaiUndo = () => {
    if (deaiPrevInput === null) return;
    setDeaiInput(deaiPrevInput);
    setDeaiPrevInput(null);
    setDeaiResult(null);
    notify("已还原为改写前原文");
  };

  const handleDeaiCopy = () => {
    const out = deaiResult?.text ?? "";
    if (!out) return;
    navigator.clipboard.writeText(out);
    setDeaiCopied(true);
    notify("去 AI 改写后的文案已复制到剪贴板");
    setTimeout(() => setDeaiCopied(false), 2000);
  };

  const loadDeaiSample = () => {
    setDeaiInput(AI_SAMPLE);
    setDeaiPrevInput(null);
    setDeaiResult(null);
    notify("已载入待改写文本，点击「一键去 AI 改写」即可生成口语版本");
  };

  return (
    <div className="wiki-page">
      {/* 顶部标题与独立功能切换 */}
      <div className="page-head">
        <div>
          <h1 className="page-title">创作百科</h1>
          <p className="page-desc">
            敏感词合规自查、AI 味检测与去 AI 改写工具，按需独立使用。
          </p>
        </div>

        <div className="pill-group" role="tablist" aria-label="创作百科功能切换">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "compliance"}
            className={`pill ${activeTab === "compliance" ? "active" : ""}`}
            onClick={() => setActiveTab("compliance")}
          >
            敏感词合规
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "detect"}
            className={`pill ${activeTab === "detect" ? "active" : ""}`}
            onClick={() => setActiveTab("detect")}
          >
            AI 味检测
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "deai"}
            className={`pill ${activeTab === "deai" ? "active" : ""}`}
            onClick={() => setActiveTab("deai")}
          >
            去 AI 改写
          </button>
        </div>
      </div>

      {/* 功能一：敏感词合规自查 */}
      {activeTab === "compliance" && (
        <div className="grid grid-2" style={{ gap: 20, alignItems: "start" }}>
          <div className="card card-pad">
            <div className="row-between mb12">
              <span className="card-title mb0" style={{ fontSize: 15 }}>
                待检文案草稿（标题 + 正文）
              </span>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={loadCompSample}
                  title="填入高频违规演示样本快速体验"
                >
                  体验测试样本
                </button>
                {compText && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      setCompText("");
                      setCompResults(null);
                    }}
                  >
                    清空
                  </button>
                )}
              </div>
            </div>

            <textarea
              className="textarea"
              style={{
                minHeight: 280,
                lineHeight: 1.6,
                fontSize: 14,
                fontFamily: "inherit",
                resize: "vertical",
              }}
              placeholder="在此粘贴小红书笔记标题或正文内容，点击「立即自查扫描」秒级扫描新广告法极限词、功效夸大虚假宣传、站外违规导流与营销敏感词..."
              value={compText}
              onChange={(e) => setCompText(e.target.value)}
            />

            <div className="row-between mt12" style={{ alignItems: "center" }}>
              <span className="muted" style={{ fontSize: 12 }}>
                已输入 {compText.length} 字
              </span>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={handleCompAutoFixAll}
                  disabled={!compResults || compResults.length === 0}
                >
                  <Sparkles size={14} style={{ color: "#ff2442" }} />
                  一键安全修稿
                </button>
                <button type="button" className="btn btn-primary" onClick={handleCompScan}>
                  <ShieldCheck size={15} />
                  立即自查扫描
                </button>
              </div>
            </div>
          </div>

          <div className="card card-pad">
            <div className="row-between mb12">
              <span className="card-title mb0" style={{ fontSize: 15 }}>
                合规诊断报告
              </span>
              {compText && (
                <button type="button" className="btn btn-sm" onClick={handleCompCopy}>
                  {compCopied ? <Check size={14} style={{ color: "#10b981" }} /> : <Copy size={14} />}
                  <span>{compCopied ? "已复制" : "复制当前文案"}</span>
                </button>
              )}
            </div>

            {compResults === null ? (
              <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-3)" }}>
                <ShieldAlert size={36} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
                <div className="strong" style={{ color: "var(--text-2)" }}>尚未执行检测</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  在左侧粘贴文案后，点击「立即自查扫描」即可获取合规与限流风险分析
                </div>
              </div>
            ) : compResults.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 20px" }}>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: "50%",
                    background: "rgba(16, 185, 129, 0.12)",
                    color: "#10b981",
                    display: "grid",
                    placeItems: "center",
                    margin: "0 auto 14px",
                  }}
                >
                  <CheckCircle2 size={28} />
                </div>
                <div className="strong" style={{ fontSize: 16, color: "#10b981" }}>
                  合规表现优异（100分）
                </div>
                <p className="muted mt8" style={{ fontSize: 13, maxWidth: 360, margin: "8px auto 0" }}>
                  未检出新广告法极限词、违规站外导流或虚假医疗承诺。可放心排期发布！
                </p>
                {onNavigateToStudio && (
                  <button type="button" className="btn btn-primary mt16" onClick={onNavigateToStudio}>
                    前往发布或图文排版
                  </button>
                )}
              </div>
            ) : (
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    padding: "12px 16px",
                    borderRadius: 10,
                    background:
                      compScore < 60
                        ? "rgba(239, 68, 68, 0.08)"
                        : compScore < 85
                          ? "rgba(245, 158, 11, 0.08)"
                          : "rgba(16, 185, 129, 0.08)",
                    border: `1px solid ${
                      compScore < 60
                        ? "rgba(239, 68, 68, 0.2)"
                        : compScore < 85
                          ? "rgba(245, 158, 11, 0.2)"
                          : "rgba(16, 185, 129, 0.2)"
                    }`,
                    marginBottom: 16,
                  }}
                >
                  <div
                    style={{
                      fontSize: 28,
                      fontWeight: 800,
                      color: compScore < 60 ? "#ef4444" : compScore < 85 ? "#f59e0b" : "#10b981",
                      fontVariantNumeric: "tabular-nums",
                      minWidth: 54,
                    }}
                  >
                    {compScore}
                    <span style={{ fontSize: 13, fontWeight: 500 }}>分</span>
                  </div>
                  <div>
                    <div className="strong" style={{ fontSize: 13.5 }}>
                      {compScore < 60
                        ? "⚠️ 高危限流预警（强烈建议修改）"
                        : compScore < 85
                          ? "⚡ 存在中度风险词（建议优化）"
                          : "✅ 整体合规度较好"}
                    </div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                      检出 <span style={{ color: "#ef4444", fontWeight: 700 }}>{errorCount}</span> 处高危违禁，
                      <span style={{ color: "#f59e0b", fontWeight: 700 }}>{warnCount}</span> 处建议优化词
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    maxHeight: 360,
                    overflowY: "auto",
                    paddingRight: 4,
                  }}
                >
                  {compResults.map((issue, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 8,
                        background: "var(--surface-2)",
                        border: "1px solid var(--border)",
                        fontSize: 13,
                      }}
                    >
                      <div className="row-between" style={{ alignItems: "center", marginBottom: 4 }}>
                        <div className="row" style={{ alignItems: "center", gap: 6 }}>
                          <span
                            style={{
                              fontWeight: 700,
                              color: issue.level === "error" ? "#ef4444" : "#f59e0b",
                              background:
                                issue.level === "error"
                                  ? "rgba(239, 68, 68, 0.12)"
                                  : "rgba(245, 158, 11, 0.12)",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            「{issue.word}」
                          </span>
                          <span className="badge" style={{ fontSize: 10 }}>
                            {issue.category}
                          </span>
                        </div>
                        {issue.replacement && (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            style={{ color: "#ff2442", fontWeight: 600, padding: "2px 8px" }}
                            onClick={() => handleCompReplaceOne(issue.word, issue.replacement)}
                          >
                            替换为「{issue.replacement}」
                          </button>
                        )}
                      </div>
                      <div className="muted" style={{ fontSize: 12, lineHeight: 1.4 }}>
                        {issue.suggestion}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 功能二：AI 味检测（纯检测分析） */}
      {activeTab === "detect" && (
        <div className="grid grid-2" style={{ gap: 20, alignItems: "start" }}>
          <div className="card card-pad">
            <div className="row-between mb12">
              <span className="card-title mb0" style={{ fontSize: 15 }}>
                待检测文案
              </span>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={loadDetectSample}
                  title="填入典型 AI 生成文本快速体验检测"
                >
                  体验 AI 味样本
                </button>
                {detectText && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      setDetectText("");
                      setDetectReport(null);
                    }}
                  >
                    清空
                  </button>
                )}
              </div>
            </div>

            <textarea
              className="textarea"
              style={{
                minHeight: 300,
                lineHeight: 1.6,
                fontSize: 14,
                fontFamily: "inherit",
                resize: "vertical",
              }}
              placeholder="在此粘贴任意笔记正文或 AI 初稿，点击「开始 AI 味检测」识别套话、结构八股、空泛收尾、Markdown 残留与拥挤长段..."
              value={detectText}
              onChange={(e) => setDetectText(e.target.value)}
            />

            <div className="row-between mt12" style={{ alignItems: "center" }}>
              <span className="muted" style={{ fontSize: 12 }}>
                已输入 {detectText.length} 字
              </span>
              <button type="button" className="btn btn-primary" onClick={handleAiDetect}>
                <Bot size={15} />
                开始 AI 味检测
              </button>
            </div>
          </div>

          <div className="card card-pad">
            <div className="row-between mb12">
              <span className="card-title mb0" style={{ fontSize: 15 }}>
                AI 味检测报告
              </span>
              {detectReport && detectReport.issues.length > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setDeaiInput(detectText);
                    setDeaiResult(null);
                    setDeaiPrevInput(null);
                    setActiveTab("deai");
                    notify("已带入文案到「去 AI 改写」");
                  }}
                >
                  <Wand2 size={14} />
                  去 AI 改写
                </button>
              )}
            </div>

            {detectReport === null ? (
              <div style={{ textAlign: "center", padding: "44px 20px", color: "var(--text-3)" }}>
                <Bot size={36} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
                <div className="strong" style={{ color: "var(--text-2)" }}>尚未执行检测</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  在左侧粘贴文案后，点击「开始 AI 味检测」即可获取 AI 味指数与特征诊断明细
                </div>
              </div>
            ) : (
              <div>
                {/* 评分卡 */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    padding: "12px 16px",
                    borderRadius: 10,
                    background:
                      detectReport.level === "high"
                        ? "rgba(239, 68, 68, 0.08)"
                        : detectReport.level === "medium"
                          ? "rgba(245, 158, 11, 0.08)"
                          : "rgba(16, 185, 129, 0.08)",
                    border: `1px solid ${
                      detectReport.level === "high"
                        ? "rgba(239, 68, 68, 0.2)"
                        : detectReport.level === "medium"
                          ? "rgba(245, 158, 11, 0.2)"
                          : "rgba(16, 185, 129, 0.2)"
                    }`,
                    marginBottom: 12,
                  }}
                >
                  <div
                    style={{
                      fontSize: 28,
                      fontWeight: 800,
                      color:
                        detectReport.level === "high"
                          ? "#ef4444"
                          : detectReport.level === "medium"
                            ? "#f59e0b"
                            : "#10b981",
                      fontVariantNumeric: "tabular-nums",
                      minWidth: 64,
                    }}
                  >
                    {detectReport.aiScore}
                    <span style={{ fontSize: 13, fontWeight: 500 }}>%</span>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div className="strong" style={{ fontSize: 13.5 }}>
                      {detectReport.level === "high"
                        ? `⚠️ 高 AI 味预警（真人自然度 ${detectReport.humanScore} 分）`
                        : detectReport.level === "medium"
                          ? `⚡ 存在轻中度 AI 腔（真人自然度 ${detectReport.humanScore} 分）`
                          : `✅ 真人分享感自然（真人自然度 ${detectReport.humanScore} 分）`}
                    </div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                      {detectReport.summary}
                    </div>
                  </div>
                </div>

                {/* 指标胶囊 */}
                <div className="row wrap mb12" style={{ gap: 6, fontSize: 11.5 }}>
                  <span className="badge">套话命中 {detectReport.metrics.clicheHits} 处</span>
                  <span className="badge">
                    Markdown 残留 {detectReport.metrics.markdownResidueCount} 处
                  </span>
                  <span className="badge">过长段 {detectReport.metrics.longParagraphCount} 段</span>
                  <span className="badge">均段 {detectReport.metrics.avgParagraphLen} 字</span>
                  {detectReport.metrics.humanSignals.map((sig) => (
                    <span key={sig} className="badge badge-green">
                      ✓ {sig}
                    </span>
                  ))}
                </div>

                {detectReport.issues.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "24px 16px" }}>
                    <CheckCircle2 size={28} style={{ color: "#10b981", margin: "0 auto 8px" }} />
                    <div className="strong" style={{ color: "#10b981", fontSize: 14 }}>
                      未检出明显 AI 套话或排版指纹
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      maxHeight: 340,
                      overflowY: "auto",
                      paddingRight: 4,
                    }}
                  >
                    {detectReport.issues.map((issue) => (
                      <div
                        key={issue.id}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 8,
                          background: "var(--surface-2)",
                          border: "1px solid var(--border)",
                          fontSize: 13,
                        }}
                      >
                        <div className="row wrap" style={{ alignItems: "center", gap: 6, marginBottom: 4 }}>
                          <span
                            style={{
                              fontWeight: 700,
                              color:
                                issue.severity === "high"
                                  ? "#ef4444"
                                  : issue.severity === "medium"
                                    ? "#d97706"
                                    : "#3b82f6",
                              background:
                                issue.severity === "high"
                                  ? "rgba(239, 68, 68, 0.12)"
                                  : issue.severity === "medium"
                                    ? "rgba(245, 158, 11, 0.12)"
                                    : "rgba(59, 130, 246, 0.12)",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            「{issue.matchText}」
                          </span>
                          <span className="badge" style={{ fontSize: 10.5 }}>
                            {issue.category}
                          </span>
                          {issue.count > 1 && (
                            <span className="muted" style={{ fontSize: 11 }}>
                              ×{issue.count}
                            </span>
                          )}
                        </div>
                        <div className="muted" style={{ fontSize: 12, lineHeight: 1.45 }}>
                          <span>{issue.reason}</span>
                          <span style={{ color: "var(--text-2)" }}> · 建议：{issue.suggestion}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 功能三：去 AI 改写（纯改写输出） */}
      {activeTab === "deai" && (
        <div className="grid grid-2" style={{ gap: 20, alignItems: "start" }}>
          <div className="card card-pad">
            <div className="row-between mb12">
              <span className="card-title mb0" style={{ fontSize: 15 }}>
                原初稿文案
              </span>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={loadDeaiSample}
                  title="填入典型 AI 初稿文本快速体验改写"
                >
                  体验 AI 样本
                </button>
                {deaiPrevInput !== null && (
                  <button type="button" className="btn btn-sm btn-ghost" onClick={handleDeaiUndo}>
                    <RotateCcw size={13} />
                    还原
                  </button>
                )}
                {deaiInput && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      setDeaiInput("");
                      setDeaiPrevInput(null);
                      setDeaiResult(null);
                    }}
                  >
                    清空
                  </button>
                )}
              </div>
            </div>

            <textarea
              className="textarea"
              style={{
                minHeight: 260,
                lineHeight: 1.6,
                fontSize: 14,
                fontFamily: "inherit",
                resize: "vertical",
              }}
              placeholder="在此粘贴需要去除 AI 味的初稿文案，下方可勾选改写策略，点击「一键去 AI 改写」生成自然口语版本..."
              value={deaiInput}
              onChange={(e) => setDeaiInput(e.target.value)}
            />

            <div
              className="mt12"
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
              }}
            >
              <div className="strong" style={{ fontSize: 12.5, marginBottom: 6 }}>
                去 AI 改写选项
              </div>
              <div className="row wrap" style={{ gap: 12, fontSize: 12.5 }}>
                <label className="row" style={{ gap: 6, cursor: "pointer", alignItems: "center" }}>
                  <input
                    type="checkbox"
                    checked={deaiOptions.cleanCliches}
                    onChange={(e) =>
                      setDeaiOptions((o) => ({ ...o, cleanCliches: e.target.checked }))
                    }
                  />
                  <span>清洗 AI 套话与空泛收尾</span>
                </label>
                <label className="row" style={{ gap: 6, cursor: "pointer", alignItems: "center" }}>
                  <input
                    type="checkbox"
                    checked={deaiOptions.stripMarkdown}
                    onChange={(e) =>
                      setDeaiOptions((o) => ({ ...o, stripMarkdown: e.target.checked }))
                    }
                  />
                  <span>清除 Markdown 符号 (** / ###)</span>
                </label>
                <label className="row" style={{ gap: 6, cursor: "pointer", alignItems: "center" }}>
                  <input
                    type="checkbox"
                    checked={deaiOptions.splitLongParagraphs}
                    onChange={(e) =>
                      setDeaiOptions((o) => ({ ...o, splitLongParagraphs: e.target.checked }))
                    }
                  />
                  <span>长段落拆行（手机端呼吸感）</span>
                </label>
              </div>
            </div>

            <div className="row-between mt12" style={{ alignItems: "center" }}>
              <span className="muted" style={{ fontSize: 12 }}>
                已输入 {deaiInput.length} 字
              </span>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleDeaiRewrite}
                disabled={!deaiInput.trim()}
              >
                <Wand2 size={15} />
                一键去 AI 改写
              </button>
            </div>
          </div>

          <div className="card card-pad">
            <div className="row-between mb12">
              <span className="card-title mb0" style={{ fontSize: 15 }}>
                去 AI 改写结果
              </span>
              {deaiResult && (
                <button type="button" className="btn btn-sm" onClick={handleDeaiCopy}>
                  {deaiCopied ? <Check size={14} style={{ color: "#10b981" }} /> : <Copy size={14} />}
                  <span>{deaiCopied ? "已复制" : "复制改写结果"}</span>
                </button>
              )}
            </div>

            {deaiResult === null ? (
              <div style={{ textAlign: "center", padding: "44px 20px", color: "var(--text-3)" }}>
                <Wand2 size={36} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
                <div className="strong" style={{ color: "var(--text-2)" }}>等待改写</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  在左侧粘贴初稿后点击「一键去 AI 改写」，这里将输出清洗后的真人风格文案
                </div>
              </div>
            ) : (
              <div>
                <div
                  className="mb12"
                  style={{
                    padding: "10px 12px",
                    borderRadius: 8,
                    background: "rgba(16, 185, 129, 0.08)",
                    border: "1px solid rgba(16, 185, 129, 0.22)",
                    fontSize: 12.5,
                  }}
                >
                  清洗 <strong>{deaiResult.clichesReplaced}</strong> 处 AI 套话 · 清理{" "}
                  <strong>{deaiResult.markdownCleaned}</strong> 处 Markdown · 拆分{" "}
                  <strong>{deaiResult.paragraphsSplit}</strong> 个长段 · AI 味指数{" "}
                  <strong>{deaiResult.beforeReport.aiScore}%</strong> →{" "}
                  <strong style={{ color: "#059669" }}>{deaiResult.afterReport.aiScore}%</strong>
                </div>

                <textarea
                  className="textarea"
                  style={{
                    minHeight: 280,
                    lineHeight: 1.65,
                    fontSize: 14,
                    fontFamily: "inherit",
                    resize: "vertical",
                  }}
                  value={deaiResult.text}
                  onChange={(e) =>
                    setDeaiResult((prev) => (prev ? { ...prev, text: e.target.value } : null))
                  }
                />

                <div className="row-between mt12" style={{ alignItems: "center" }}>
                  <span className="muted" style={{ fontSize: 12 }}>
                    输出 {deaiResult.text.length} 字 · 可直接微调后复制
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setCompText(deaiResult.text);
                      setCompResults(checkCompliance(deaiResult.text));
                      setActiveTab("compliance");
                      notify("已将改写稿送入「敏感词合规」检查");
                    }}
                  >
                    <ShieldCheck size={14} />
                    去查敏感词
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
