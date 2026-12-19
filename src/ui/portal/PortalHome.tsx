import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  FileText,
  Flame,
  Hash,
  Heart,
  Layers,
  Layout,
  Lightbulb,
  LogIn,
  MessageCircle,
  Palette,
  PenTool,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  User,
  Wand2,
  Zap,
} from "lucide-react";
import { PLAN_LABELS, type Plan } from "../../domain/types";
import {
  PRO_PERIODS,
  getPeriod,
  monthlyEquivalentCents,
  savingsPercent,
  stripePriceCents,
  type BillingPeriod,
} from "../../domain/billing";
import { FEATURE_CREDITS } from "../../domain/credits";
import { BrandLogo } from "../BrandLogo";
import type { Page } from "../ui";
import "./portal.css";

interface PortalHomeProps {
  userEmail?: string | null;
  userPlan?: Plan;
  upgrading?: boolean;
  onEnterConsole: (page?: Page) => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  onUpgrade: (period?: BillingPeriod) => void;
  onQuickExplore?: (prompt: string) => void;
}

const PRESET_TOPICS = [
  { tag: "#秋日胶囊衣橱", prompt: "小个子秋日胶囊衣橱显高穿搭", category: "穿搭" },
  { tag: "#换季护肤不踩雷", prompt: "敏肌换季精简护肤避坑清单", category: "美妆" },
  { tag: "#搞钱女孩的日常", prompt: "普通人做小红书第30天实操复盘", category: "自媒体" },
  { tag: "#打工人自救指南", prompt: "拒绝精神内耗的高效职场沟通话术", category: "职场" },
  { tag: "#减脂期吃什么", prompt: "一周不重样低卡高饱腹减脂便当", category: "生活" },
];

type FeaturePillarId = "all" | "studio" | "intel" | "ops" | "safety";

interface FeatureItem {
  pillar: Exclude<FeaturePillarId, "all">;
  pillarLabel: string;
  icon: typeof Compass;
  title: string;
  desc: string;
  creditBadge: string;
  isFree?: boolean;
  page: Page;
}

const FEATURE_ITEMS: FeatureItem[] = [
  // 1. AI 工坊矩阵
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 策划",
    icon: Compass,
    title: "账号定位与人设",
    desc: "设定赛道、受众与差异化风格，一键生成账号简介并联动全站创作语境。",
    creditBadge: `${FEATURE_CREDITS.positioning} 积分 · 本地免费`,
    page: "generate",
  },
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 策划",
    icon: Flame,
    title: "热点选题挖掘",
    desc: "结合热榜趋势与常青需求生成差异化选题和前3秒钩子，选定直接开写。",
    creditBadge: `${FEATURE_CREDITS.hotspot} 积分 · 手动免费`,
    page: "generate",
  },
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 诊断",
    icon: User,
    title: "账号诊断 (Buddy)",
    desc: "结合档案与历史笔记数据，由本地规则引擎实时诊断当前起号阶段与卡点。",
    creditBadge: "0 积分 · 永久免费",
    isFree: true,
    page: "generate",
  },
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 创作",
    icon: FileText,
    title: "爆款成文 & 7天周更",
    desc: "输出痛点正文、多组标题、标签与首评引导；支持单篇精写或一周7篇批量生成。",
    creditBadge: `${FEATURE_CREDITS.writer} 积分/篇 · 手动免费`,
    page: "generate",
  },
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 搜索",
    icon: Search,
    title: "搜索埋词 (SEO)",
    desc: "扩展核心词、长尾词、场景词与人群词，智能检查标题正文埋词并锁定搜索流量。",
    creditBadge: `${FEATURE_CREDITS.keywords} 积分 · 本地免费`,
    page: "generate",
  },
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 创作",
    icon: PenTool,
    title: "四维爆款标题",
    desc: "批量产出痛点/反差/清单/教程风标题候选，以钩子、长度、情绪、具体性四维打分。",
    creditBadge: `${FEATURE_CREDITS.titles} 积分`,
    page: "generate",
  },
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 视觉",
    icon: Layout,
    title: "3:4 封面制作",
    desc: "提炼封面核心卖点与大字报/对比图/清单风配色，1080×1440 高清 PNG 免费直出。",
    creditBadge: `${FEATURE_CREDITS.cover} 积分方案 · 出图免费`,
    page: "generate",
  },
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 视觉",
    icon: Layers,
    title: "多页 3:4 图文排版",
    desc: "将长文拆解为 4–10 页小红书竖版卡片结构，逐页微调并一键导出成套图文。",
    creditBadge: `${FEATURE_CREDITS.layout} 积分方案 · 出图免费`,
    page: "generate",
  },
  {
    pillar: "studio",
    pillarLabel: "AI 工坊 · 视觉",
    icon: Palette,
    title: "AI 系列配图指南",
    desc: "生成账号统一视觉规范、专属色板与高清生图提示词，保持主页高级感一致性。",
    creditBadge: `${FEATURE_CREDITS.imaging} 积分`,
    page: "generate",
  },

  // 2. 爆款情报站
  {
    pillar: "intel",
    pillarLabel: "爆款情报 · 推流",
    icon: Lightbulb,
    title: "笔记灵感中心",
    desc: "精选带平台官方推流扶持的官方话题标签与高热度选题，一键带入笔记写作。",
    creditBadge: "免费浏览",
    isFree: true,
    page: "inspiration",
  },
  {
    pillar: "intel",
    pillarLabel: "爆款情报 · 监控",
    icon: TrendingUp,
    title: "全网热榜与竞品监控",
    desc: "免登录采集各赛道热榜笔记，支持竞品关键词趋势追踪与评论区痛点深度洞察。",
    creditBadge: "采集免费 · 拆解 5 积分",
    page: "ranking",
  },
  {
    pillar: "intel",
    pillarLabel: "爆款情报 · 拆解",
    icon: BookOpen,
    title: "对标案例库",
    desc: "沉淀真实出圈笔记的开头钩子、段落大纲与写作要点，一键仿写同款爆款结构。",
    creditBadge: "本地免费 · AI 拆解 5 积分",
    page: "cases",
  },

  // 3. 内容运营与发布复盘
  {
    pillar: "ops",
    pillarLabel: "内容运营 · 资产",
    icon: BookOpen,
    title: "内容库与质量门禁",
    desc: "草稿/待发布/已发布全生命周期管理，一站式改稿补图，发布前自动执行质量门禁。",
    creditBadge: "0 积分 · 永久免费",
    isFree: true,
    page: "library",
  },
  {
    pillar: "ops",
    pillarLabel: "内容运营 · 分发",
    icon: Calendar,
    title: "发布排期与自动发布",
    desc: "日历排期管理，支持图文/纯文字形态切换与 Chromium 驱动自动发布或存草稿箱。",
    creditBadge: "0 积分 · 永久免费",
    isFree: true,
    page: "publish",
  },
  {
    pillar: "ops",
    pillarLabel: "内容运营 · 数据",
    icon: BarChart3,
    title: "数据看板与扫码同步",
    desc: "覆盖账号概览、内容分析与粉丝数据三大维度，扫码同步真实表现并做六维体检复盘。",
    creditBadge: "0 积分 · 永久免费",
    isFree: true,
    page: "review",
  },

  // 4. 创作百科与安全风控
  {
    pillar: "safety",
    pillarLabel: "安全合规 · 百科",
    icon: ShieldCheck,
    title: "敏感词合规自查",
    desc: "毫秒级扫描广告法极限词、医疗功效词与违规引流话术，支持一键安全替换。",
    creditBadge: "0 积分 · 免费工具",
    isFree: true,
    page: "wiki",
  },
  {
    pillar: "safety",
    pillarLabel: "安全合规 · 改写",
    icon: Wand2,
    title: "AI 味检测与真人口吻改写",
    desc: "自动识别 AI 套话、Markdown 符号与长难句并评分，一键去 AI 味还原小红书真人分享感。",
    creditBadge: "0 积分 · 免费工具",
    isFree: true,
    page: "wiki",
  },
  {
    pillar: "safety",
    pillarLabel: "安全合规 · 风控",
    icon: ShieldAlert,
    title: "限流与 CES 风控指南",
    desc: "解密小红书 CES 推荐漏斗（赞1/藏1/评4/转4/关8），提供零播放 5 步急救与申诉模板。",
    creditBadge: "0 积分 · 免费指南",
    isFree: true,
    page: "safety",
  },
];

