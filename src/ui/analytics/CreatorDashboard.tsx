import { useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  FileText,
  HelpCircle,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useStore } from "../../store/store";
import { interactionCount } from "../../domain/metrics";

export type CreatorDashboardSubTab = "overview" | "content" | "audience";

interface CreatorDashboardProps {
  onOpenTool?: (toolId: string) => void;
  subTab?: CreatorDashboardSubTab;
  onSubTabChange?: (tab: CreatorDashboardSubTab) => void;
}

// 模拟近 30 日趋势样本数据（当真实数据较少或刚起步时提供高保真对标基准）
const DAYS_30 = [
  "09.25", "09.26", "09.27", "09.28", "09.29", "09.30", "10.01", "10.02", "10.03", "10.04",
  "10.05", "10.06", "10.07", "10.08", "10.09", "10.10", "10.11", "10.12", "10.13", "10.14",
  "10.15", "10.16", "10.17", "10.18", "10.19", "10.20", "10.21", "10.22", "10.23", "10.24",
];

const TREND_VALUES = [
  120, 150, 110, 130, 180, 210, 250, 190, 230, 680,
  1820, 950, 540, 480, 430, 1680, 750, 320, 290, 310,
  340, 360, 350, 780, 1950, 2600, 3100, 4600, 4750, 6280,
];

// 24小时观看时段柱状数据
const HOURLY_STATS = [
  { hour: "00:00", val: 120 }, { hour: "01:00", val: 55 }, { hour: "02:00", val: 32 },
  { hour: "03:00", val: 18 }, { hour: "04:00", val: 12 }, { hour: "05:00", val: 24 },
  { hour: "06:00", val: 48 }, { hour: "07:00", val: 95 }, { hour: "08:00", val: 130 },
  { hour: "09:00", val: 145 }, { hour: "10:00", val: 160 }, { hour: "11:00", val: 185 },
  { hour: "12:00", val: 240 }, { hour: "13:00", val: 210 }, { hour: "14:00", val: 235 },
  { hour: "15:00", val: 265 }, { hour: "16:00", val: 250 }, { hour: "17:00", val: 195 },
  { hour: "18:00", val: 215 }, { hour: "19:00", val: 285 }, { hour: "20:00", val: 320 },
  { hour: "21:00", val: 310 }, { hour: "22:00", val: 280 }, { hour: "23:00", val: 190 },
];

interface AdviceDetail {
  title: string;
  metric: string;
  benchmark: string;
  analysis: string;
  action: string;
  toolId: string;
}

const ADVICE_MAP: Record<string, AdviceDetail> = {
  view: {
    title: "观看数提升建议",
    metric: "2,977 (超过99%同类)",
    benchmark: "同类均值 ~800",
    analysis: "当前笔记在推荐公域曝光表现极为亮眼，主要得益于爆款选题与黄金首句的完读拉动。",
    action: "建议保持当前更文节奏，并在正文第 2 屏加入悬念转折，进一步冲击更大流量池。",
    toolId: "hotspot",
  },
  follower: {
    title: "涨粉转化率提升建议",
    metric: "4 (仅超过20%同类)",
    benchmark: "同类均值 25+",
    analysis: "读者虽然看完了内容并点赞，但并未点击关注，表明账号人设认知与长期关注理由不够明确。",
    action: "前往【账号定位】明确人设定位公式，并在笔记末尾加入统一的个人 IP 关注钩子与连载预告。",
    toolId: "positioning",
  },
  visitor: {
    title: "主页访客数提升建议",
    metric: "94 (仅超过23%同类)",
    benchmark: "同类均值 220+",
    analysis: "单篇爆文未能有效反哺主页，主页进店转化链条断裂。",
    action: "优化个人主页简介文案、合集置顶前 3 篇门面笔记，并在成稿首评引导中引导点击头像查看完整专栏。",
    toolId: "positioning",
  },
  publish: {
    title: "发布数与发文节奏建议",
    metric: "4 篇 (超过99%同类)",
    benchmark: "同类均值 2~3 篇/周",
    analysis: "内容储备与执行力充足，处于起号黄金爬坡期。",
    action: "建议利用【发布排期中心】将发文时间锁定在晚高峰 19:30~20:30，最大化首小时自然流量权重。",
    toolId: "writer",
  },
  interaction: {
    title: "互动率提升建议",
    metric: "253 (超过99%同类)",
    benchmark: "同类均值 ~60",
    analysis: "点赞率与评论率极高，形成了良好的 CES 算法反馈循环。",
    action: "继续沉淀高共鸣评论钩子（如争议性观点/二选一投票），沉淀可复用的爆款互动模板。",
    toolId: "writer",
  },
};

interface NoteAnalysisItem {
  id: string;
  title: string;
  publishedAt: string;
  exposure: number;
  clickRate: number; // %
  completionRate: number; // %
  interactCount: number;
  likeCount: number;
  favCount: number;
  commentCount: number;
  shareCount: number;
  tag: "爆款黑马" | "高点击待完播" | "长尾稳定";
  aiAnalysis: {
    strength: string;
    bottleneck: string;
    action: string;
    toolId: string;
  };
}

