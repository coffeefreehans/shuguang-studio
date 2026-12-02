import { CheckCircle2, ShieldAlert, Zap } from "lucide-react";

interface SafetyGuidePageProps {
  onNavigateToWiki?: () => void;
}

export function SafetyGuidePage({ onNavigateToWiki }: SafetyGuidePageProps) {
  return (
    <div className="wiki-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">限流与风控指南</h1>
          <p className="page-desc">
            CES 推荐机制、笔记限流排查自救与账号安全规范参考。
          </p>
        </div>
      </div>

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
                <span className="strong">
                  前往「创作百科」全面排查
                  {onNavigateToWiki && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      style={{ marginLeft: 8, color: "#ff2442", padding: "1px 8px", fontSize: 12 }}
                      onClick={onNavigateToWiki}
                    >
                      去自查 →
                    </button>
                  )}
                </span>
                <div className="muted mt2" style={{ fontSize: 12.5 }}>
                  将正文与标题粘入敏感词自查工具，检查是否存在极限绝对词（“最”、“顶级”）、虚假功效（“立竿见影”、“暴瘦”）或站外引流字样。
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
            主页合法引流与私信安全红线（防封号规范）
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
    </div>
  );
}