const SHOWCASE_TABS = [
  {
    id: 0 as const,
    icon: Flame,
    title: "1. 热点灵感 & 搜索埋词",
    badge: "官方推流 + SEO",
    desc: "抓取热榜话题与官方扶持标签，自动拓展长尾搜索词，从源头锁定高流量选题。",
  },
  {
    id: 1 as const,
    icon: PenTool,
    title: "2. 四维标题 & 爆款成文",
    badge: "支持7篇周更",
    desc: "钩子/长度/情绪/具体四维打分选标题，生成痛点开头、干货清单与首评互动引导。",
  },
  {
    id: 2 as const,
    icon: Palette,
    title: "3. 3:4 封面 & 多页图文直出",
    badge: "高清 PNG 免费导出",
    desc: "提炼封面主副文案，将长文自动拆分为 4–10 页 3:4 竖版图文卡片，所见即所得。",
  },
  {
    id: 3 as const,
    icon: ShieldCheck,
    title: "4. 敏感词雷达 & 去 AI 味",
    badge: "创作百科三合一",
    desc: "先查广告法极限词并一键平替，再测 AI 味指数、去套话转成真人口语分享感。",
  },
  {
    id: 4 as const,
    icon: BarChart3,
    title: "5. 自动发布 & CES 数据复盘",
    badge: "扫码同步 · 闭环增长",
    desc: "通过质量门禁后一键存入小红书草稿箱或自动发布，扫码回填数据并沉淀爆款公式。",
  },
];

const MOCK_TITLES = [
  {
    title: "听我一句劝！小个子穿阔腿裤避开这3个显矮大坑",
    tag: "痛点钩子",
    score: "98.5分",
    lift: "点击率预估 +42%",
  },
  {
    title: "终于有人把「胶囊衣橱」讲明白了！早八人一周不重样",
    tag: "干货清单",
    score: "96.8分",
    lift: "收藏率预估 +55%",
  },
  {
    title: "别瞎买了！基础款穿出松弛高级感，靠这3个公式",
    tag: "反差教程",
    score: "95.2分",
    lift: "互动率预估 +38%",
  },
];

const MOCK_CAROUSEL_PAGES = [
  {
    tag: "COVER · 第 1/4 页",
    headline: "小个子秋日胶囊衣橱",
    sub: "3个显高公式 · 一周穿搭不重样",
    palette: ["#FF2442", "#FFE4E8", "#1F1B1D"],
    styleName: "大字报种草风",
  },
  {
    tag: "PAGE · 第 2/4 页",
    headline: "公式 01：上短下长",
    sub: "腰线提高 5cm，视觉拉长腿部比例 1:1.6",
    palette: ["#FFF0F2", "#FF526A", "#4A3E42"],
    styleName: "干货卡片风",
  },
  {
    tag: "PAGE · 第 3/4 页",
    headline: "公式 02：三色原则",
    sub: "燕麦白 + 暖驼 + 一点小红书红提气色",
    palette: ["#FFF8F4", "#E6B8A2", "#FF2442"],
    styleName: "色卡对比风",
  },
];