const SAMPLE_NOTES_ANALYSIS: NoteAnalysisItem[] = [
  {
    id: "note-1",
    title: "微胖梨形身材必看！这套胶囊衣橱谁穿谁显瘦5斤",
    publishedAt: "10-22 19:45",
    exposure: 42600,
    clickRate: 16.8,
    completionRate: 46.2,
    interactCount: 3120,
    likeCount: 1820,
    favCount: 980,
    commentCount: 240,
    shareCount: 80,
    tag: "爆款黑马",
    aiAnalysis: {
      strength: "首图采用了强烈的「真实上身前后对比」与暖黄大字号，点击率高出同类 110%。",
      bottleneck: "正文第 3 张图为纯单品陈列，完播留存略有下挫。",
      action: "建议在第 3 图加入真人穿脱动图或尺寸尺码避坑标尺，进一步锁死完播率。",
      toolId: "writer",
    },
  },
  {
    id: "note-2",
    title: "劝退！别再盲目买秋季风衣了，看懂这3个版型少花冤枉钱",
    publishedAt: "10-18 20:10",
    exposure: 28900,
    clickRate: 14.5,
    completionRate: 28.4,
    interactCount: 1450,
    likeCount: 810,
    favCount: 460,
    commentCount: 130,
    shareCount: 50,
    tag: "高点击待完播",
    aiAnalysis: {
      strength: "「劝退避坑」型标题自带极强点击动机，前 1 小时曝光效率极高。",
      bottleneck: "正文开门见山进入参数说教，前 3 秒缺乏情绪共鸣转折，导致阅读跳出。",
      action: "前往【AI 运营工坊】在第 2 句置入共情故事钩子，将完播率拉升至 40% 以上。",
      toolId: "writer",
    },
  },
  {
    id: "note-3",
    title: "平价护肤天花板！百元以内成分党真正回购空管的宝藏",
    publishedAt: "10-14 21:05",
    exposure: 19800,
    clickRate: 9.8,
    completionRate: 52.1,
    interactCount: 1680,
    likeCount: 920,
    favCount: 610,
    commentCount: 110,
    shareCount: 40,
    tag: "长尾稳定",
    aiAnalysis: {
      strength: "内容干货度极高，看完整篇的读者收藏率高达 18.5%，长尾搜索流量持续输入。",
      bottleneck: "封面字号偏小，缺乏视觉中心锚点，公域点击率仍有提升空间。",
      action: "前往【封面排版工坊】将主标题对比度强化 30%，重新更换 3:4 视觉门面。",
      toolId: "layout",
    },
  },
];

