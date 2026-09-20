import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  Bookmark,
  ChevronRight,
  Compass,
  FileText,
  Flame,
  Heart,
  Layers,
  Layout,
  LogIn,
  MessageCircle,
  Palette,
  PenTool,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  Zap,
  Share2,
  CheckCircle2,
} from "lucide-react";
import { PLAN_LABELS, type Plan } from "../../domain/types";
import { stripePriceCents } from "../../domain/billing";
import { BrandLogo } from "../BrandLogo";
import type { Page } from "../ui";

interface PortalHomeProps {
  userEmail?: string | null;
  userPlan?: Plan;
  onEnterConsole: (page?: Page) => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  onUpgrade: () => void;
  onQuickExplore?: (prompt: string) => void;
}

const PRESET_PROMPTS = [
  { icon: "👗", text: "职场大女主胶囊衣橱", tag: "穿搭" },
  { icon: "💄", text: "敏肌换季护肤避坑清单", tag: "美妆" },
  { icon: "☕", text: "藏在老城区的治愈咖啡馆", tag: "探店" },
  { icon: "📚", text: "25岁前读懂这5本逆袭神作", tag: "知识" },
  { icon: "🍳", text: "低卡高饱腹减脂便当排期", tag: "生活" },
];

export function PortalHome({
  userEmail,
  userPlan = "free",
  onEnterConsole,
  onOpenLogin,
  onLogout,
  onUpgrade,
  onQuickExplore,
}: PortalHomeProps) {
  const [exploreInput, setExploreInput] = useState("");
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<0 | 1 | 2 | 3>(0);
  const [selectedTitleIdx, setSelectedTitleIdx] = useState<number>(0);
  const [phoneLikes, setPhoneLikes] = useState<number>(18240);
  const [isLiked, setIsLiked] = useState<boolean>(false);
  const [showHeartBurst, setShowHeartBurst] = useState<boolean>(false);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(false);
  const [isFollowed, setIsFollowed] = useState<boolean>(false);

  function handleExploreSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const q = exploreInput.trim();
    if (onQuickExplore && q) {
      onQuickExplore(q);
    } else {
      onEnterConsole("generate");
    }
  }

  function handleChipClick(chipText: string) {
    setExploreInput(chipText);
    if (onQuickExplore) {
      onQuickExplore(chipText);
    } else {
      onEnterConsole("generate");
    }
  }

  function handleLikeClick() {
    if (!isLiked) {
      setIsLiked(true);
      setPhoneLikes((prev) => prev + 1);
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 900);
    } else {
      setIsLiked(false);
      setPhoneLikes((prev) => prev - 1);
    }
  }

  const isLoggedIn = !!userEmail;

  const MOCK_TITLES = [
    {
      title: "《听我一句劝！小个子穿阔腿裤避开这3个显矮大坑》",
      tag: "痛点钩子",
      score: "98.5分",
      readRate: "预估点击提升 +42%",
    },
    {
      title: "《终于有人把“胶囊衣橱”讲明白了！早八人一周不重样》",
      tag: "干货清单",
      score: "96.8分",
      readRate: "预估收藏提升 +55%",
    },
    {
      title: "《别瞎买了！优衣库这4件神仙基础款，穿出轻奢高级感》",
      tag: "避坑逆反",
      score: "95.2分",
      readRate: "预估互动提升 +38%",
    },
  ];

  return (
    <div className="bm-portal">
      {/* 极光流光背景层 (渐变光斑呼吸位移) */}
      <div className="xhs-aurora-wrap" aria-hidden>
        <div className="xhs-aurora-blob xhs-blob-1" />
        <div className="xhs-aurora-blob xhs-blob-2" />
        <div className="xhs-aurora-blob xhs-blob-3" />
        <div className="xhs-aurora-blob xhs-blob-4" />
        <div className="xhs-grid-pattern" />
      </div>

      {/* 顶部导航栏 */}
      <header className="bm-header">
        <div className="bm-header-in">
          <div
            className="bm-brand"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <BrandLogo size={36} className="bm-logo-wrap" />
            <div className="bm-brand-text">
              <span className="bm-brand-title">薯光</span>
              <span className="bm-brand-sep">|</span>
              <span className="bm-brand-sub">小红书 AI 运营平台</span>
            </div>
          </div>

          <nav className="bm-nav">
            <a href="#hero-cards" className="bm-nav-link">旗舰功能</a>
            <a href="#showcase" className="bm-nav-link">实景演练</a>
            <a href="#matrix" className="bm-nav-link">11大工坊</a>
            <a href="#pricing" className="bm-nav-link">商业定价</a>
            <a href="#footer" className="bm-nav-link">关于生态</a>
          </nav>

          <div className="bm-header-actions">
            <button
              className="bm-btn-console"
              onClick={() => onEnterConsole()}
              title="进入小红书 AI 运营控制台"
            >
              控制台
            </button>

            {isLoggedIn ? (
              <div className="bm-user-pill">
                <span className="bm-user-badge">{PLAN_LABELS[userPlan]}</span>
                <span className="bm-user-email">{userEmail}</span>
                <button
                  className="bm-btn-ghost-sm"
                  onClick={onLogout}
                  title="退出当前账号"
                >
                  退出
                </button>
              </div>
            ) : (
              <button className="bm-btn-login" onClick={onOpenLogin}>
                <LogIn size={14} style={{ marginRight: 4 }} />
                登录 / 注册
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero 主视觉区 */}
      <section className="bm-hero">
        <div className="bm-container text-center">
          <div className="bm-hero-badge">
            <Sparkles size={14} className="bm-badge-icon" />
            <span>小红书全链路 AI 运营平台 · <span className="bm-badge-highlight">sg.nexscp.com</span></span>
          </div>

          <h1 className="bm-hero-title">
            做爆款，何必碰运气<br />
            <span className="xhs-title-gradient">新一代小红书创作与矩阵运营引擎</span>
          </h1>

          <p className="bm-hero-sub">
            深度融合百万级小红书爆款图文高转化规律。从赛道起号、热点捕捉、四维标题、痛点正文、3:4 画报排版到定时自动发布与全景复盘。
          </p>

          {/* 交互式灵感探索搜索栏 */}
          <form className="bm-search-bar" onSubmit={handleExploreSubmit}>
            <Search size={18} className="bm-search-icon" />
            <input
              type="text"
              className="bm-search-input"
              placeholder="输入您的行业、赛道、产品或笔记选题（例如：秋季穿搭/敏肌护肤/探店指南）..."
              value={exploreInput}
              onChange={(e) => setExploreInput(e.target.value)}
            />
            <button type="submit" className="bm-search-btn" title="开启 AI 探索">
              <Send size={15} />
              <span>探索工坊</span>
            </button>
          </form>

          {/* 5 个可交互一键填充选题气泡 */}
          <div className="xhs-prompt-chips">
            {PRESET_PROMPTS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                className="xhs-prompt-chip"
                onClick={() => handleChipClick(chip.text)}
                title={`点击立即探索：${chip.text}`}
              >
                <span className="xhs-prompt-chip-icon">{chip.icon}</span>
                <span>{chip.text}</span>
                <span className="xhs-prompt-chip-tag">{chip.tag}</span>
              </button>
            ))}
          </div>

          {/* 三张核心旗舰卡 (带升腾小红心、3D层叠杂志画报、雷达波纹脉冲) */}
          <div className="xhs-hero-cards" id="hero-cards">
            {/* Card 1: 爆款图文创作工坊 (带飘升小红心动画) */}
            <div className="xhs-hero-card card-xhs-red" onClick={() => onEnterConsole("generate")}>
              <div className="xhs-floating-hearts" aria-hidden>
                <span className="xhs-float-heart h1">❤️</span>
                <span className="xhs-float-heart h2">❤️</span>
                <span className="xhs-float-heart h3">❤️</span>
              </div>

              <div className="xhs-card-top">
                <div className="xhs-icon-wrap icon-glow-red">
                  <Sparkles size={22} />
                </div>
                <div className="xhs-card-badge-pill badge-shimmer">
                  <Flame size={13} className="xhs-flame-flicker" />
                  <span>爆款文案工坊</span>
                </div>
              </div>

              <div className="xhs-card-body">
                <h3 className="xhs-card-title">爆款笔记创作工坊</h3>
                <p className="xhs-card-desc">
                  深度对齐小红书算法机制与受众阅读习惯。快速生成高点击标题、前3秒吸睛开头、情绪共鸣正文与合规敏感词自检。
                </p>

                {/* 拟真小红书爆款卡片预览微组件 */}
                <div className="xhs-mockup-note">
                  <div className="xhs-mockup-tag-row">
                    <span className="xhs-mockup-tag">热门选题模板</span>
                    <span className="xhs-mockup-time">社区合规质检已通过</span>
                  </div>
                  <div className="xhs-mockup-title">《普通人如何做好小红书？这3个避坑指南一定要看》</div>
                  <div className="xhs-mockup-stats">
                    <span className="xhs-mockup-stat"><Heart size={13} fill="#ffffff" color="#ffffff" /> 2.8w 点赞</span>
                    <span className="xhs-mockup-stat"><Bookmark size={13} fill="#ffffff" color="#ffffff" /> 1.9w 收藏</span>
                    <span className="xhs-mockup-stat"><MessageCircle size={13} /> 852 评论</span>
                  </div>
                </div>
              </div>

              <div className="xhs-card-footer">
                <span>进入创作工坊</span>
                <ArrowRight size={15} className="xhs-footer-arrow" />
              </div>
            </div>

            {/* Card 2: 3:4 视觉大片与排版 (立体 3D 景深层叠) */}
            <div className="xhs-hero-card card-xhs-easel" onClick={() => onEnterConsole("generate")}>
              <div className="xhs-card-top">
                <div className="xhs-icon-wrap icon-easel">
                  <Palette size={22} />
                </div>
                <div className="xhs-card-badge-pill badge-rose">
                  <span>3:4 视觉大片</span>
                </div>
              </div>

              <div className="xhs-card-body">
                <h3 className="xhs-card-title">3:4 图文封面排版</h3>
                <p className="xhs-card-desc">
                  专为小红书双列信息流竖屏定制。图文双栏即时预览，内置美妆穿搭、知识干货等 12 款主流高转化封面模板。
                </p>

                {/* 拟真 3:4 杂志封面 3D 景深层叠微缩视窗 */}
                <div className="xhs-3d-stage">
                  <div className="xhs-cover-stack">
                    <div className="xhs-cover-back" />
                    <div className="xhs-cover-front">
                      <div className="xhs-cover-badge">DAILY NOTES</div>
                      <div className="xhs-cover-title">生活方式与穿搭灵感</div>
                      <div className="xhs-cover-palette">
                        <span style={{ background: "#fbb6ce" }} />
                        <span style={{ background: "#fed7aa" }} />
                        <span style={{ background: "#cbd5e1" }} />
                      </div>
                      <div className="xhs-cover-foot">3:4 黄金画幅 · 杂志质感</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="xhs-card-footer">
                <span>预览排版模板</span>
                <ChevronRight size={15} className="xhs-footer-arrow" />
              </div>
            </div>

            {/* Card 3: 自动化排期分发与数据复盘 (带脉冲雷达波纹) */}
            <div className="xhs-hero-card card-xhs-sync" onClick={() => onEnterConsole("publish")}>
              <div className="xhs-card-top">
                <div className="xhs-icon-wrap icon-sync">
                  <Zap size={22} />
                </div>
                <div className="xhs-card-badge-pill badge-emerald">
                  <span>自动化工作流</span>
                </div>
              </div>

              <div className="xhs-card-body">
                <h3 className="xhs-card-title">自动发布与数据复盘</h3>
                <p className="xhs-card-desc">
                  支持 Chromium 托管定时发布与排期队列，自动同步笔记表现与曝光漏斗，沉淀可复制的爆款规律。
                </p>

                {/* 拟真自动化调度状态监控窗 (脉冲雷达) */}
                <div className="xhs-mockup-sync-dash">
                  <div className="xhs-sync-row">
                    <div className="xhs-radar-box">
                      <div className="xhs-radar-emitter">
                        <div className="xhs-radar-core" />
                        <div className="xhs-radar-wave" />
                      </div>
                      <span>定时排期监控中</span>
                    </div>
                    <span className="xhs-sync-time">晚高峰 20:00 流量档</span>
                  </div>

                  <div className="xhs-sync-progress-wrap">
                    <div className="xhs-sync-progress-bar" />
                  </div>

                  <div className="xhs-timeline-items">
                    <div className="xhs-timeline-item">
                      <span>草稿箱素材就绪</span>
                      <span>✓ 已同步</span>
                    </div>
                    <div className="xhs-timeline-item active">
                      <span>晚高峰队列调度</span>
                      <span>● 进行中</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="xhs-card-footer">
                <span>查看发布中心</span>
                <ChevronRight size={15} className="xhs-footer-arrow" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 创作者实景交互演练视窗 (Interactive Live Studio Showcase) */}
      <section className="xhs-showcase-section" id="showcase">
        <div className="bm-container">
          <div className="bm-section-head text-center">
            <div className="xhs-showcase-badge">
              <Sparkles size={13} />
              <span>现场实景体验 · 爆款生产流</span>
            </div>
            <h2 className="bm-section-title">所见即所得的爆款工坊实操</h2>
            <p className="bm-section-sub">
              体验小红书创作的核心环节，点击左侧各生产阶段，即时预览手机端真实呈现与互动效果
            </p>
          </div>

          <div className="xhs-showcase-grid">
            {/* 左侧：4 个交互阶段切换 Tab */}
            <div className="xhs-tabs-col">
              {/* Tab 0 */}
              <div
                className={`xhs-interactive-tab ${activeShowcaseTab === 0 ? "active" : ""}`}
                onClick={() => setActiveShowcaseTab(0)}
              >
                <div className="xhs-tab-header">
                  <div className="xhs-tab-icon-wrap">
                    <PenTool size={18} />
                  </div>
                  <div className="xhs-tab-title">1. 爆款标题工坊</div>
                  <span className="xhs-tab-badge">四维算法打分</span>
                </div>
                <div className="xhs-tab-sub">
                  前3秒抓住注意力。融合痛点钩子、具体数字、情绪反差与高频搜索热词，点击右侧直接切换标题方案。
                </div>
              </div>

              {/* Tab 1 */}
              <div
                className={`xhs-interactive-tab ${activeShowcaseTab === 1 ? "active" : ""}`}
                onClick={() => setActiveShowcaseTab(1)}
              >
                <div className="xhs-tab-header">
                  <div className="xhs-tab-icon-wrap">
                    <FileText size={18} />
                  </div>
                  <div className="xhs-tab-title">2. 情绪共鸣正文</div>
                  <span className="xhs-tab-badge">三段式黄金结构</span>
                </div>
                <div className="xhs-tab-sub">
                  痛点穿透开头 + 模块化干货清单 + 评论区留白互动，自然融入 Emoji 排版，告别大段无聊文本。
                </div>
              </div>

              {/* Tab 2 */}
              <div
                className={`xhs-interactive-tab ${activeShowcaseTab === 2 ? "active" : ""}`}
                onClick={() => setActiveShowcaseTab(2)}
              >
                <div className="xhs-tab-header">
                  <div className="xhs-tab-icon-wrap">
                    <Palette size={18} />
                  </div>
                  <div className="xhs-tab-title">3. 3:4 视觉大片排版</div>
                  <span className="xhs-tab-badge">双列流点击率翻倍</span>
                </div>
                <div className="xhs-tab-sub">
                  完美适配小红书移动端 3:4 黄金画幅，内置莫兰迪色彩卡、留白比例与大字报/清单式高点击排版。
                </div>
              </div>

              {/* Tab 3 */}
              <div
                className={`xhs-interactive-tab ${activeShowcaseTab === 3 ? "active" : ""}`}
                onClick={() => setActiveShowcaseTab(3)}
              >
                <div className="xhs-tab-header">
                  <div className="xhs-tab-icon-wrap">
                    <ShieldCheck size={18} />
                  </div>
                  <div className="xhs-tab-title">4. 违禁词雷达与合规</div>
                  <span className="xhs-tab-badge">社区 A+ 绿标</span>
                </div>
                <div className="xhs-tab-sub">
                  毫秒级扫描广告法极限词、医疗虚假宣传，并提供高转化情商平替建议，确保笔记免限流稳稳出圈。
                </div>
              </div>
            </div>

            {/* 右侧：高度拟真的小红书手机预览卡 (真机外壳 + 真实交互点赞/关注) */}
            <div className="xhs-phone-col">
              <div className="xhs-phone-shell">
                <div className="xhs-phone-island" />

                {/* 顶部手机状态栏 */}
                <div className="xhs-phone-bar">
                  <span>9:41</span>
                  <span>5G · 100%</span>
                </div>

                {/* 小红书博主导航头 */}
                <div className="xhs-phone-top-nav">
                  <div className="xhs-phone-user">
                    <div className="xhs-phone-avatar">薯</div>
                    <div>
                      <div className="xhs-phone-username">薯光灵感实验室</div>
                      <span style={{ fontSize: 10, color: "#94a3b8" }}>刚刚发布</span>
                    </div>
                  </div>

                  <button
                    className={`xhs-phone-follow-btn ${isFollowed ? "followed" : ""}`}
                    onClick={() => setIsFollowed(!isFollowed)}
                  >
                    {isFollowed ? "已关注" : "+ 关注"}
                  </button>
                </div>

                {/* 动态内容展示区 */}
                <div className="xhs-phone-body-content">
                  {/* Tab 0: 标题工坊 */}
                  {activeShowcaseTab === 0 && (
                    <div className="xhs-phone-titles-view">
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 4 }}>
                        💡 点击选中标题即可装配至笔记：
                      </div>
                      {MOCK_TITLES.map((item, idx) => (
                        <div
                          key={idx}
                          className={`xhs-phone-title-card ${selectedTitleIdx === idx ? "selected" : ""}`}
                          onClick={() => setSelectedTitleIdx(idx)}
                        >
                          <div className="xhs-phone-title-text">{item.title}</div>
                          <div className="xhs-phone-title-meta">
                            <span>标签：{item.tag}</span>
                            <span className="xhs-phone-score">{item.score} · {item.readRate}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tab 1: 正文写作 */}
                  {activeShowcaseTab === 1 && (
                    <div className="xhs-phone-writer-view">
                      <div className="xhs-writer-headline">
                        {MOCK_TITLES[selectedTitleIdx].title}
                      </div>
                      <p className="xhs-writer-para">
                        👗 姐妹们快看过来！为什么别人穿基础款是松弛高级感，自己穿总觉得像路人？
                      </p>
                      <p className="xhs-writer-para">
                        今天总结了小红书爆款穿搭博主都在用的【三段式黄金法则】：
                      </p>
                      <p className="xhs-writer-para">
                        1️⃣ 色彩不超过三种，善用莫兰迪低饱和色打底<br />
                        2️⃣ 上短下长+高腰线，视觉拉长腿部比例<br />
                        3️⃣ 善用金属小配饰与腕表点睛
                      </p>
                      <p className="xhs-writer-para" style={{ color: "#ff2442", fontWeight: 700 }}>
                        💬 你们平时最爱哪套搭配？在评论区告诉我，下期出合集！
                      </p>
                      <div className="xhs-writer-tag-row">
                        <span className="xhs-writer-tag">#小个子穿搭</span>
                        <span className="xhs-writer-tag">#胶囊衣橱</span>
                        <span className="xhs-writer-tag">#显高显瘦</span>
                        <span className="xhs-writer-tag">#日常穿搭灵感</span>
                      </div>
                    </div>
                  )}

                  {/* Tab 2: 3:4 视觉大片 */}
                  {activeShowcaseTab === 2 && (
                    <div className="xhs-phone-cover-view">
                      <div className="xhs-poster-badge">OOTD LOOKBOOK</div>
                      <div className="xhs-poster-main">
                        <div className="xhs-poster-title">松弛感秋日穿搭</div>
                        <div className="xhs-poster-sub">3:4 GOLDEN RATIO · 胶囊衣橱精选</div>
                      </div>
                      <div className="xhs-poster-foot">
                        <span>莫兰迪色系搭配方案</span>
                        <span style={{ color: "#ff2442", fontWeight: 800 }}>★ 爆款模板 04</span>
                      </div>
                    </div>
                  )}

                  {/* Tab 3: 违禁词雷达 */}
                  {activeShowcaseTab === 3 && (
                    <div className="xhs-phone-audit-view">
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#10b981", display: "flex", alignItems: "center", gap: 6 }}>
                        <CheckCircle2 size={16} />
                        <span>社区安全审查完成 · 综合评级 A+</span>
                      </div>

                      <div className="xhs-audit-card">
                        <div className="xhs-audit-warn-row">
                          <ShieldCheck size={14} />
                          <span>规避绝对化用词</span>
                        </div>
                        <div className="xhs-audit-diff">
                          <span className="xhs-audit-old">最显瘦神裤</span>
                          <span>➔ 推荐平替为</span>
                          <span className="xhs-audit-new">视觉显修长神裤</span>
                        </div>
                      </div>

                      <div className="xhs-audit-card">
                        <div className="xhs-audit-warn-row">
                          <ShieldCheck size={14} />
                          <span>规避极限承诺词</span>
                        </div>
                        <div className="xhs-audit-diff">
                          <span className="xhs-audit-old">绝对百分百出圈</span>
                          <span>➔ 推荐平替为</span>
                          <span className="xhs-audit-new">轻松营造高级氛围感</span>
                        </div>
                      </div>

                      <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>
                        ✓ 已规避广告法违规风险，推荐词保留原有吸引力与高转化率。
                      </div>
                    </div>
                  )}
                </div>

                {/* 底部可交互互动栏 (点击点赞数 +1 伴随升腾红心动效) */}
                <div className="xhs-phone-footer-bar">
                  <div className="xhs-phone-input-fake">说点什么...</div>

                  {/* 点赞按钮 */}
                  <button
                    className={`xhs-phone-action-btn ${isLiked ? "liked" : ""}`}
                    onClick={handleLikeClick}
                    title="点击点赞"
                  >
                    <Heart
                      size={17}
                      fill={isLiked ? "#ff2442" : "none"}
                      color={isLiked ? "#ff2442" : "#334155"}
                    />
                    <span>{phoneLikes.toLocaleString()}</span>
                    {showHeartBurst && <span className="xhs-heart-burst">+1 ❤️</span>}
                  </button>

                  {/* 收藏按钮 */}
                  <button
                    className="xhs-phone-action-btn"
                    onClick={() => setIsBookmarked(!isBookmarked)}
                    title="点击收藏"
                  >
                    <Bookmark
                      size={17}
                      fill={isBookmarked ? "#f59e0b" : "none"}
                      color={isBookmarked ? "#f59e0b" : "#334155"}
                    />
                    <span>{isBookmarked ? "9,241" : "9,240"}</span>
                  </button>

                  {/* 评论 */}
                  <div className="xhs-phone-action-btn">
                    <MessageCircle size={17} color="#334155" />
                    <span>682</span>
                  </div>

                  {/* 分享 */}
                  <div className="xhs-phone-action-btn">
                    <Share2 size={16} color="#334155" />
                    <span>341</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 11 大功能矩阵区 (阶段编排与直观导航) */}
      <section className="bm-section bg-alt" id="matrix">
        <div className="bm-container">
          <div className="bm-section-head text-center">
            <h2 className="bm-section-title">11 个专属工坊，串联选题到复盘全闭环</h2>
            <p className="bm-section-sub">
              专为小红书创作者生产流程量身打磨的模块化套件，每一步都直接转化为高点击与强互动
            </p>
          </div>

          <div className="bm-matrix-grid">
            {[
              { phase: "阶段一 · 起号与选题", icon: Compass, title: "起号总控 (Buddy)", desc: "诊断账号卡点，一键生成契合赛道的起号定位方案", page: "generate" },
              { phase: "阶段一 · 起号与选题", icon: User, title: "定位与人设 (Positioning)", desc: "挖掘赛道差异化，确立记忆点鲜明的小红书人设", page: "generate" },
              { phase: "阶段一 · 起号与选题", icon: Flame, title: "实时热点库 (HotPosts)", desc: "免登录采集榜单热帖，结合常青需求输出机会分", page: "ranking" },
              { phase: "阶段二 · 内容创作", icon: PenTool, title: "爆款标题工坊 (Titles)", desc: "批量生成 + 钩子/长度/情绪/具体四维算法评分", page: "generate" },
              { phase: "阶段二 · 内容创作", icon: FileText, title: "智能正文写作 (Writer)", desc: "三段式痛点穿透文案，直接存储至个人内容资产库", page: "generate" },
              { phase: "阶段二 · 内容创作", icon: Search, title: "关键词与 SEO (Keywords)", desc: "小红书下拉词与搜索词精准埋词，锁定长尾搜索流", page: "generate" },
              { phase: "阶段三 · 视觉排版", icon: Layout, title: "封面构图排版 (Cover)", desc: "大字报/对比图/清单式经典 3:4 封面设计", page: "generate" },
              { phase: "阶段三 · 视觉排版", icon: Layers, title: "多图模板排版 (Layout)", desc: "整篇笔记多张内页卡片规范化渲染与高清直出", page: "generate" },
              { phase: "阶段三 · 视觉排版", icon: Palette, title: "AI 生图工作流 (Imaging)", desc: "提示词自动增强，精准生成小红书质感配图", page: "generate" },
              { phase: "阶段四 · 质检与复盘", icon: ShieldCheck, title: "合规敏感词检测 (Audit)", desc: "广告法违规词、医疗极限词毫秒级规避与平替建议", page: "generate" },
              { phase: "阶段四 · 质检与复盘", icon: BarChart3, title: "作品全景复盘 (Review)", desc: "互动率拆解、完播曲线诊断与爆款规律沉淀", page: "review" },
              { phase: "阶段四 · 质检与复盘", icon: BookOpen, title: "标杆案例库 (Cases)", desc: "多类目真实出圈笔记深度逆向拆解与对标", page: "cases" },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={idx}
                  className="bm-matrix-card"
                  onClick={() => onEnterConsole(item.page as Page)}
                >
                  <span className="bm-matrix-phase-tag">{item.phase}</span>
                  <div className="bm-matrix-icon">
                    <Icon size={20} />
                  </div>
                  <h4 className="bm-matrix-title">{item.title}</h4>
                  <p className="bm-matrix-desc">{item.desc}</p>
                  <span className="bm-matrix-cta">去体验 →</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 商业定价区 */}
      <section className="bm-section" id="pricing">
        <div className="bm-container">
          <div className="bm-section-head text-center">
            <h2 className="bm-section-title">清晰透明的定价方案</h2>
            <p className="bm-section-sub">支持个人创作者起步体验，赋能机构团队规模化产出</p>
          </div>

          <div className="bm-pricing-grid">
            {/* Free 卡片 */}
            <div className="bm-price-card">
              <div className="bm-price-tier">Community 免费版</div>
              <div className="bm-price-amount">
                <span className="curr">¥</span>
                <span className="num">0</span>
                <span className="per">/ 注册即送 50 积分</span>
              </div>
              <p className="bm-price-note">适合个人创作者日常零散探索</p>
              <ul className="bm-price-features">
                <li><Check size={14} /> 注册送 50 积分（可写 3~4 篇全链路笔记）</li>
                <li><Check size={14} /> 常用选题与标题生成</li>
                <li><Check size={14} /> 基础违规词检测与合规排查</li>
                <li><Check size={14} /> 本地安全数据存储</li>
              </ul>
              <button className="bm-btn-outline" onClick={() => onEnterConsole()}>
                开始使用
              </button>
            </div>

            {/* Pro 卡片（突出） */}
            <div className="bm-price-card featured">
              <div className="bm-featured-ribbon">创作者首选</div>
              <div className="bm-price-tier">Pro 专业版</div>
              <div className="bm-price-amount">
                <span className="curr">¥</span>
                <span className="num">39</span>
                <span className="per">/ 月（年付折合 ¥24.9/月 或 ${(stripePriceCents("monthly") / 100).toFixed(2)}）</span>
              </div>
              <p className="bm-price-note">全功能解锁 · 创作者爆款生产力套件</p>
              <ul className="bm-price-features">
                <li><Check size={14} /> 每月 1,000 积分（可写 78 篇全套爆款笔记）</li>
                <li><Check size={14} /> 全部 11 大工坊功能无限制解锁</li>
                <li><Check size={14} /> 官方托管 DeepSeek 深度创作模型通道</li>
                <li><Check size={14} /> 3:4 竖版多图排版导出与一键自动发布</li>
                <li><Check size={14} /> 多账号人设档案管理与优先算力</li>
              </ul>
              <button className="bm-btn-primary" onClick={onUpgrade}>
                立即升级 Pro
              </button>
            </div>

            {/* Team / Enterprise 卡片 */}
            <div className="bm-price-card">
              <div className="bm-price-tier">Team 矩阵专业版</div>
              <div className="bm-price-amount">
                <span className="curr">¥</span>
                <span className="num">99</span>
                <span className="per">/ 月（年付 ¥799 / 年）</span>
              </div>
              <p className="bm-price-note">适合工作室、机构与矩阵操盘手</p>
              <ul className="bm-price-features">
                <li><Check size={14} /> 每月 3,000 积分（可写 230 篇全套爆款）</li>
                <li><Check size={14} /> 10 个账号矩阵管理与批量排期流水线</li>
                <li><Check size={14} /> 多成员权限与矩阵内容协作空间</li>
                <li><Check size={14} /> 专属工程师一对一保障支持</li>
              </ul>
              <button
                className="bm-btn-outline"
                onClick={() => window.open("mailto:support@nexscp.com?subject=Team矩阵版咨询")}
              >
                咨询开通
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 页脚 - 科技极简质感 */}
      <footer className="bm-footer" id="footer">
        <div className="bm-container">
          <div className="bm-footer-top">
            <div className="bm-footer-brand">
              <div className="bm-footer-logo">
                <BrandLogo size={28} className="bm-logo-wrap-sm" />
                <span className="bm-footer-name">薯光 · 小红书运营台</span>
              </div>
              <p className="bm-footer-desc">
                新一代小红书全链路 AI 创作与运营平台 · 赋能每一位认真记录生活的创作者。
              </p>
              <div className="bm-footer-meta">
                <span>官方域名：sg.nexscp.com</span>
                <span>商务合作：support@nexscp.com</span>
              </div>
            </div>

            <div className="bm-footer-links-grid">
              <div className="bm-footer-col">
                <h5>核心工坊</h5>
                <a onClick={() => onEnterConsole("generate")}>爆款文案生成</a>
                <a onClick={() => onEnterConsole("generate")}>3:4 图文排版</a>
                <a onClick={() => onEnterConsole("publish")}>自动发布排期</a>
                <a onClick={() => onEnterConsole("review")}>数据复盘</a>
              </div>
              <div className="bm-footer-col">
                <h5>控制台</h5>
                <a onClick={() => onEnterConsole("dashboard")}>工作台首页</a>
                <a onClick={() => onEnterConsole("library")}>内容资产库</a>
                <a onClick={() => onEnterConsole("ranking")}>热帖排行榜</a>
                <a onClick={() => onEnterConsole("settings")}>系统与 API</a>
              </div>
              <div className="bm-footer-col">
                <h5>生态与支持</h5>
                <a href="https://nexscp.com/" target="_blank" rel="noopener">Nexscp 平台</a>
                <a onClick={() => onEnterConsole("settings")}>系统与服务配置</a>
                <a onClick={onOpenLogin}>账号安全中心</a>
              </div>
            </div>
          </div>

          <div className="bm-footer-bottom">
            <span>© 2026 薯光 (sg.nexscp.com). All rights reserved.</span>
            <span>用心创作，赋能可信运营智能</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
