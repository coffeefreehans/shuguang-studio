import { useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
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
  const [activeTab, setActiveTab] = useState<"checker" | "guide">("checker");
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
          <div className="row" style={{ alignItems: "center", gap: 10 }}>
            <h1 className="page-title">创作百科</h1>
            <span className="badge badge-green" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <ShieldCheck size={12} />
              对标小红书 2026 官方社区公约
            </span>
          </div>
          <p className="page-desc">
            全生命周期创作安全护航 · 涵盖敏感极限词自查、一键安全修稿、官方防限流算法解剖与违规解救指南。
          </p>
        </div>
      </div>

      {/* 顶级功能切换标签 */}
      <div className="tabs mb20" style={{ display: "flex", gap: 8, borderBottom: "1px solid var(--border)", paddingBottom: 10 }}>
        <button
          className={`btn ${activeTab === "checker" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setActiveTab("checker")}
        >
          <Search size={15} />
          敏感词与合规自查器
        </button>
        <button
          className={`btn ${activeTab === "guide" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setActiveTab("guide")}
        >
          <BookOpen size={15} />
          防限流避坑与自救宝典
        </button>
      </div>

      {/* ===================== TAB 1: 敏感词与合规自查器 ===================== */}
      {activeTab === "checker" && (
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
      )}

      {/* ===================== TAB 2: 官方防限流与违规避坑宝典 ===================== */}
      {activeTab === "guide" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* 卡片 1: CES 算法推荐审核漏斗解密 */}
          <div className="card card-pad">
            <h2 className="card-title row" style={{ alignItems: "center", gap: 8 }}>
              <Zap size={18} style={{ color: "#ff2442" }} />
              小红书 CES 算法与内容推荐全链路漏斗
            </h2>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}>
              小红书算法在笔记发布后，依次经历三个关卡：<strong>机审过滤（敏感词/图片原创库）</strong> → <strong>初始公域测速池（200~300初始曝光）</strong> → <strong>CES 综合权重评分推流</strong>。
            </p>
            <div className="grid grid-3 mt12" style={{ gap: 12 }}>
              <div style={{ padding: 12, background: "var(--surface-2)", borderRadius: 8, border: "1px solid var(--border)" }}>
                <div className="strong" style={{ color: "#ff2442", fontSize: 14 }}>1. 机审与防刷关卡</div>
                <div className="muted mt4" style={{ fontSize: 12, lineHeight: 1.5 }}>
                  发布前 10 分钟系统自动比对敏感词库、违规引流词与图片 MD5/特征库。若踩中极限词或未报备营销，直接进入“隐形限流”（播放量死在 0~50）。
                </div>
              </div>
              <div style={{ padding: 12, background: "var(--surface-2)", borderRadius: 8, border: "1px solid var(--border)" }}>
                <div className="strong" style={{ color: "#3b82f6", fontSize: 14 }}>2. CES 评分公式</div>
                <div className="muted mt4" style={{ fontSize: 12, lineHeight: 1.5 }}>
                  CES = 点赞 (1分) + 收藏 (1分) + 评论 (4分) + 转发分享 (4分) + 关注 (8分)。评论区与关注的高权重决定了是否能突破到万级公域。
                </div>
              </div>
              <div style={{ padding: 12, background: "var(--surface-2)", borderRadius: 8, border: "1px solid var(--border)" }}>
                <div className="strong" style={{ color: "#10b981", fontSize: 14 }}>3. 完播率与停留时长</div>
                <div className="muted mt4" style={{ fontSize: 12, lineHeight: 1.5 }}>
                  读者在正文或图文滑动停留超过 5 秒，系统判定为高质量深度互动。首图吸引力（CTR）与第二张翻页悬念是完播的核心动力。
                </div>
              </div>
            </div>
          </div>

          {/* 卡片 2: 笔记被限流（零播放）5步急救复活指南 */}
          <div className="card card-pad">
            <h2 className="card-title row" style={{ alignItems: "center", gap: 8 }}>
              <ShieldAlert size={18} style={{ color: "#f59e0b" }} />
              笔记流量卡死（零播放/仅粉丝可见）5 步自救方案
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
              <div className="xhs-diag-row">
                <div className="strong" style={{ minWidth: 70, color: "#ff2442" }}>第一步</div>
                <div>
                  <span className="strong">薯条投放探测法（精准定位限流原因）</span>
                  <div className="muted mt2" style={{ fontSize: 12.5 }}>
                    点击笔记右上方「...」选择「推广/薯条」。如果提示“该笔记审核中/不符合推广规范”，则确认被平台算法判定违规限流；若可以正常加热，则纯粹是选题封面 CTR 缺乏吸引力。
                  </div>
                </div>
              </div>

              <div className="xhs-diag-row">
                <div className="strong" style={{ minWidth: 70, color: "#ff2442" }}>第二步</div>
                <div>
                  <span className="strong">使用左侧自查器全面排查</span>
                  <div className="muted mt2" style={{ fontSize: 12.5 }}>
                    将正文与标题粘入自查工具，检查是否存在极限绝对词（“最”、“顶级”）、虚假功效（“立竿见影”、“暴瘦”）或站外引流字样。
                  </div>
                </div>
              </div>

              <div className="xhs-diag-row">
                <div className="strong" style={{ minWidth: 70, color: "#ff2442" }}>第三步</div>
                <div>
                  <span className="strong">原地小幅修改 vs 仅自己可见重新发布</span>
                  <div className="muted mt2" style={{ fontSize: 12.5 }}>
                    发布 2 小时内的笔记，可直接点击「编辑」修改 1~2 处敏感情节后保存；如果发布超过 24 小时且曝光已停止，建议将该篇设为「仅自己可见」，隔 24 小时后重构前 3 张图片与标题重新发布，切勿直接删除。
                  </div>
                </div>
              </div>

              <div className="xhs-diag-row">
                <div className="strong" style={{ minWidth: 70, color: "#ff2442" }}>第四步</div>
                <div>
                  <span className="strong">官方申诉话术模板</span>
                  <div className="muted mt2" style={{ fontSize: 12.5 }}>
                    在创作服务平台发起人工申诉时，使用客观诚恳话术：“您好，本篇笔记为本人原创生活亲测经验，全篇已剔除任何夸大商业导流，符合小红书真诚分享社区理念，恳请审核老师重新复核开放公域推荐。”
                  </div>
                </div>
              </div>

              <div className="xhs-diag-row">
                <div className="strong" style={{ minWidth: 70, color: "#ff2442" }}>第五步</div>
                <div>
                  <span className="strong">账号权重恢复安全期</span>
                  <div className="muted mt2" style={{ fontSize: 12.5 }}>
                    若收到官方违规站内信，接下来的 3~7 天属于算法“观察期”。期间保持发 2~3 篇纯个人生活、无任何商品推广的自制图文，账号权重会自动恢复。
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 卡片 3: 主页合法引流与私信安全规范 */}
          <div className="card card-pad">
            <h2 className="card-title row" style={{ alignItems: "center", gap: 8 }}>
              <CheckCircle2 size={18} style={{ color: "#10b981" }} />
              主页合法引流与私信安全红线（防封号宝典）
            </h2>
            <div className="grid grid-2 mt12" style={{ gap: 12 }}>
              <div style={{ padding: 12, background: "var(--surface-2)", borderRadius: 8, border: "1px solid var(--border)" }}>
                <div className="strong" style={{ color: "#10b981", fontSize: 13.5 }}>✅ 官方允许的合规安全姿势</div>
                <ul className="muted mt6" style={{ fontSize: 12.5, paddingLeft: 18, lineHeight: 1.6 }}>
                  <li>在个人主页简介留下<strong>官方认证的企业邮箱或全网同名 IP</strong>。</li>
                  <li>使用主页<strong>「瞬间 / 打卡」</strong>背景图自然展示联系方式。</li>
                  <li>引导用户关注<strong>官方小红书店铺或群聊</strong>沉淀粉丝。</li>
                  <li>主页挂官方认证的“线下门店”或“专业号资质”。</li>
                </ul>
              </div>
              <div style={{ padding: 12, background: "var(--surface-2)", borderRadius: 8, border: "1px solid var(--border)" }}>
                <div className="strong" style={{ color: "#ef4444", fontSize: 13.5 }}>❌ 严厉打击的高危红线行为</div>
                <ul className="muted mt6" style={{ fontSize: 12.5, paddingLeft: 18, lineHeight: 1.6 }}>
                  <li>在正文、标题或图片水印中包含<strong>微信、二维码、手机号</strong>。</li>
                  <li>在评论区前 3 条直接回复自己的微信号或引导私信。</li>
                  <li>新号 24 小时内群发超过 10 封带外部联系方式的私信。</li>
                  <li>使用变相谐音或符号拆分（如：V心、威信、＋我）。</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