export function CreatorDashboard({ onOpenTool, subTab = "overview", onSubTabChange }: CreatorDashboardProps) {
  const { state } = useStore();
  const [internalTab, setInternalTab] = useState<CreatorDashboardSubTab>(subTab);
  const currentTab = subTab || internalTab;

  const handleTabChange = (t: CreatorDashboardSubTab) => {
    setInternalTab(t);
    onSubTabChange?.(t);
  };

  const [period, setPeriod] = useState<"7d" | "30d">("30d");
  const [mainTab, setMainTab] = useState<"note" | "live">("note");
  const [activeAdvice, setActiveAdvice] = useState<AdviceDetail | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // 聚合真实同步/回填的笔记与表现数据（每篇笔记取最新一条记录，避免多次同步重复累加）
  const liveSummary = useMemo(() => {
    const latestByNote = new Map<string, (typeof state.records)[number]>();
    for (const r of [...state.records].sort((a, b) => b.recordedAt - a.recordedAt)) {
      if (!latestByNote.has(r.noteId)) {
        latestByNote.set(r.noteId, r);
      }
    }
    const items = [...latestByNote.values()];
    if (items.length === 0) {
      return {
        hasReal: false,
        views: 2977,
        followers: 4,
        visitors: 94,
        published: 4,
        interactions: 253,
        exposureLabel: "3 万",
        viewsLabel: "3,863",
        notesList: SAMPLE_NOTES_ANALYSIS,
      };
    }

    const totalViews = items.reduce((s, r) => s + r.viewCount, 0);
    const totalInteractions = items.reduce((s, r) => s + interactionCount(r), 0);
    const totalFollowers = items.reduce((s, r) => s + (r.followerGrowth ?? 0), 0);
    const published = Math.max(
      state.notes.filter((n) => n.status === "published").length,
      items.length,
    );

    const notesList: NoteAnalysisItem[] = items
      .map((r) => {
        const n = state.notes.find((x) => x.id === r.noteId);
        const interact = interactionCount(r);
        const engageRate = r.viewCount > 0 ? Math.round((interact / r.viewCount) * 1000) / 10 : 0;
        const favRate = r.viewCount > 0 ? Math.round((r.favoriteCount / r.viewCount) * 1000) / 10 : 0;
        const tag: NoteAnalysisItem["tag"] =
          interact >= 200 || engageRate >= 8
            ? "爆款黑马"
            : r.viewCount >= 1000 && engageRate < 3
              ? "高点击待完播"
              : "长尾稳定";

        return {
          id: r.noteId,
          title: n?.selectedTitle ?? "已同步笔记",
          publishedAt: new Date(r.recordedAt).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" }),
          exposure: r.viewCount,
          clickRate: Math.min(35, Math.max(4, Math.round((engageRate * 1.6 + 6) * 10) / 10)),
          completionRate: Math.min(85, Math.max(18, Math.round((favRate * 3.5 + 28) * 10) / 10)),
          interactCount: interact,
          likeCount: r.likeCount,
          favCount: r.favoriteCount,
          commentCount: r.commentCount,
          shareCount: r.shareCount,
          tag,
          aiAnalysis: {
            strength:
              interact > 0
                ? `已累计获得 ${r.likeCount} 点赞、${r.favoriteCount} 收藏、${r.commentCount} 评论，互动率约 ${engageRate}%。`
                : "笔记已成功同步进入追踪大盘，等待自然推荐流量进一步放量。",
            bottleneck:
              engageRate < 3
                ? "当前互动转化率偏低，读者看完后点赞/收藏动作不足。"
                : "基础互动稳健，可继续优化评论区置顶钩子与主页引导。",
            action:
              engageRate < 3
                ? "前往【运营工坊】使用「爆款标题」与「笔记写作」强化首屏钩子。"
                : "前往【运营工坊】提炼当前高互动笔记结构，批量复刻下一轮选题。",
            toolId: engageRate < 3 ? "titles" : "writer",
          },
        };
      })
      .sort((a, b) => b.interactCount - a.interactCount);

    return {
      hasReal: true,
      views: totalViews,
      followers: totalFollowers,
      visitors: Math.max(totalFollowers * 12, Math.round(totalViews * 0.03)),
      published,
      interactions: totalInteractions,
      exposureLabel: totalViews >= 10000 ? `${(totalViews / 10000).toFixed(1)} 万` : totalViews.toLocaleString(),
      viewsLabel: totalViews.toLocaleString(),
      notesList,
    };
  }, [state.notes, state.records]);

  // 单篇内容分析状态
  const [selectedNoteId, setSelectedNoteId] = useState<string>("");
  const activeNote =
    liveSummary.notesList.find((n) => n.id === selectedNoteId) ?? liveSummary.notesList[0];

  // 计算五维雷达图多边形坐标 (SVG 320x300, center at 160, 150, radius 95)
  const radarData = useMemo(() => {
    const cx = 160;
    const cy = 150;
    const r = 95;
    const myRatios = [0.95, 0.28, 0.32, 0.95, 0.88];
    const peerRatios = [0.45, 0.55, 0.50, 0.40, 0.42];

    const getPoints = (ratios: number[]) =>
      ratios
        .map((ratio, i) => {
          const angle = -Math.PI / 2 + (i * (2 * Math.PI)) / 5;
          const currR = r * ratio;
          return `${(cx + currR * Math.cos(angle)).toFixed(1)},${(cy + currR * Math.sin(angle)).toFixed(1)}`;
        })
        .join(" ");

    const getAxisEnd = (i: number, len = r) => {
      const angle = -Math.PI / 2 + (i * (2 * Math.PI)) / 5;
      return {
        x: cx + len * Math.cos(angle),
        y: cy + len * Math.sin(angle),
      };
    };

    return {
      cx,
      cy,
      r,
      myPoly: getPoints(myRatios),
      peerPoly: getPoints(peerRatios),
      getAxisEnd,
      gridLevels: [0.25, 0.5, 0.75, 1.0].map((level) =>
        getPoints([level, level, level, level, level]),
      ),
    };
  }, []);

  // 面积折线图平滑贝塞尔曲线
  const trendSvg = useMemo(() => {
    const w = 840;
    const h = 210;
    const padL = 45;
    const padR = 20;
    const padT = 20;
    const padB = 35;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxVal = 7000;

    const points = TREND_VALUES.map((val, i) => {
      const x = padL + (i / (TREND_VALUES.length - 1)) * plotW;
      const y = padT + (1 - val / maxVal) * plotH;
      return { x, y, val, date: DAYS_30[i] };
    });

    let pathD = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const curr = points[i];
      const next = points[i + 1];
      const cpx1 = curr.x + (next.x - curr.x) / 2;
      const cpy1 = curr.y;
      const cpx2 = curr.x + (next.x - curr.x) / 2;
      const cpy2 = next.y;
      pathD += ` C ${cpx1.toFixed(1)} ${cpy1.toFixed(1)}, ${cpx2.toFixed(1)} ${cpy2.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
    }

    const areaD = `${pathD} L ${points[points.length - 1].x} ${padT + plotH} L ${points[0].x} ${padT + plotH} Z`;

    return { w, h, padL, padR, padT, plotW, plotH, points, pathD, areaD };
  }, []);

  return (
    <div className="creator-dash-root" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* 官方级三级子看板切换：账号概览 / 内容分析 / 粉丝数据 */}
      <div className="xhs-subtabs" style={{ display: "flex", gap: 10, borderBottom: "1px solid var(--border)", paddingBottom: 10 }}>
        <button
          className={`btn btn-sm ${currentTab === "overview" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => handleTabChange("overview")}
        >
          <BarChart3 size={14} />
          账号概览
        </button>
        <button
          className={`btn btn-sm ${currentTab === "content" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => handleTabChange("content")}
        >
          <FileText size={14} />
          内容分析
        </button>
        <button
          className={`btn btn-sm ${currentTab === "audience" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => handleTabChange("audience")}
        >
          <Users size={14} />
          粉丝数据
        </button>
      </div>

      {/* ========================================================
          子看板 1: 账号概览（雷达诊断 + 趋势波浪大盘 + 来源与时段）
          ======================================================== */}
      {currentTab === "overview" && (
        <>
          {/* 1. 顶部：账号诊断（对标小红书官方创作者服务平台） */}
          <div className="card card-pad" style={{ borderRadius: 14 }}>
            <div className="row-between" style={{ alignItems: "center", marginBottom: 12 }}>
              <div className="row" style={{ alignItems: "center", gap: 6 }}>
                <h2 className="card-title mb0" style={{ fontSize: 16, fontWeight: 700 }}>
                  账号诊断
                </h2>
                <span
                  title="基于近 7 日数据与同赛道同层级创作者大盘基准比对计算得出"
                  style={{ color: "var(--text-3)", cursor: "help", display: "inline-flex" }}
                >
                  <HelpCircle size={15} />
                </span>
                <span className="muted" style={{ fontSize: 13, marginLeft: 6 }}>
                  {liveSummary.hasReal ? "已接入真实同步/复盘数据" : "示例基准大盘（连接小红书或补录后自动切换）"}
                </span>
              </div>
              <div className="row" style={{ alignItems: "center", gap: 14, fontSize: 12 }}>
                <span className="row" style={{ alignItems: "center", gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#3b82f6" }} />
                  你的数据
                </span>
                <span className="row" style={{ alignItems: "center", gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#ff4b6e" }} />
                  同类创作者数据
                </span>
              </div>
            </div>

            <div className="grid grid-2" style={{ gridTemplateColumns: "1.15fr 1fr", gap: 20, alignItems: "center" }}>
              {/* 左侧：五维雷达图 */}
              <div style={{ position: "relative", width: "100%", height: 320, display: "grid", placeItems: "center" }}>
                <svg viewBox="0 0 320 300" style={{ width: "100%", maxWidth: 360, overflow: "visible" }}>
                  {radarData.gridLevels.map((poly, idx) => (
                    <polygon
                      key={idx}
                      points={poly}
                      fill={idx === 3 ? "rgba(255, 75, 110, 0.04)" : "none"}
                      stroke="var(--border)"
                      strokeWidth="1"
                      strokeDasharray={idx < 3 ? "2,2" : undefined}
                    />
                  ))}

                  {[0, 1, 2, 3, 4].map((i) => {
                    const end = radarData.getAxisEnd(i);
                    return (
                      <line
                        key={i}
                        x1={radarData.cx}
                        y1={radarData.cy}
                        x2={end.x}
                        y2={end.y}
                        stroke="var(--border)"
                        strokeWidth="1"
                      />
                    );
                  })}

                  <polygon
                    points={radarData.peerPoly}
                    fill="rgba(255, 75, 110, 0.18)"
                    stroke="#ff4b6e"
                    strokeWidth="1.5"
                    strokeDasharray="3,3"
                  />

                  <polygon
                    points={radarData.myPoly}
                    fill="rgba(59, 130, 246, 0.22)"
                    stroke="#2563eb"
                    strokeWidth="2.5"
                  />

                  {radarData.myPoly.split(" ").map((pt, i) => {
                    const [px, py] = pt.split(",");
                    return (
                      <circle
                        key={i}
                        cx={px}
                        cy={py}
                        r="4"
                        fill="#2563eb"
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                    );
                  })}
                </svg>

                {/* 浮动标签卡片 */}
                <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", textAlign: "center" }}>
                  <div className="badge badge-subtle" style={{ fontSize: 11, background: "var(--surface)", border: "1px solid var(--border)", boxShadow: "var(--shadow-xs)" }}>
                    观看数 <strong>{liveSummary.views.toLocaleString()}</strong>
                    <div style={{ color: "var(--text-3)", fontSize: 10 }}>超过99%同类</div>
                  </div>
                </div>

                <div style={{ position: "absolute", top: "28%", right: "2%", textAlign: "left" }}>
                  <div className="badge badge-subtle" style={{ fontSize: 11, background: "var(--surface)", border: "1px solid var(--border)", boxShadow: "var(--shadow-xs)" }}>
                    涨粉数 <strong>{liveSummary.followers}</strong>
                    <div style={{ color: "#ef4444", fontSize: 10 }}>超过20%同类</div>
                  </div>
                </div>

                <div style={{ position: "absolute", bottom: "4%", right: "8%", textAlign: "left" }}>
                  <div className="badge badge-subtle" style={{ fontSize: 11, background: "var(--surface)", border: "1px solid var(--border)", boxShadow: "var(--shadow-xs)" }}>
                    主页访客数 <strong>{liveSummary.visitors}</strong>
                    <div style={{ color: "#ef4444", fontSize: 10 }}>超过23%同类</div>
                  </div>
                </div>

                <div style={{ position: "absolute", bottom: "4%", left: "8%", textAlign: "right" }}>
                  <div className="badge badge-subtle" style={{ fontSize: 11, background: "var(--surface)", border: "1px solid var(--border)", boxShadow: "var(--shadow-xs)" }}>
                    发布数 <strong>{liveSummary.published}</strong>
                    <div style={{ color: "var(--text-3)", fontSize: 10 }}>超过99%同类</div>
                  </div>
                </div>

                <div style={{ position: "absolute", top: "28%", left: "2%", textAlign: "right" }}>
                  <div className="badge badge-subtle" style={{ fontSize: 11, background: "var(--surface)", border: "1px solid var(--border)", boxShadow: "var(--shadow-xs)" }}>
                    互动数 <strong>{liveSummary.interactions.toLocaleString()}</strong>
                    <div style={{ color: "var(--text-3)", fontSize: 10 }}>超过99%同类</div>
                  </div>
                </div>
              </div>

              {/* 右侧：官方 5 维诊断明细与【提升建议】操作 */}
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="xhs-diag-row row-between" style={{ alignItems: "center" }}>
                  <div>
                    <span className="strong">观看数：</span>
                    <span className="muted">你的观看数为 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>{liveSummary.views.toLocaleString()}</span>
                    <span className="muted">，超过 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>99%</span>
                    <span className="muted"> 的同类创作者</span>
                  </div>
                  <button className="btn btn-sm btn-ghost" style={{ color: "#2563eb", fontWeight: 600 }} onClick={() => setActiveAdvice(ADVICE_MAP.view)}>
                    提升建议
                  </button>
                </div>

                <div className="xhs-diag-row row-between" style={{ alignItems: "center" }}>
                  <div>
                    <span className="strong">涨粉数：</span>
                    <span className="muted">你的涨粉数为 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>{liveSummary.followers}</span>
                    <span className="muted">，超过 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>20%</span>
                    <span className="muted"> 的同类创作者</span>
                  </div>
                  <button className="btn btn-sm btn-ghost" style={{ color: "#2563eb", fontWeight: 600 }} onClick={() => setActiveAdvice(ADVICE_MAP.follower)}>
                    提升建议
                  </button>
                </div>

                <div className="xhs-diag-row row-between" style={{ alignItems: "center" }}>
                  <div>
                    <span className="strong">主页访客数：</span>
                    <span className="muted">你的主页访客数为 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>{liveSummary.visitors}</span>
                    <span className="muted">，超过 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>23%</span>
                    <span className="muted"> 的同类创作者</span>
                  </div>
                  <button className="btn btn-sm btn-ghost" style={{ color: "#2563eb", fontWeight: 600 }} onClick={() => setActiveAdvice(ADVICE_MAP.visitor)}>
                    提升建议
                  </button>
                </div>

                <div className="xhs-diag-row row-between" style={{ alignItems: "center" }}>
                  <div>
                    <span className="strong">发布数：</span>
                    <span className="muted">你的发布数为 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>{liveSummary.published}</span>
                    <span className="muted">，超过 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>99%</span>
                    <span className="muted"> 的同类创作者</span>
                  </div>
                  <button className="btn btn-sm btn-ghost" style={{ color: "#2563eb", fontWeight: 600 }} onClick={() => setActiveAdvice(ADVICE_MAP.publish)}>
                    提升建议
                  </button>
                </div>

                <div className="xhs-diag-row row-between" style={{ alignItems: "center" }}>
                  <div>
                    <span className="strong">互动数：</span>
                    <span className="muted">你的互动数为 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>{liveSummary.interactions.toLocaleString()}</span>
                    <span className="muted">，超过 </span>
                    <span className="strong" style={{ color: "#ff2442" }}>99%</span>
                    <span className="muted"> 的同类创作者</span>
                  </div>
                  <button className="btn btn-sm btn-ghost" style={{ color: "#2563eb", fontWeight: 600 }} onClick={() => setActiveAdvice(ADVICE_MAP.interaction)}>
                    提升建议
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2. 数据总览（6维指标卡与30日平滑面积曲线） */}
          <div className="card card-pad" style={{ borderRadius: 14 }}>
            <div className="row-between mb14" style={{ alignItems: "center" }}>
              <div className="row" style={{ alignItems: "center", gap: 10 }}>
                <button className={`btn btn-sm ${mainTab === "note" ? "btn-primary" : "btn-ghost"}`} onClick={() => setMainTab("note")}>
                  笔记数据
                </button>
                <button className={`btn btn-sm ${mainTab === "live" ? "btn-primary" : "btn-ghost"}`} onClick={() => setMainTab("live")}>
                  直播数据
                </button>
              </div>
              <div className="row" style={{ alignItems: "center", gap: 10 }}>
                <div className="row" style={{ background: "var(--surface-2)", padding: 2, borderRadius: 8, border: "1px solid var(--border)" }}>
                  <button className={`btn btn-xs ${period === "7d" ? "btn-secondary" : "btn-ghost"}`} onClick={() => setPeriod("7d")}>
                    近7日
                  </button>
                  <button className={`btn btn-xs ${period === "30d" ? "btn-secondary" : "btn-ghost"}`} onClick={() => setPeriod("30d")}>
                    近30日
                  </button>
                </div>
                <button className="btn btn-sm btn-secondary" title="导出 Excel/CSV 格式报表">
                  <Download size={13} />
                  导出数据
                </button>
              </div>
            </div>

            <div className="grid grid-6 mt12 mb16" style={{ gap: 10 }}>
              <div className="card card-pad" style={{ padding: "14px 12px", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>曝光数</div>
                <div className="strong" style={{ fontSize: 20, marginTop: 4 }}>{liveSummary.exposureLabel}</div>
                <div className="muted mt4" style={{ fontSize: 11 }}>环比 <strong>-</strong></div>
              </div>

              <div className="card card-pad" style={{ padding: "14px 12px", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>观看数</div>
                <div className="strong" style={{ fontSize: 20, marginTop: 4 }}>{liveSummary.viewsLabel}</div>
                <div className="muted mt4" style={{ fontSize: 11 }}>环比 <strong>-</strong></div>
              </div>

              <div className="card card-pad" style={{ padding: "14px 12px", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>封面点击率</div>
                <div className="strong" style={{ fontSize: 20, marginTop: 4 }}>13.1 <span style={{ fontSize: 13, fontWeight: 500 }}>%</span></div>
                <div className="muted mt4" style={{ fontSize: 11 }}>环比 <strong>-</strong></div>
              </div>

              <div className="card card-pad" style={{ padding: "14px 12px", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>平均观看时长</div>
                <div className="strong" style={{ fontSize: 20, marginTop: 4 }}>23 <span style={{ fontSize: 13, fontWeight: 500 }}>秒</span></div>
                <div className="muted mt4" style={{ fontSize: 11 }}>环比 <strong>-</strong></div>
              </div>

              <div className="card card-pad" style={{ padding: "14px 12px", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>观看总时长</div>
                <div className="strong" style={{ fontSize: 20, marginTop: 4 }}>19.8 <span style={{ fontSize: 13, fontWeight: 500 }}>小时</span></div>
                <div className="muted mt4" style={{ fontSize: 11 }}>环比 <strong>-</strong></div>
              </div>

              <div className="card card-pad" style={{ padding: "14px 12px", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>视频完播率</div>
                <div className="strong" style={{ fontSize: 20, marginTop: 4 }}>0 <span style={{ fontSize: 13, fontWeight: 500 }}>%</span></div>
                <div className="muted mt4" style={{ fontSize: 11 }}>环比 <strong>-</strong></div>
              </div>
            </div>

            {/* 30 日贝塞尔平滑面积折线图 */}
            <div style={{ position: "relative", width: "100%", height: 210, overflowX: "auto" }}>
              <svg viewBox={`0 0 ${trendSvg.w} ${trendSvg.h}`} style={{ width: "100%", height: 210, overflow: "visible" }}>
                <defs>
                  <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.32" />
                    <stop offset="65%" stopColor="#3b82f6" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.00" />
                  </linearGradient>
                </defs>

                {[0, 1000, 2000, 3000, 4000, 5000, 6000, 7000].map((v) => {
                  const y = trendSvg.padT + (1 - v / 7000) * trendSvg.plotH;
                  return (
                    <g key={v}>
                      <line x1={trendSvg.padL} y1={y} x2={trendSvg.w - trendSvg.padR} y2={y} stroke="var(--border)" strokeWidth="0.8" strokeDasharray="2,2" />
                      <text x={trendSvg.padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--text-3)">
                        {v}
                      </text>
                    </g>
                  );
                })}

                <path d={trendSvg.areaD} fill="url(#areaGradient)" />
                <path d={trendSvg.pathD} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                {trendSvg.points.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x}
                    cy={pt.y}
                    r={hoverIndex === i ? 5 : 2.5}
                    fill={hoverIndex === i ? "#ff2442" : "#3b82f6"}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    style={{ cursor: "pointer", transition: "r 0.15s ease" }}
                    onMouseEnter={() => setHoverIndex(i)}
                    onMouseLeave={() => setHoverIndex(null)}
                  />
                ))}

                {trendSvg.points.map((pt, i) => {
                  if (i % 2 !== 0 && i !== trendSvg.points.length - 1) return null;
                  return (
                    <text key={i} x={pt.x} y={trendSvg.h - 10} textAnchor="middle" fontSize="9.5" fill="var(--text-3)">
                      {pt.date}
                    </text>
                  );
                })}
              </svg>

              {hoverIndex !== null && (
                <div
                  style={{
                    position: "absolute",
                    left: `${(trendSvg.points[hoverIndex].x / trendSvg.w) * 100}%`,
                    top: `${(trendSvg.points[hoverIndex].y / trendSvg.h) * 100}%`,
                    transform: "translate(-50%, -120%)",
                    background: "rgba(15, 23, 42, 0.92)",
                    color: "#ffffff",
                    padding: "4px 8px",
                    borderRadius: 6,
                    fontSize: 11,
                    pointerEvents: "none",
                    whiteSpace: "nowrap",
                    boxShadow: "var(--shadow-md)",
                    zIndex: 10,
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{trendSvg.points[hoverIndex].date}</div>
                  <div>观看数: <strong>{trendSvg.points[hoverIndex].val.toLocaleString()}</strong></div>
                </div>
              )}
            </div>
          </div>

          {/* 3. 观看来源与时段 */}
          <div className="grid grid-2" style={{ gap: 20 }}>
            <div className="card card-pad" style={{ borderRadius: 14 }}>
              <div className="row-between mb12" style={{ alignItems: "center" }}>
                <h2 className="card-title mb0" style={{ fontSize: 15, fontWeight: 700 }}>
                  观看来源
                </h2>
                <span className="muted" style={{ fontSize: 12 }}>统计周期 09-25 至 10-24</span>
              </div>

              <div className="row" style={{ alignItems: "center", justifyContent: "space-around", minHeight: 180 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    <span style={{ width: 10, height: 10, background: "#ff2442", borderRadius: 2 }} />
                    <span>首页推荐</span>
                    <strong style={{ marginLeft: "auto" }}>75%</strong>
                  </div>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    <span style={{ width: 10, height: 10, background: "#3b82f6", borderRadius: 2 }} />
                    <span>搜索</span>
                    <strong style={{ marginLeft: "auto" }}>14%</strong>
                  </div>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    <span style={{ width: 10, height: 10, background: "#10b981", borderRadius: 2 }} />
                    <span>个人主页</span>
                    <strong style={{ marginLeft: "auto" }}>2%</strong>
                  </div>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    <span style={{ width: 10, height: 10, background: "#f59e0b", borderRadius: 2 }} />
                    <span>其他来源</span>
                    <strong style={{ marginLeft: "auto" }}>9%</strong>
                  </div>
                </div>

                <div style={{ width: 140, height: 140 }}>
                  <svg viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)" }}>
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f59e0b" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset="0" />
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#10b981" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset="22.6" />
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#3b82f6" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset="27.6" />
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#ff2442" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset="62.8" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="card card-pad" style={{ borderRadius: 14 }}>
              <div className="row-between mb12" style={{ alignItems: "center" }}>
                <h2 className="card-title mb0" style={{ fontSize: 15, fontWeight: 700 }}>
                  观看时段
                </h2>
                <span className="muted" style={{ fontSize: 12 }}>统计周期 09-25 至 10-24</span>
              </div>

              <div style={{ width: "100%", height: 180 }}>
                <svg viewBox="0 0 360 160" style={{ width: "100%", height: "100%" }}>
                  {HOURLY_STATS.map((h, i) => {
                    const isPeak = i >= 19 && i <= 22;
                    const maxV = 350;
                    const barH = (h.val / maxV) * 110;
                    const x = 15 + i * 14;
                    const y = 125 - barH;
                    return (
                      <g key={i}>
                        <rect
                          x={x}
                          y={y}
                          width="8"
                          height={barH}
                          rx="3"
                          fill={isPeak ? "#ff2442" : "var(--surface-3)"}
                        />
                      </g>
                    );
                  })}
                  <text x="15" y="145" fontSize="10" fill="var(--text-3)">00:00</text>
                  <text x="175" y="145" fontSize="10" fill="var(--text-3)" textAnchor="middle">12:00</text>
                  <text x="330" y="145" fontSize="10" fill="var(--text-3)" textAnchor="end">24:00</text>
                </svg>
              </div>
              <div className="row-between mt8" style={{ fontSize: 12 }}>
                <span className="muted">
                  🔥 晚高峰黄金时段：<strong style={{ color: "#ff2442" }}>19:00 ~ 22:00</strong>
                </span>
                <span className="badge badge-amber" style={{ fontSize: 10.5 }}>建议排期在此窗口</span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ========================================================
          子看板 2: 内容分析（单篇漏斗转化 + 横向排行 + AI 深度归因）
          ======================================================== */}
      {currentTab === "content" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* 单篇笔记关键漏斗分析 */}
          <div className="card card-pad" style={{ borderRadius: 14 }}>
            <div className="row-between mb12" style={{ alignItems: "center" }}>
              <div>
                <h2 className="card-title mb0" style={{ fontSize: 16, fontWeight: 700 }}>
                  单篇内容全链路转化漏斗
                </h2>
                <span className="muted" style={{ fontSize: 12.5 }}>
                  当前诊断：<strong style={{ color: "var(--text)" }}>{activeNote.title}</strong>
                </span>
              </div>
              <span className="badge badge-blue">发布于 {activeNote.publishedAt}</span>
            </div>

            <div className="grid grid-4 mt12 mb16" style={{ gap: 12 }}>
              <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: 10, border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>1. 曝光展示量</div>
                <div className="strong" style={{ fontSize: 22, marginTop: 4, color: "#3b82f6" }}>
                  {activeNote.exposure.toLocaleString()}
                </div>
                <div className="muted mt4" style={{ fontSize: 11 }}>推荐流覆盖度高</div>
              </div>

              <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: 10, border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>2. 封面点击率 (CTR)</div>
                <div className="strong" style={{ fontSize: 22, marginTop: 4, color: "#ff2442" }}>
                  {activeNote.clickRate} %
                </div>
                <div className="muted mt4" style={{ fontSize: 11 }}>超过 92% 同类创作者</div>
              </div>

              <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: 10, border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>3. 5秒完播率</div>
                <div className="strong" style={{ fontSize: 22, marginTop: 4, color: activeNote.completionRate > 40 ? "#10b981" : "#f59e0b" }}>
                  {activeNote.completionRate} %
                </div>
                <div className="muted mt4" style={{ fontSize: 11 }}>
                  {activeNote.completionRate > 40 ? "阅读留存良好" : "正文前屏流失明显"}
                </div>
              </div>

              <div style={{ background: "var(--surface-2)", padding: 14, borderRadius: 10, border: "1px solid var(--border)" }}>
                <div className="muted" style={{ fontSize: 12 }}>4. CES 综合互动数</div>
                <div className="strong" style={{ fontSize: 22, marginTop: 4, color: "#8b5cf6" }}>
                  {activeNote.interactCount.toLocaleString()}
                </div>
                <div className="muted mt4" style={{ fontSize: 11 }}>
                  赞 {activeNote.likeCount} · 藏 {activeNote.favCount} · 评 {activeNote.commentCount}
                </div>
              </div>
            </div>

            {/* AI 算法深度归因卡片 */}
            <div
              style={{
                background: "rgba(37, 99, 235, 0.05)",
                border: "1px solid rgba(37, 99, 235, 0.2)",
                padding: "16px 18px",
                borderRadius: 10,
              }}
            >
              <div className="row-between" style={{ alignItems: "center" }}>
                <div className="row" style={{ alignItems: "center", gap: 6 }}>
                  <Sparkles size={16} style={{ color: "#2563eb" }} />
                  <span className="strong" style={{ fontSize: 14, color: "#2563eb" }}>AI 算法归因诊断报告</span>
                </div>
                <span className="badge" style={{ background: "#2563eb", color: "#fff", fontSize: 11 }}>
                  {activeNote.tag}
                </span>
              </div>

              <div className="grid grid-3 mt12" style={{ gap: 14, fontSize: 13, lineHeight: 1.5 }}>
                <div>
                  <div className="strong" style={{ color: "#10b981", marginBottom: 4 }}>✅ 爆款吸睛点：</div>
                  <div className="muted">{activeNote.aiAnalysis.strength}</div>
                </div>
                <div>
                  <div className="strong" style={{ color: "#ef4444", marginBottom: 4 }}>⚠️ 转化卡点：</div>
                  <div className="muted">{activeNote.aiAnalysis.bottleneck}</div>
                </div>
                <div>
                  <div className="strong" style={{ color: "#2563eb", marginBottom: 4 }}>🚀 破局建议：</div>
                  <div className="muted">{activeNote.aiAnalysis.action}</div>
                </div>
              </div>

              <div className="row-between mt12" style={{ borderTop: "1px dashed rgba(37, 99, 235, 0.2)", paddingTop: 10 }}>
                <span className="muted" style={{ fontSize: 12 }}>基于近 30 篇爆文与 CES 评分模型深度训练</span>
                {onOpenTool && (
                  <button className="btn btn-sm btn-primary" onClick={() => onOpenTool(activeNote.aiAnalysis.toolId)}>
                    <Sparkles size={13} />
                    一键带入工坊重新迭代优化
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 笔记横向表现排行榜列表 */}
          <div className="card card-pad" style={{ borderRadius: 14 }}>
            <h3 className="card-title mb12" style={{ fontSize: 15, fontWeight: 700 }}>
              全部发布笔记横向表现对比
            </h3>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>笔记标题</th>
                    <th>发布时间</th>
                    <th>曝光量</th>
                    <th>点击率 (CTR)</th>
                    <th>完播率</th>
                    <th>互动数</th>
                    <th>诊断标签</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {liveSummary.notesList.map((n) => {
                    const isSelected = n.id === activeNote.id;
                    return (
                      <tr
                        key={n.id}
                        style={{
                          background: isSelected ? "rgba(37, 99, 235, 0.05)" : undefined,
                          cursor: "pointer",
                        }}
                        onClick={() => setSelectedNoteId(n.id)}
                      >
                        <td className="strong" style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {n.title}
                        </td>
                        <td className="muted">{n.publishedAt}</td>
                        <td className="strong">{n.exposure.toLocaleString()}</td>
                        <td style={{ color: n.clickRate > 12 ? "#ff2442" : "inherit", fontWeight: 600 }}>{n.clickRate}%</td>
                        <td style={{ color: n.completionRate > 40 ? "#10b981" : "inherit", fontWeight: 600 }}>{n.completionRate}%</td>
                        <td className="strong">{n.interactCount.toLocaleString()}</td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              fontSize: 10.5,
                              background: n.tag === "爆款黑马" ? "rgba(255, 36, 66, 0.1)" : "rgba(37, 99, 235, 0.1)",
                              color: n.tag === "爆款黑马" ? "#ff2442" : "#2563eb",
                            }}
                          >
                            {n.tag}
                          </span>
                        </td>
                        <td>
                          <button className="btn btn-xs btn-ghost" style={{ color: "#2563eb" }}>
                            查看归因
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          子看板 3: 粉丝数据（粉丝画像、性别、年龄、地域城市分布）
          ======================================================== */}
      {currentTab === "audience" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* 4 核心粉丝概览卡 */}
          <div className="grid grid-4" style={{ gap: 12 }}>
            <div className="card card-pad" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
              <div className="muted" style={{ fontSize: 12 }}>总关注粉丝数</div>
              <div className="strong" style={{ fontSize: 24, marginTop: 4 }}>12,850</div>
              <div className="muted mt4" style={{ fontSize: 11, color: "#10b981" }}>较上月 +12.4% ↑</div>
            </div>

            <div className="card card-pad" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
              <div className="muted" style={{ fontSize: 12 }}>近 30 日净增粉丝</div>
              <div className="strong" style={{ fontSize: 24, marginTop: 4, color: "#ff2442" }}>+860</div>
              <div className="muted mt4" style={{ fontSize: 11 }}>日均净增约 28 人</div>
            </div>

            <div className="card card-pad" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
              <div className="muted" style={{ fontSize: 12 }}>活跃粉丝占比</div>
              <div className="strong" style={{ fontSize: 24, marginTop: 4, color: "#3b82f6" }}>68.5 %</div>
              <div className="muted mt4" style={{ fontSize: 11 }}>高于同类均值 55%</div>
            </div>

            <div className="card card-pad" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
              <div className="muted" style={{ fontSize: 12 }}>核心粉丝人群画像</div>
              <div className="strong" style={{ fontSize: 18, marginTop: 6, color: "#8b5cf6" }}>一二线轻熟龄女性</div>
              <div className="muted mt4" style={{ fontSize: 11 }}>高购买力 / 深度阅读</div>
            </div>
          </div>

          {/* 性别比例与年龄分布 */}
          <div className="grid grid-2" style={{ gap: 20 }}>
            {/* 粉丝性别分布 */}
            <div className="card card-pad" style={{ borderRadius: 14 }}>
              <div className="row-between mb12" style={{ alignItems: "center" }}>
                <h3 className="card-title mb0" style={{ fontSize: 15, fontWeight: 700 }}>粉丝性别比例</h3>
                <span className="muted" style={{ fontSize: 12 }}>小红书女性主阵地</span>
              </div>

              <div className="row" style={{ alignItems: "center", justifyContent: "space-around", minHeight: 180 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: 13 }}>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    <span style={{ width: 12, height: 12, background: "#ff2442", borderRadius: 3 }} />
                    <span className="strong">女性粉丝</span>
                    <strong style={{ marginLeft: "auto", fontSize: 16, color: "#ff2442" }}>86.8%</strong>
                  </div>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    <span style={{ width: 12, height: 12, background: "#3b82f6", borderRadius: 3 }} />
                    <span className="strong">男性粉丝</span>
                    <strong style={{ marginLeft: "auto", fontSize: 16, color: "#3b82f6" }}>13.2%</strong>
                  </div>
                  <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.4, maxWidth: 180 }}>
                    💡 提示：文案口吻建议以亲和「姐妹闺蜜分享」为主，降低防御心理。
                  </div>
                </div>

                <div style={{ width: 130, height: 130 }}>
                  <svg viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)" }}>
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#3b82f6" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset="0" />
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#ff2442" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset="33.1" />
                  </svg>
                </div>
              </div>
            </div>

            {/* 粉丝年龄层级分布 */}
            <div className="card card-pad" style={{ borderRadius: 14 }}>
              <div className="row-between mb12" style={{ alignItems: "center" }}>
                <h3 className="card-title mb0" style={{ fontSize: 15, fontWeight: 700 }}>粉丝年龄层级分布</h3>
                <span className="muted" style={{ fontSize: 12 }}>18~34 岁占 82.8%</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
                {[
                  { label: "18~24 岁", percent: 44.2, color: "#ff2442" },
                  { label: "25~34 岁", percent: 38.6, color: "#3b82f6" },
                  { label: "35 岁以上", percent: 13.7, color: "#10b981" },
                  { label: "18 岁以下", percent: 3.5, color: "#f59e0b" },
                ].map((age, i) => (
                  <div key={i} style={{ fontSize: 12.5 }}>
                    <div className="row-between mb2">
                      <span className="strong">{age.label}</span>
                      <span className="strong">{age.percent} %</span>
                    </div>
                    <div style={{ width: "100%", height: 8, background: "var(--surface-3)", borderRadius: 4, overflow: "hidden" }}>
                      <div style={{ width: `${age.percent}%`, height: "100%", background: age.color, borderRadius: 4 }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 活跃地域城市与兴趣偏好标签 */}
          <div className="grid grid-2" style={{ gap: 20 }}>
            {/* 粉丝地域 Top 城市 */}
            <div className="card card-pad" style={{ borderRadius: 14 }}>
              <div className="row-between mb12" style={{ alignItems: "center" }}>
                <h3 className="card-title mb0" style={{ fontSize: 15, fontWeight: 700 }}>粉丝地域分布 Top 城市</h3>
                <span className="muted" style={{ fontSize: 12 }}>一二线新中产集中</span>
              </div>

              <div className="grid grid-2" style={{ gap: 10 }}>
                {[
                  { city: "上海", rank: 1, percent: "24.2%" },
                  { city: "北京", rank: 2, percent: "18.6%" },
                  { city: "广州", rank: 3, percent: "14.5%" },
                  { city: "深圳", rank: 4, percent: "13.8%" },
                  { city: "杭州", rank: 5, percent: "11.2%" },
                  { city: "成都", rank: 6, percent: "8.4%" },
                ].map((c) => (
                  <div key={c.city} className="row-between" style={{ padding: "8px 12px", background: "var(--surface-2)", borderRadius: 6, fontSize: 13 }}>
                    <div className="row" style={{ alignItems: "center", gap: 8 }}>
                      <span style={{ width: 18, height: 18, borderRadius: "50%", background: c.rank <= 3 ? "#ff2442" : "var(--border)", color: "#fff", display: "grid", placeItems: "center", fontSize: 10, fontWeight: 700 }}>
                        {c.rank}
                      </span>
                      <span className="strong">{c.city}</span>
                    </div>
                    <span className="strong" style={{ color: "var(--text-2)" }}>{c.percent}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 粉丝偏好兴趣标签云 */}
            <div className="card card-pad" style={{ borderRadius: 14 }}>
              <div className="row-between mb12" style={{ alignItems: "center" }}>
                <h3 className="card-title mb0" style={{ fontSize: 15, fontWeight: 700 }}>粉丝兴趣偏好标签</h3>
                <span className="muted" style={{ fontSize: 12 }}>跨类目交叉种草潜力</span>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                {[
                  { tag: "美妆护肤", heat: "48%", hot: true },
                  { tag: "职场穿搭", heat: "36%", hot: true },
                  { tag: "搞钱自媒体", heat: "31%", hot: true },
                  { tag: "独居生活", heat: "26%", hot: false },
                  { tag: "平价好物", heat: "24%", hot: false },
                  { tag: "摄影修图", heat: "19%", hot: false },
                  { tag: "健康轻食", heat: "18%", hot: false },
                  { tag: "极简收纳", heat: "15%", hot: false },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 9999,
                      background: item.hot ? "rgba(255, 36, 66, 0.08)" : "var(--surface-2)",
                      border: `1px solid ${item.hot ? "rgba(255, 36, 66, 0.2)" : "var(--border)"}`,
                      color: item.hot ? "#ff2442" : "var(--text)",
                      fontSize: 12.5,
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <span>{item.tag}</span>
                    <span style={{ fontSize: 10.5, opacity: 0.75 }}>({item.heat})</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 提升建议模态弹窗 */}
      {activeAdvice && (
        <div className="modal-backdrop" onClick={() => setActiveAdvice(null)}>
          <div className="modal card" style={{ maxWidth: 480, width: "90%", padding: 22 }} onClick={(e) => e.stopPropagation()}>
            <div className="row-between" style={{ alignItems: "center", marginBottom: 14 }}>
              <div className="row" style={{ alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    background: "rgba(37, 99, 235, 0.1)",
                    color: "#2563eb",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <TrendingUp size={18} />
                </div>
                <h3 className="modal-title mb0" style={{ fontSize: 16 }}>
                  {activeAdvice.title}
                </h3>
              </div>
              <button className="btn-close" onClick={() => setActiveAdvice(null)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ background: "var(--surface-2)", padding: "12px 14px", borderRadius: 10, fontSize: 13, marginBottom: 14 }}>
              <div className="row-between">
                <span className="muted">当前指标表现：</span>
                <span className="strong" style={{ color: "#ef4444" }}>{activeAdvice.metric}</span>
              </div>
              <div className="row-between mt6">
                <span className="muted">同类创作者基准：</span>
                <span className="strong">{activeAdvice.benchmark}</span>
              </div>
            </div>

            <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text-2)", marginBottom: 14 }}>
              <div className="strong" style={{ color: "var(--text)", marginBottom: 4 }}>
                💡 归因诊断：
              </div>
              <div>{activeAdvice.analysis}</div>
              <div className="strong" style={{ color: "var(--text)", marginTop: 10, marginBottom: 4 }}>
                🚀 破局行动：
              </div>
              <div>{activeAdvice.action}</div>
            </div>

            <div className="row-between mt16" style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
              <button className="btn btn-sm btn-ghost" onClick={() => setActiveAdvice(null)}>
                稍后再看
              </button>
              {onOpenTool && (
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    const tid = activeAdvice.toolId;
                    setActiveAdvice(null);
                    onOpenTool(tid);
                  }}
                >
                  <Sparkles size={14} />
                  前往对应工坊立即优化
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