function formatYuan(cents: number): string {
  const v = cents / 100;
  return Number.isInteger(v) ? `${v}` : v.toFixed(1);
}

export function PortalHome({
  userEmail,
  userPlan = "free",
  upgrading = false,
  onEnterConsole,
  onOpenLogin,
  onLogout,
  onUpgrade,
  onQuickExplore,
}: PortalHomeProps) {
  const [exploreInput, setExploreInput] = useState("");
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [selectedTitleIdx, setSelectedTitleIdx] = useState<number>(0);
  const [coverPageIdx, setCoverPageIdx] = useState<number>(0);
  const [activePillar, setActivePillar] = useState<FeaturePillarId>("all");
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>("yearly");

  const [phoneLikes, setPhoneLikes] = useState<number>(18240);
  const [isLiked, setIsLiked] = useState<boolean>(false);
  const [showHeartBurst, setShowHeartBurst] = useState<boolean>(false);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(false);
  const [isFollowed, setIsFollowed] = useState<boolean>(false);

  const isLoggedIn = !!userEmail;
  const activePeriodMeta = getPeriod(billingPeriod);
  const activeSavings = savingsPercent(activePeriodMeta);

  const visibleFeatures =
    activePillar === "all"
      ? FEATURE_ITEMS
      : FEATURE_ITEMS.filter((f) => f.pillar === activePillar);

  function handleExploreSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const q = exploreInput.trim();
    if (onQuickExplore && q) {
      onQuickExplore(q);
    } else {
      onEnterConsole("generate");
    }
  }

  function handleChipClick(prompt: string) {
    setExploreInput(prompt);
    if (onQuickExplore) {
      onQuickExplore(prompt);
    } else {
      onEnterConsole("generate");
    }
  }

  function handleLikeClick() {
    if (!isLiked) {
      setIsLiked(true);
      setPhoneLikes((prev) => prev + 1);
      setShowHeartBurst(true);
      window.setTimeout(() => setShowHeartBurst(false), 900);
    } else {
      setIsLiked(false);
      setPhoneLikes((prev) => prev - 1);
    }
  }

  return (
    <div className="bm-portal xhs-red-portal">
      {/* 小红书暖红氛围背景层 */}
      <div className="xhs-aurora-wrap" aria-hidden>
        <div className="xhs-aurora-blob xhs-blob-1" />
        <div className="xhs-aurora-blob xhs-blob-2" />
        <div className="xhs-aurora-blob xhs-blob-3" />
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
              <span className="bm-brand-badge">小红书 AI 运营台</span>
            </div>
          </div>

          <nav className="bm-nav" aria-label="官网导航">
            <a href="#hero-cards" className="bm-nav-link">核心引擎</a>
            <a href="#showcase" className="bm-nav-link">实景演练</a>
            <a href="#matrix" className="bm-nav-link">功能全景</a>
            <a href="#safety-strip" className="bm-nav-link">合规风控</a>
            <a href="#pricing" className="bm-nav-link">算力定价</a>
          </nav>

          <div className="bm-header-actions">
            <button
              className="bm-btn-console"
              onClick={() => onEnterConsole()}
              title="进入小红书运营控制台"
            >
              进入控制台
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
                <LogIn size={14} style={{ marginRight: 5 }} />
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
            <span className="xhs-live-dot" aria-hidden />
            <span>小红书创作者全链路 AI 工作台</span>
            <span className="bm-badge-divider">·</span>
            <span className="bm-badge-highlight">注册即送 100 积分</span>
          </div>

          <h1 className="bm-hero-title">
            写好每一篇小红书，
            <br />
            <span className="xhs-title-gradient">从灵感、出图到合规发布</span>
          </h1>

          <p className="bm-hero-sub">
            串联「账号定位与热榜情报 · 四维标题与爆款成文 · 3:4 多页图文直出 · 敏感词与去 AI 味 · 自动发布与 CES 复盘」，让好内容稳定被看见。
          </p>

          {/* 交互式选题创作搜索栏 */}
          <form className="bm-search-bar" onSubmit={handleExploreSubmit}>
            <Search size={18} className="bm-search-icon" />
            <input
              type="text"
              className="bm-search-input"
              placeholder="输入你的赛道、产品或想写的笔记选题（如：梨形身材秋日穿搭 / 敏肌精简护肤）..."
              value={exploreInput}
              onChange={(e) => setExploreInput(e.target.value)}
            />
            <button type="submit" className="bm-search-btn">
              <Sparkles size={15} />
              <span>立即写笔记</span>
            </button>
          </form>

          {/* 小红书热门 #话题 气泡 */}
          <div className="xhs-prompt-chips">
            {PRESET_TOPICS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                className="xhs-prompt-chip"
                onClick={() => handleChipClick(chip.prompt)}
                title={`一键带入选题：${chip.prompt}`}
              >
                <Hash size={12} className="xhs-chip-hash" />
                <span>{chip.tag.replace(/^#/, "")}</span>
                <span className="xhs-prompt-chip-tag">{chip.category}</span>
              </button>
            ))}
          </div>

          {/* 3 张小红书红核心能力旗舰卡 */}
          <div className="xhs-hero-cards" id="hero-cards">
            {/* Card 1: 小红书正红主卡 - 灵感、成文与周更 */}
            <div
              className="xhs-hero-card card-xhs-red"
              onClick={() => onEnterConsole("generate")}
            >
              <div className="xhs-floating-hearts" aria-hidden>
                <span className="xhs-float-heart h1">❤️</span>
                <span className="xhs-float-heart h2">❤️</span>
                <span className="xhs-float-heart h3">❤️</span>
              </div>

              <div className="xhs-card-top">
                <div className="xhs-icon-wrap icon-glow-red">
                  <Sparkles size={21} />
                </div>
                <div className="xhs-card-badge-pill badge-shimmer">
                  <Flame size={13} className="xhs-flame-flicker" />
                  <span>爆款成文 · 7天周更</span>
                </div>
              </div>

              <div className="xhs-card-body">
                <h3 className="xhs-card-title">定位 · 选题 · 爆款写作</h3>
                <p className="xhs-card-desc">
                  从账号定位、全网热榜与官方推流灵感出发，一键生成四维评分标题、痛点正文、搜索埋词与首评互动，支持一周 7 篇批量出稿。
                </p>

                <div className="xhs-mockup-note">
                  <div className="xhs-mockup-tag-row">
                    <span className="xhs-mockup-tag">🔥 官方推流话题</span>
                    <span className="xhs-mockup-time">已埋入长尾搜索词</span>
                  </div>
                  <div className="xhs-mockup-title">
                    《普通人做小红书第30天：这3个CES起号误区千万别踩》
                  </div>
                  <div className="xhs-mockup-stats">
                    <span className="xhs-mockup-stat">
                      <Heart size={13} fill="#ffffff" color="#ffffff" /> 2.8w
                    </span>
                    <span className="xhs-mockup-stat">
                      <Bookmark size={13} fill="#ffffff" color="#ffffff" /> 1.9w
                    </span>
                    <span className="xhs-mockup-stat">
                      <MessageCircle size={13} /> 852
                    </span>
                  </div>
                </div>
              </div>

              <div className="xhs-card-footer">
                <span>进入 AI 工坊矩阵</span>
                <ArrowRight size={15} className="xhs-footer-arrow" />
              </div>
            </div>

            {/* Card 2: 3:4 封面与多页图文直出 */}
            <div
              className="xhs-hero-card card-xhs-easel"
              onClick={() => onEnterConsole("generate")}
            >
              <div className="xhs-card-top">
                <div className="xhs-icon-wrap icon-easel">
                  <Palette size={21} />
                </div>
                <div className="xhs-card-badge-pill badge-rose">
                  <span>1080×1440 · 出图免费</span>
                </div>
              </div>

              <div className="xhs-card-body">
                <h3 className="xhs-card-title">3:4 封面 & 多页图文卡</h3>
                <p className="xhs-card-desc">
                  自动提炼封面卖点与视觉配色，将长文拆分为 4–10 页小红书黄金 3:4 竖版卡片，高清 PNG 渲染永久 0 积分导出。
                </p>

                <div className="xhs-3d-stage">
                  <div className="xhs-cover-stack">
                    <div className="xhs-cover-back" />
                    <div className="xhs-cover-front">
                      <div className="xhs-cover-badge">3:4 REDNOTE</div>
                      <div className="xhs-cover-title">松弛感胶囊衣橱显高公式</div>
                      <div className="xhs-cover-palette">
                        <span style={{ background: "#ff2442" }} />
                        <span style={{ background: "#ff9ebb" }} />
                        <span style={{ background: "#ffd8c2" }} />
                      </div>
                      <div className="xhs-cover-foot">大字报 / 清单 / 对比图 · 1/6页</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="xhs-card-footer">
                <span>制作 3:4 封面排版</span>
                <ChevronRight size={15} className="xhs-footer-arrow" />
              </div>
            </div>

            {/* Card 3: 合规去 AI 味 + 自动发布 + 数据复盘 */}
            <div
              className="xhs-hero-card card-xhs-sync"
              onClick={() => onEnterConsole("wiki")}
            >
              <div className="xhs-card-top">
                <div className="xhs-icon-wrap icon-sync">
                  <ShieldCheck size={21} />
                </div>
                <div className="xhs-card-badge-pill badge-rose-outline">
                  <span>合规 · 发布 · 复盘</span>
                </div>
              </div>

              <div className="xhs-card-body">
                <h3 className="xhs-card-title">百科质检 · 发布与复盘</h3>
                <p className="xhs-card-desc">
                  内置敏感词合规雷达与去 AI 味改写，通过内容库质量门禁后一键发布至草稿箱，扫码同步真实数据做 CES 复盘。
                </p>

                <div className="xhs-mockup-sync-dash">
                  <div className="xhs-sync-row">
                    <div className="xhs-radar-box">
                      <div className="xhs-radar-emitter">
                        <div className="xhs-radar-core" />
                        <div className="xhs-radar-wave" />
                      </div>
                      <span>全链路质检通过</span>
                    </div>
                    <span className="xhs-sync-time">CES 安全 A+</span>
                  </div>

                  <div className="xhs-sync-progress-wrap">
                    <div className="xhs-sync-progress-bar" />
                  </div>

                  <div className="xhs-timeline-items">
                    <div className="xhs-timeline-item">
                      <span>敏感词替换 & 去 AI 味</span>
                      <span className="xhs-tl-ok">✓ 0 风险</span>
                    </div>
                    <div className="xhs-timeline-item">
                      <span>自动填入小红书草稿箱</span>
                      <span className="xhs-tl-ok">✓ 就绪</span>
                    </div>
                    <div className="xhs-timeline-item active">
                      <span>扫码同步真实曝光数据</span>
                      <span>● 实时追踪</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="xhs-card-footer">
                <span>体验创作百科与风控</span>
                <ChevronRight size={15} className="xhs-footer-arrow" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 核心亮点 2：创作者实景演练台（5 个真实阶段 + 小红书 App 拟真手机） */}
      <section className="xhs-showcase-section" id="showcase">
        <div className="bm-container">
          <div className="bm-section-head text-center">
            <div className="xhs-showcase-badge">
              <Sparkles size={13} />
              <span>实景交互演练 · 小红书创作全闭环</span>
            </div>
            <h2 className="bm-section-title">一篇万赞笔记是怎样炼成的</h2>
            <p className="bm-section-sub">
              点击左侧 5 个真实生产环节，右侧小红书真机视窗实时联动展示结果与互动反馈
            </p>
          </div>

          <div className="xhs-showcase-grid">
            {/* 左侧 5 个真实阶段 */}
            <div className="xhs-tabs-col">
              {SHOWCASE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeShowcaseTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    className={`xhs-interactive-tab ${active ? "active" : ""}`}
                    onClick={() => setActiveShowcaseTab(tab.id)}
                  >
                    <div className="xhs-tab-header">
                      <div className="xhs-tab-icon-wrap">
                        <Icon size={17} />
                      </div>
                      <div className="xhs-tab-title">{tab.title}</div>
                      <span className="xhs-tab-badge">{tab.badge}</span>
                    </div>
                    <div className="xhs-tab-sub">{tab.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* 右侧小红书 App 真机预览 */}
            <div className="xhs-phone-col">
              <div className="xhs-phone-shell">
                <div className="xhs-phone-island" />

                <div className="xhs-phone-bar">
                  <span>9:41</span>
                  <span>5G · 100%</span>
                </div>

                <div className="xhs-phone-top-nav">
                  <div className="xhs-phone-user">
                    <div className="xhs-phone-avatar">薯</div>
                    <div>
                      <div className="xhs-phone-username">薯光灵感实验室</div>
                      <span className="xhs-phone-time">小红书博主 · 刚刚更新</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`xhs-phone-follow-btn ${isFollowed ? "followed" : ""}`}
                    onClick={() => setIsFollowed(!isFollowed)}
                  >
                    {isFollowed ? "已关注" : "+ 关注"}
                  </button>
                </div>

                <div className="xhs-phone-body-content">
                  {/* Tab 0: 热点灵感 & 搜索埋词 */}
                  {activeShowcaseTab === 0 && (
                    <div className="xhs-phone-intel-view">
                      <div className="xhs-phone-tip">
                        <Flame size={13} color="#ff2442" />
                        <span>今日推荐推流选题 + 搜索词布局</span>
                      </div>

                      <div className="xhs-intel-box">
                        <div className="xhs-intel-top">
                          <span className="xhs-intel-tag">#秋日穿搭灵感</span>
                          <span className="xhs-intel-heat">热度 95</span>
                        </div>
                        <div className="xhs-intel-buff">🍂 官方穿搭秋季专项曝光扶持</div>
                        <div className="xhs-intel-title">
                          微胖梨形身材请进！这套秋日胶囊衣橱谁穿谁显瘦5斤
                        </div>
                      </div>

                      <div className="xhs-seo-block">
                        <div className="xhs-seo-head">建议埋入搜索词（SEO）</div>
                        <div className="xhs-seo-pills">
                          <span className="xhs-seo-pill core">核心：秋季穿搭</span>
                          <span className="xhs-seo-pill">长尾：梨形身材显瘦</span>
                          <span className="xhs-seo-pill">场景：早八通勤</span>
                          <span className="xhs-seo-pill">人群：小个子女生</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="xhs-phone-cta-inline"
                        onClick={() => onEnterConsole("inspiration")}
                      >
                        去笔记灵感库查看更多推流选题 →
                      </button>
                    </div>
                  )}

                  {/* Tab 1: 四维标题 & 爆款成文 */}
                  {activeShowcaseTab === 1 && (
                    <div className="xhs-phone-writer-view">
                      <div className="xhs-phone-tip">
                        <PenTool size={13} color="#ff2442" />
                        <span>点选四维评分标题，实时装配至正文：</span>
                      </div>

                      <div className="xhs-mini-title-list">
                        {MOCK_TITLES.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className={`xhs-phone-title-card ${selectedTitleIdx === idx ? "selected" : ""}`}
                            onClick={() => setSelectedTitleIdx(idx)}
                          >
                            <div className="xhs-phone-title-text">{item.title}</div>
                            <div className="xhs-phone-title-meta">
                              <span>{item.tag}</span>
                              <span className="xhs-phone-score">
                                {item.score} · {item.lift}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>

                      <div className="xhs-writer-preview-box">
                        <div className="xhs-writer-headline">
                          {MOCK_TITLES[selectedTitleIdx].title}
                        </div>
                        <p className="xhs-writer-para">
                          姐妹们快看！为什么别人穿基础款松弛又高级，自己总觉得差点意思？
                        </p>
                        <p className="xhs-writer-para">
                          1️⃣ 上短下长拉高腰线 · 2️⃣ 全身不超过3个颜色 · 3️⃣ 配饰提亮重点
                        </p>
                        <p className="xhs-writer-cta-comment">
                          💬 你们最喜欢第几套？评论区告诉我，下期直接出链接清单！
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Tab 2: 3:4 封面 & 多页图文直出 */}
                  {activeShowcaseTab === 2 && (
                    <div className="xhs-phone-carousel-wrap">
                      <div className="xhs-phone-cover-view">
                        <div className="xhs-poster-badge">
                          {MOCK_CAROUSEL_PAGES[coverPageIdx].tag}
                        </div>
                        <div className="xhs-poster-main">
                          <div className="xhs-poster-title">
                            {MOCK_CAROUSEL_PAGES[coverPageIdx].headline}
                          </div>
                          <div className="xhs-poster-sub">
                            {MOCK_CAROUSEL_PAGES[coverPageIdx].sub}
                          </div>
                          <div className="xhs-poster-dots">
                            {MOCK_CAROUSEL_PAGES[coverPageIdx].palette.map((hex, i) => (
                              <span key={i} style={{ background: hex }} />
                            ))}
                          </div>
                        </div>
                        <div className="xhs-poster-foot">
                          <span>{MOCK_CAROUSEL_PAGES[coverPageIdx].styleName}</span>
                          <span style={{ color: "#ff2442", fontWeight: 800 }}>
                            1080×1440 免费导出
                          </span>
                        </div>
                      </div>

                      <div className="xhs-carousel-switcher">
                        {MOCK_CAROUSEL_PAGES.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className={`xhs-carousel-pill ${coverPageIdx === idx ? "active" : ""}`}
                            onClick={() => setCoverPageIdx(idx)}
                          >
                            {idx === 0 ? "封面" : `内页 ${idx}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tab 3: 敏感词 & 去 AI 味自查 */}
                  {activeShowcaseTab === 3 && (
                    <div className="xhs-phone-audit-view">
                      <div className="xhs-audit-pass-banner">
                        <CheckCircle2 size={16} />
                        <span>敏感词与 AI 味双重排查完成 · 评级 A+</span>
                      </div>

                      <div className="xhs-audit-card">
                        <div className="xhs-audit-warn-row">
                          <ShieldAlert size={13} />
                          <span>敏感词雷达（一键安全替换）</span>
                        </div>
                        <div className="xhs-audit-diff">
                          <span className="xhs-audit-old">全网最显瘦神裤</span>
                          <span>➔</span>
                          <span className="xhs-audit-new">视觉显修长宝藏裤</span>
                        </div>
                      </div>

                      <div className="xhs-audit-card">
                        <div className="xhs-audit-warn-row">
                          <Wand2 size={13} />
                          <span>去 AI 味改写（AI 痕迹 82% → 11%）</span>
                        </div>
                        <div className="xhs-audit-diff">
                          <span className="xhs-audit-old">总而言之，值得您入手</span>
                          <span>➔</span>
                          <span className="xhs-audit-new">实测一周真香，闭眼冲</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="xhs-phone-cta-inline"
                        onClick={() => onEnterConsole("wiki")}
                      >
                        打开创作百科免费测一测你的文案 →
                      </button>
                    </div>
                  )}

                  {/* Tab 4: 自动发布 & CES 复盘 */}
                  {activeShowcaseTab === 4 && (
                    <div className="xhs-phone-review-view">
                      <div className="xhs-review-sync-pill">
                        <QrCode size={14} />
                        <span>已连接小红书创作者中心 · 自动同步</span>
                      </div>

                      <div className="xhs-review-kpi-grid">
                        <div className="xhs-review-kpi">
                          <span className="k-label">CES 综合权重</span>
                          <strong className="k-val red">428 分</strong>
                        </div>
                        <div className="xhs-review-kpi">
                          <span className="k-label">收藏转化率</span>
                          <strong className="k-val">14.2%</strong>
                        </div>
                        <div className="xhs-review-kpi">
                          <span className="k-label">评论加权 (×4)</span>
                          <strong className="k-val">682 条</strong>
                        </div>
                        <div className="xhs-review-kpi">
                          <span className="k-label">质量门禁</span>
                          <strong className="k-val green">已通过</strong>
                        </div>
                      </div>

                      <div className="xhs-review-advice">
                        <strong>复盘结论：</strong>
                        <span>首图 3:4 对比反差拉高点击率，建议下篇延续「早八人胶囊衣橱」系列标签继续放量。</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* 底部小红书真实互动栏 */}
                <div className="xhs-phone-footer-bar">
                  <div className="xhs-phone-input-fake">说点什么...</div>

                  <button
                    type="button"
                    className={`xhs-phone-action-btn ${isLiked ? "liked" : ""}`}
                    onClick={handleLikeClick}
                    title="点击点赞体验动效"
                  >
                    <Heart
                      size={17}
                      fill={isLiked ? "#ff2442" : "none"}
                      color={isLiked ? "#ff2442" : "#3f383b"}
                    />
                    <span>{phoneLikes.toLocaleString()}</span>
                    {showHeartBurst && <span className="xhs-heart-burst">+1 ❤️</span>}
                  </button>

                  <button
                    type="button"
                    className="xhs-phone-action-btn"
                    onClick={() => setIsBookmarked(!isBookmarked)}
                    title="点击收藏"
                  >
                    <Bookmark
                      size={17}
                      fill={isBookmarked ? "#f59e0b" : "none"}
                      color={isBookmarked ? "#f59e0b" : "#3f383b"}
                    />
                    <span>{isBookmarked ? "9,241" : "9,240"}</span>
                  </button>

                  <div className="xhs-phone-action-btn">
                    <MessageCircle size={17} color="#3f383b" />
                    <span>682</span>
                  </div>

                  <div className="xhs-phone-action-btn">
                    <Share2 size={16} color="#3f383b" />
                    <span>341</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 全链路功能全景矩阵（与控制台 4 大区域 1:1 对齐） */}
      <section className="bm-section bg-alt" id="matrix">
        <div className="bm-container">
          <div className="bm-section-head text-center">
            <h2 className="bm-section-title">覆盖小红书运营全链路的功能全景</h2>
            <p className="bm-section-sub">
              18 项真实可落地的模块化能力，按「工坊矩阵 · 爆款情报 · 资产分发 · 合规风控」四大模块清晰协同
            </p>

            {/* 分类筛选胶囊 */}
            <div className="xhs-pillar-tabs" role="tablist" aria-label="功能分类筛选">
              {[
                { id: "all" as const, label: "全部功能 (18)" },
                { id: "studio" as const, label: "AI 工坊矩阵 (9)" },
                { id: "intel" as const, label: "爆款情报站 (3)" },
                { id: "ops" as const, label: "内容库与发布复盘 (3)" },
                { id: "safety" as const, label: "创作百科与风控 (3)" },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={activePillar === p.id}
                  className={`xhs-pillar-tab ${activePillar === p.id ? "active" : ""}`}
                  onClick={() => setActivePillar(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bm-matrix-grid">
            {visibleFeatures.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={`${item.title}-${idx}`}
                  className="bm-matrix-card"
                  onClick={() => onEnterConsole(item.page)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onEnterConsole(item.page);
                    }
                  }}
                >
                  <div className="bm-matrix-top">
                    <span className="bm-matrix-phase-tag">{item.pillarLabel}</span>
                    <span className={`bm-matrix-credit ${item.isFree ? "free" : ""}`}>
                      {item.creditBadge}
                    </span>
                  </div>
                  <div className="bm-matrix-icon">
                    <Icon size={20} />
                  </div>
                  <h4 className="bm-matrix-title">{item.title}</h4>
                  <p className="bm-matrix-desc">{item.desc}</p>
                  <span className="bm-matrix-cta">立即打开 →</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 安全与合规专项展示条 */}
      <section className="xhs-safety-strip" id="safety-strip">
        <div className="bm-container">
          <div className="xhs-safety-card">
            <div className="xhs-safety-left">
              <div className="xhs-safety-pill">
                <ShieldCheck size={14} />
                <span>创作百科 · 免费开放</span>
              </div>
              <h3 className="xhs-safety-title">
                拒绝零播放与 AI 腔：发笔记前先过「合规 + 去 AI 味」双保险
              </h3>
              <p className="xhs-safety-desc">
                内建小红书敏感词雷达、AI 味指纹检测与一键真人口吻改写，并附带 CES 评分公式（点赞1 + 收藏1 + 评论4 + 转发4 + 关注8）与限流 5 步急救方案，帮助新号稳步度过审核测速池。
              </p>
              <div className="xhs-safety-actions">
                <button
                  type="button"
                  className="bm-btn-primary"
                  onClick={() => onEnterConsole("wiki")}
                >
                  免费使用创作百科
                </button>
                <button
                  type="button"
                  className="bm-btn-outline-red"
                  onClick={() => onEnterConsole("safety")}
                >
                  查看限流急救指南
                </button>
              </div>
            </div>

            <div className="xhs-safety-right">
              <div className="xhs-safety-stat-box">
                <div className="xhs-safety-stat-head">CES 权重公式参考</div>
                <div className="xhs-ces-bars">
                  <div className="xhs-ces-row">
                    <span>关注</span>
                    <div className="xhs-ces-bar-bg"><div className="xhs-ces-bar-fill" style={{ width: "100%" }} /></div>
                    <strong>8分</strong>
                  </div>
                  <div className="xhs-ces-row">
                    <span>评论 / 转发</span>
                    <div className="xhs-ces-bar-bg"><div className="xhs-ces-bar-fill" style={{ width: "55%" }} /></div>
                    <strong>4分</strong>
                  </div>
                  <div className="xhs-ces-row">
                    <span>点赞 / 收藏</span>
                    <div className="xhs-ces-bar-bg"><div className="xhs-ces-bar-fill" style={{ width: "22%" }} /></div>
                    <strong>1分</strong>
                  </div>
                </div>
                <div className="xhs-safety-mini-list">
                  <span>✓ 广告法极限词秒查</span>
                  <span>✓ 一键去 Markdown / 套话</span>
                  <span>✓ 零播放薯条探测自救</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 算力积分与商业定价区（与 billing.ts & credits.ts 100% 一致） */}
      <section className="bm-section" id="pricing">
        <div className="bm-container">
          <div className="bm-section-head text-center">
            <h2 className="bm-section-title">透明算力积分与订阅方案</h2>
            <p className="bm-section-sub">
              注册即送 100 积分；基础诊断、手动写作、3:4 高清导出与合规工具永久 0 积分免费
            </p>

            {/* Pro 订阅周期切换器：月付 / 季付 / 年付 */}
            <div className="xhs-period-switcher" role="group" aria-label="选择 Pro 订阅周期">
              {PRO_PERIODS.map((p) => {
                const active = billingPeriod === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`xhs-period-btn ${active ? "active" : ""}`}
                    onClick={() => setBillingPeriod(p.id)}
                  >
                    <span>{p.label}</span>
                    {p.badge && <span className="xhs-period-badge">{p.badge}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bm-pricing-grid two-col">
            {/* Community 免费版 */}
            <div className="bm-price-card">
              <div className="bm-price-tier">Community 免费体验版</div>
              <div className="bm-price-amount">
                <span className="curr">¥</span>
                <span className="num">0</span>
                <span className="per">/ 注册即送 100 积分</span>
              </div>
              <p className="bm-price-note">约可体验 6 篇 AI 成稿或 3 篇全链路精雕笔记</p>
              <ul className="bm-price-features">
                <li><Check size={15} /> 账号诊断、六维体检、笔记复盘永久 0 积分</li>
                <li><Check size={15} /> 3:4 封面与多页图文 PNG 渲染永久免费导出</li>
                <li><Check size={15} /> 创作百科（敏感词/AI 味检测/去 AI 改写）免费用</li>
                <li><Check size={15} /> 笔记灵感、热榜采集、手动写作与内容库全开放</li>
                <li><Check size={15} /> 支持敏感词合规雷达与一键去 AI 味改写</li>
              </ul>
              <button className="bm-btn-outline" onClick={() => onEnterConsole()}>
                免费开始使用
              </button>
            </div>

            {/* Pro 专业版（联动月/季/年周期） */}
            <div className="bm-price-card featured">
              <div className="bm-featured-ribbon">
                {activeSavings > 0
                  ? `${activePeriodMeta.label}省 ${activeSavings}% · 创作者主力`
                  : "按月灵活订阅 · 随时可用"}
              </div>
              <div className="bm-price-tier">Pro 专业创作者版（{activePeriodMeta.label}）</div>
              <div className="bm-price-amount">
                <span className="curr">¥</span>
                <span className="num">{formatYuan(activePeriodMeta.priceCents)}</span>
                <span className="per">
                  / {activePeriodMeta.months === 1 ? "月" : activePeriodMeta.months === 3 ? "季" : "年"}
                  {activePeriodMeta.months > 1 &&
                    `（折合 ¥${formatYuan(monthlyEquivalentCents(activePeriodMeta))} / 月）`}
                </span>
              </div>
              <p className="bm-price-note">
                每月赠送 1,000 算力积分 · 约 66 篇 AI 成稿或 35+ 篇全套创作
              </p>
              <ul className="bm-price-features">
                <li><Check size={15} /> 每月 1,000 积分（年付共 12,000 积分，按月重置）</li>
                <li><Check size={15} /> 解锁「一键批量生成一周 7 篇成稿」（90 积分/批）</li>
                <li><Check size={15} /> 专享官方大模型高并发高速创作通道</li>
                <li><Check size={15} /> 全部 11 个 AI 工具（标题/成文/埋词/封面/排版/配图）</li>
                <li><Check size={15} /> 自动发布排期与创作者中心扫码数据同步复盘</li>
              </ul>
              <button
                type="button"
                className="bm-btn-primary"
                disabled={upgrading}
                onClick={() => onUpgrade(billingPeriod)}
              >
                {upgrading ? (
                  <>
                    <RefreshCw className="spin" size={16} />
                    <span>正在前往安全收银台…</span>
                  </>
                ) : (
                  <span>
                    {userPlan === "pro" ? "立即续费 Pro" : "立即开通 Pro"} {activePeriodMeta.label}（Stripe 结算 ${(stripePriceCents(activePeriodMeta.id) / 100).toFixed(2)} USD）
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* 积分定额透明清单 */}
          <div className="xhs-credit-strip">
            <div className="xhs-credit-strip-title">
              <Zap size={15} color="#ff2442" />
              <span>算力积分消耗公开透明（按次定额扣点，执行前确认、失败不扣分）</span>
            </div>
            <div className="xhs-credit-pills">
              <span className="xhs-credit-pill free">0 积分：诊断 / 体检 / 复盘 / 手写 / 导出 PNG</span>
              <span className="xhs-credit-pill">5 积分：标题 / 热点 / 埋词 / 案例拆解 / 封面方案</span>
              <span className="xhs-credit-pill">10 积分：AI 账号定位 / 多页图文排版 / 配图方案</span>
              <span className="xhs-credit-pill">15 积分：单篇 AI 爆款成稿（7篇周更包 90 积分）</span>
            </div>
          </div>
        </div>
      </section>

      {/* 底部小红书红品牌号召横幅 */}
      <section className="xhs-cta-banner">
        <div className="bm-container">
          <div className="xhs-cta-box">
            <div>
              <h2 className="xhs-cta-title">把灵感变成持续增长的小红书作品库</h2>
              <p className="xhs-cta-sub">
                现在登录即可获赠 100 算力积分，直接体验热点挖掘、爆款成文、3:4 出图与合规排查。
              </p>
            </div>
            <div className="xhs-cta-btns">
              <button
                type="button"
                className="xhs-cta-btn-white"
                onClick={() => onEnterConsole("generate")}
              >
                进入工坊矩阵
                <ArrowRight size={16} />
              </button>
              {!isLoggedIn && (
                <button
                  type="button"
                  className="xhs-cta-btn-ghost"
                  onClick={onOpenLogin}
                >
                  免费注册领积分
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 页脚 - 暖黑配小红书红品牌质感 */}
      <footer className="bm-footer" id="footer">
        <div className="bm-container">
          <div className="bm-footer-top">
            <div className="bm-footer-brand">
              <div className="bm-footer-logo">
                <BrandLogo size={28} className="bm-logo-wrap-sm" />
                <span className="bm-footer-name">薯光 · 小红书 AI 运营台</span>
              </div>
              <p className="bm-footer-desc">
                面向小红书个人博主与内容团队的一站式 AI 创作、视觉排版、合规避坑与数据复盘工作台。
              </p>
              <div className="bm-footer-meta">
                <span>官方站点：sg.followaigc.com</span>
                <span>联系支持：support@followaigc.com</span>
              </div>
            </div>

            <div className="bm-footer-links-grid">
              <div className="bm-footer-col">
                <h5>创作与情报</h5>
                <a onClick={() => onEnterConsole("generate")}>工坊矩阵</a>
                <a onClick={() => onEnterConsole("inspiration")}>笔记灵感</a>
                <a onClick={() => onEnterConsole("ranking")}>全网热榜监控</a>
                <a onClick={() => onEnterConsole("cases")}>对标案例库</a>
              </div>
              <div className="bm-footer-col">
                <h5>运营与安全</h5>
                <a onClick={() => onEnterConsole("library")}>内容库</a>
                <a onClick={() => onEnterConsole("publish")}>发布排期中心</a>
                <a onClick={() => onEnterConsole("review")}>数据看板与复盘</a>
                <a onClick={() => onEnterConsole("wiki")}>创作百科与风控</a>
              </div>
              <div className="bm-footer-col">
                <h5>账户与生态</h5>
                <a onClick={() => onEnterConsole("dashboard")}>工作台首页</a>
                <a onClick={() => onEnterConsole("settings")}>账号与同步设置</a>
                <a onClick={() => onEnterConsole("safety")}>限流急救指南</a>
                <a onClick={onOpenLogin}>登录 / 注册</a>
              </div>
            </div>
          </div>

          <div className="bm-footer-bottom">
            <span>© 2026 薯光 (sg.followaigc.com). All rights reserved.</span>
            <span>小红书全链路 AI 创作 · 视觉出图 · 合规增长</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
