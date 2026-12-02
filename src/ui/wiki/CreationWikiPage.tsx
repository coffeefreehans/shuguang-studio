import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  autoFixCompliance,
  checkCompliance,
  replaceComplianceIssue,
  type ComplianceIssue,
} from "../../domain/compliance";

const SAMPLE_TEXT = `【全网第一好用！保证百分百暴瘦的神仙减脂汤】
姐妹们，这款汤真的是世界上最牛的刮油神器，立竿见影，喝一周直接暴瘦10斤，而且根治便秘，排毒养颜！
国家级老中医独家秘方，央视推荐配方。
想领完整食谱的姐妹赶紧加微信获取，私信领高清PDF，评论区回复666免费领取，点击链接直达！`;

interface CreationWikiPageProps {
  notify: (msg: string) => void;
  onNavigateToStudio?: () => void;
}

export function CreationWikiPage({ notify, onNavigateToStudio }: CreationWikiPageProps) {
  const [inputText, setInputText] = useState("");
  const [results, setResults] = useState<ComplianceIssue[] | null>(null);
  const [copied, setCopied] = useState(false);

  // 执行自查扫描
  const handleScan = () => {
    if (!inputText.trim()) {
      notify("请先输入或粘贴需要检测的文案内容");
      return;
    }
    const issues = checkCompliance(inputText);
    setResults(issues);
    if (issues.length === 0) {
      notify("检测完毕：未发现明显违禁或限流风险词！");
    } else {
      notify(`检测完毕：发现 ${issues.length} 处合规与限流风险点`);
    }
  };

  // 单词替换
  const handleReplaceOne = (word: string, replacement?: string) => {
    if (!replacement) return;
    const newText = replaceComplianceIssue(inputText, word, replacement);
    setInputText(newText);
    const updatedIssues = checkCompliance(newText);
    setResults(updatedIssues);
    notify(`已将「${word}」安全替换为「${replacement}」`);
  };

  // 一键全部自动合规修稿
  const handleAutoFixAll = () => {
    if (!inputText.trim()) return;
    const { fixedText, replacedCount } = autoFixCompliance(inputText);
    setInputText(fixedText);
    const updatedIssues = checkCompliance(fixedText);
    setResults(updatedIssues);
    notify(`一键修稿完成！已自动替换 ${replacedCount} 处高危用词`);
  };

  // 复制文案
  const handleCopy = () => {
    if (!inputText) return;
    navigator.clipboard.writeText(inputText);
    setCopied(true);
    notify("合规文案已复制到剪贴板");
    setTimeout(() => setCopied(false), 2000);
  };

  // 预设样本填入
  const loadSample = () => {
    setInputText(SAMPLE_TEXT);
    setResults(checkCompliance(SAMPLE_TEXT));
    notify("已载入测试样本，已自动触发风险扫描");
  };

  // 计算健康评分
  const calculateScore = () => {
    if (!results) return 100;
    let deduction = 0;
    for (const r of results) {
      deduction += r.level === "error" ? 15 : 6;
    }
    return Math.max(0, 100 - deduction);
  };

  const score = calculateScore();
  const errorCount = results?.filter((r) => r.level === "error").length ?? 0;
  const warnCount = results?.filter((r) => r.level === "warn").length ?? 0;

  return (
    <div className="wiki-page">
      {/* 顶部标题与导航栏 */}
      <div className="page-head">
        <div>
          <h1 className="page-title">创作百科</h1>
          <p className="page-desc">
            敏感词自查与安全改稿工具，发布前快速排查合规与限流风险。
          </p>
        </div>
      </div>

      {/* 敏感词与合规自查器 */}
      <div className="grid grid-2" style={{ gap: 20, alignItems: "start" }}>
          {/* 左侧：输入与操作控制 */}
          <div className="card card-pad">
            <div className="row-between mb12">
              <span className="card-title mb0" style={{ fontSize: 15 }}>
                待检文案草稿（标题 + 正文）
              </span>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-sm btn-ghost" onClick={loadSample} title="填入高频违规演示样本快速体验">
                  体验测试样本
                </button>
                {inputText && (
                  <button className="btn btn-sm btn-ghost" onClick={() => { setInputText(""); setResults(null); }}>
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
              placeholder="在此粘贴小红书笔记标题或正文内容，点击「一键合规检测」秒级扫描新广告法极限词、功效夸大虚假宣传、站外违规导流与营销敏感词..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />

            <div className="row-between mt12" style={{ alignItems: "center" }}>
              <span className="muted" style={{ fontSize: 12 }}>
                已输入 {inputText.length} 字
              </span>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-secondary" onClick={handleAutoFixAll} disabled={!results || results.length === 0}>
                  <Sparkles size={14} style={{ color: "#ff2442" }} />
                  一键安全修稿
                </button>
                <button className="btn btn-primary" onClick={handleScan}>
                  <ShieldCheck size={15} />
                  立即自查扫描
                </button>
              </div>
            </div>
          </div>

          {/* 右侧：扫描诊断与智能替换面板 */}
          <div className="card card-pad">
            <div className="row-between mb12">
              <span className="card-title mb0" style={{ fontSize: 15 }}>
                合规诊断报告
              </span>
              {inputText && (
                <button className="btn btn-sm btn-secondary" onClick={handleCopy}>
                  {copied ? <Check size={14} style={{ color: "#10b981" }} /> : <Copy size={14} />}
                  <span>{copied ? "已复制" : "复制当前文案"}</span>
                </button>
              )}
            </div>

            {results === null ? (
              <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-3)" }}>
                <ShieldAlert size={36} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
                <div className="strong" style={{ color: "var(--text-2)" }}>尚未执行检测</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>在左侧粘贴文案后，点击「立即自查扫描」即可获取合规与限流风险分析</div>
              </div>
            ) : results.length === 0 ? (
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
                <div className="strong" style={{ fontSize: 16, color: "#10b981" }}>合规表现优异（100分）</div>
                <p className="muted mt6" style={{ fontSize: 13, maxWidth: 360, margin: "6px auto 0" }}>
                  未检出新广告法极限词、违规站外导流或虚假医疗承诺。可放心排期发布！
                </p>
                {onNavigateToStudio && (
                  <button className="btn btn-primary mt16" onClick={onNavigateToStudio}>
                    前往发布或图文排版
                  </button>
                )}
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
                    background: score < 60 ? "rgba(239, 68, 68, 0.08)" : score < 85 ? "rgba(245, 158, 11, 0.08)" : "rgba(16, 185, 129, 0.08)",
                    border: `1px solid ${score < 60 ? "rgba(239, 68, 68, 0.2)" : score < 85 ? "rgba(245, 158, 11, 0.2)" : "rgba(16, 185, 129, 0.2)"}`,
                    marginBottom: 16,
                  }}
                >
                  <div
                    style={{
                      fontSize: 28,
                      fontWeight: 800,
                      color: score < 60 ? "#ef4444" : score < 85 ? "#f59e0b" : "#10b981",
                      fontVariantNumeric: "tabular-nums",
                      minWidth: 54,
                    }}
                  >
                    {score}
                    <span style={{ fontSize: 13, fontWeight: 500 }}>分</span>
                  </div>
                  <div>
                    <div className="strong" style={{ fontSize: 13.5 }}>
                      {score < 60 ? "⚠️ 高危限流预警（强烈建议修改）" : score < 85 ? "⚡ 存在中度风险词（建议优化）" : "✅ 整体合规度较好"}
                    </div>
                    <div className="muted mt2" style={{ fontSize: 12 }}>
                      检出 <span style={{ color: "#ef4444", fontWeight: 700 }}>{errorCount}</span> 处高危违禁，
                      <span style={{ color: "#f59e0b", fontWeight: 700 }}>{warnCount}</span> 处建议优化词
                    </div>
                  </div>
                </div>

                {/* 违规词明细列表 */}
                <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 360, overflowY: "auto", paddingRight: 4 }}>
                  {results.map((issue, idx) => (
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
                      <div className="row-between mb4" style={{ alignItems: "center" }}>
                        <div className="row" style={{ alignItems: "center", gap: 6 }}>
                          <span
                            style={{
                              fontWeight: 700,
                              color: issue.level === "error" ? "#ef4444" : "#f59e0b",
                              background: issue.level === "error" ? "rgba(239, 68, 68, 0.12)" : "rgba(245, 158, 11, 0.12)",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            「{issue.word}」
                          </span>
                          <span className="badge" style={{ fontSize: 10 }}>{issue.category}</span>
                        </div>
                        {issue.replacement && (
                          <button
                            className="btn btn-sm btn-ghost"
                            style={{ color: "#ff2442", fontWeight: 600, padding: "2px 8px" }}
                            onClick={() => handleReplaceOne(issue.word, issue.replacement)}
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
    </div>
  );
}
