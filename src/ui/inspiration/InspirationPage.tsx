import { useState } from "react";
import {
  ArrowRight,
  Flame,
  Hash,
  Search,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import type { ContentGoal } from "../../domain/types";

export interface InspirationTopic {
  id: string;
  category: string;
  officialTag: string;
  buff: string;
  heatIndex: number; // 1~100
  titleCandidates: string[];
  angle: string;
  whyHot: string;
  recommendedTags: string[];
  goal: ContentGoal;
}

const INSPIRATION_DATA: InspirationTopic[] = [
  {
    id: "insp-1",
    category: "自媒体搞钱",
    officialTag: "#搞钱女孩的日常",
    buff: "🔥 平台官方推流 +30% 初始流量池",
    heatIndex: 98,
    titleCandidates: [
      "普通人做小红书第30天，我终于搞明白了CES推荐算法！",
      "月薪5k到副业破万：这3个极简自媒体SOP建议焊死在脑子里",
      "劝退所有盲目起号的姐妹！先看清这4个致命误区再发笔记",
    ],
    angle: "以「真实成长时间线 + 踩坑避坑血泪史」为核心，用口语化痛点打破高冷感。",
    whyHot: "平台当前重点扶持真实个人 IP 与轻量搞钱实操经验，完读率与收藏率通常大幅领先大盘。",
    recommendedTags: ["#自媒体运营", "#副业搞钱", "#小红书运营干货", "#新手博主"],
    goal: "经验分享",
  },
  {
    id: "insp-2",
    category: "穿搭时尚",
    officialTag: "#秋日穿搭灵感",
    buff: "🍂 官方穿搭秋季大促专项曝光扶持",
    heatIndex: 95,
    titleCandidates: [
      "微胖梨形身材请进！这套秋日胶囊衣橱谁穿谁显瘦5斤",
      "不费力的松弛感穿搭：优衣库+基础款穿出一万块高级感",
      "秋天千万别乱买外套！看懂这3个版型公式少花冤枉钱",
    ],
    angle: "聚焦「低门槛、高实操、身材痛点包容度」，突出省钱与高级质感兼具。",
    whyHot: "换季期全网搜索量暴涨 320%，平台搜索公域流量权重极高，长尾搜索流量稳定。",
    recommendedTags: ["#秋季穿搭", "#梨形身材穿搭", "#胶囊衣橱", "#OOTD"],
    goal: "种草",
  },
  {
    id: "insp-3",
    category: "美妆护肤",
    officialTag: "#换季护肤不踩雷",
    buff: "💧 美妆赛道精选话题倾斜推流",
    heatIndex: 92,
    titleCandidates: [
      "烂脸期自救指南：停用一切猛药后，我的屏障居然被这招修好了",
      "换季干痒爆皮？皮肤科医生教我的「精简三步法」照着抄",
      "平价护肤天花板！百元以内成分党真正回购空管的宝藏",
    ],
    angle: "主打「精简修护、成分科普、避免焦虑」，切勿使用任何医疗功效绝对化词汇。",
    whyHot: "换季敏感期读者刚需痛点强烈，评论区互动互助氛围极其活跃，易触发二次裂变。",
    recommendedTags: ["#敏感肌护肤", "#精简护肤", "#换季护肤", "#空瓶记"],
    goal: "教程",
  },
  {
    id: "insp-4",
    category: "职场成长",
    officialTag: "#打工人自救指南",
    buff: "💼 职场青年话题榜 Top3 推荐",
    heatIndex: 89,
    titleCandidates: [
      "从职场老好人到课题分离：这套边界感沟通话术救了我的精神内耗",
      "汇报工作总被领导打断？麦肯锡金字塔原理一分钟落地模板",
      "工作5年才悟透的职场潜规则：拼体力是最蠢的晋升方式",
    ],
    angle: "以「情绪共鸣 + 即学即用工具包」切入，直击职场内耗与沟通卡点。",
    whyHot: "工作日午间 12:00 与晚间 21:00 完读率与分享率极高，朋友圈私域转发占比亮眼。",
    recommendedTags: ["#职场成长", "#打工人日常", "#情商沟通", "#汇报技巧"],
    goal: "经验分享",
  },
  {
    id: "insp-5",
    category: "家居生活",
    officialTag: "#治愈系独居生活",
    buff: "🏡 温暖生活图文专区精选推荐",
    heatIndex: 86,
    titleCandidates: [
      "把20平出租屋爆改成日落小酒馆：花费不到500元的高幸福感好物",
      "独居第3年，这6个极简收纳习惯让我再也没乱过家",
      "下班回家不玩手机的生活实验：独居女孩治愈周五夜晚的仪式感",
    ],
    angle: "主打「低成本、高审美、情绪疗愈」，图文视觉色彩需保持温润暖调。",
    whyHot: "年轻租房与独居群体粘性极高，收藏意愿强烈，适合长线沉淀忠实粉丝。",
    recommendedTags: ["#独居生活", "#出租屋改造", "#生活碎片", "#极简生活"],
    goal: "清单",
  },
  {
    id: "insp-6",
    category: "数码科技",
    officialTag: "#生产力工具测评",
    buff: "⚡ 科技新知流量池优先收录",
    heatIndex: 84,
    titleCandidates: [
      "AI工具别只用DeepSeek！这套自媒体全自动流水线实操拆解",
      "iPad千万别沦为爱奇艺！这4款学生党/打工人必装神器太香了",
      "2026年手机摄影神仙参数：用原相机拍出电影感大片的保姆级教程",
    ],
    angle: "聚焦「降本增效、工具替代、零门槛落地」，避免枯燥参数堆砌。",
    whyHot: "男性与数码高阶用户关注度高，搜索公域转化率稳定，品牌商单合作潜力大。",
    recommendedTags: ["#生产力工具", "#AI工具推荐", "#iPad玩机技巧", "#数码好物"],
    goal: "教程",
  },
];

const CATEGORIES = ["全部", "自媒体搞钱", "穿搭时尚", "美妆护肤", "职场成长", "家居生活", "数码科技"];

interface InspirationPageProps {
  notify: (msg: string) => void;
  onSelectInspirationForGenerate: (topic: InspirationTopic, selectedTitle: string) => void;
}

export function InspirationPage({ notify, onSelectInspirationForGenerate }: InspirationPageProps) {
  const [selectedCat, setSelectedCat] = useState("全部");
  const [searchKw, setSearchKw] = useState("");

  const filtered = INSPIRATION_DATA.filter((item) => {
    if (selectedCat !== "全部" && item.category !== selectedCat) return false;
    if (searchKw.trim()) {
      const kw = searchKw.toLowerCase();
      const matchTag = item.officialTag.toLowerCase().includes(kw);
      const matchCat = item.category.toLowerCase().includes(kw);
      const matchTitle = item.titleCandidates.some((t) => t.toLowerCase().includes(kw));
      if (!matchTag && !matchCat && !matchTitle) return false;
    }
    return true;
  });

  return (
    <div className="inspiration-page">
      <div className="page-head">
        <div>
          <div className="row" style={{ alignItems: "center", gap: 10 }}>
            <h1 className="page-title">笔记灵感</h1>
            <span className="badge badge-amber" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Flame size={12} style={{ color: "#ff2442" }} />
              官方流量池定向推流标签
            </span>
          </div>
          <p className="page-desc">
            对标小红书官方创作者服务平台「笔记灵感」· 精选平台近期流量扶持热度选题，自带平台推流 Buff，一键带入 AI 工坊成文。
          </p>
        </div>
      </div>

      {/* 赛道与关键词检索行 */}
      <div className="row-between mb20" style={{ flexWrap: "wrap", gap: 12 }}>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              className={`btn btn-sm ${selectedCat === cat ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setSelectedCat(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="search-wrap" style={{ minWidth: 240, position: "relative" }}>
          <Search size={14} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-3)" }} />
          <input
            className="input"
            style={{ paddingLeft: 34, height: 36, fontSize: 13 }}
            placeholder="搜索官方话题 / 选题关键词..."
            value={searchKw}
            onChange={(e) => setSearchKw(e.target.value)}
          />
        </div>
      </div>

      {/* 灵感卡片瀑布流网格 */}
      <div className="grid grid-2" style={{ gap: 16 }}>
        {filtered.map((item) => (
          <div key={item.id} className="card card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {/* 卡片头部 */}
            <div className="row-between" style={{ alignItems: "center" }}>
              <div className="row" style={{ alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    background: "#ff2442",
                    color: "#ffffff",
                    fontWeight: 700,
                    fontSize: 13,
                    padding: "3px 10px",
                    borderRadius: 9999,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <Hash size={13} />
                  {item.officialTag.replace("#", "")}
                </span>
                <span className="badge" style={{ fontSize: 11 }}>{item.category}</span>
              </div>
              <div className="row" style={{ alignItems: "center", gap: 4 }}>
                <TrendingUp size={14} style={{ color: "#ff2442" }} />
                <span className="strong" style={{ color: "#ff2442", fontSize: 13 }}>热度 {item.heatIndex}</span>
              </div>
            </div>

            {/* 官方推流 Buff 提示条 */}
            <div
              style={{
                background: "rgba(255, 36, 66, 0.06)",
                border: "1px dashed rgba(255, 36, 66, 0.25)",
                padding: "8px 12px",
                borderRadius: 8,
                fontSize: 12.5,
                fontWeight: 600,
                color: "#e61937",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Zap size={14} />
              {item.buff}
            </div>

            {/* 爆款切入角度与平台归因 */}
            <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 8, fontSize: 12.5, lineHeight: 1.5 }}>
              <div className="row" style={{ alignItems: "center", gap: 6, color: "var(--text)" }}>
                <Sparkles size={13} style={{ color: "#d97706" }} />
                <span className="strong">爆款切入角度：</span>
                <span>{item.angle}</span>
              </div>
              <div className="muted mt6" style={{ fontSize: 11.5 }}>
                💡 <strong>为什么火：</strong>{item.whyHot}
              </div>
            </div>

            {/* 黄金标题候选 */}
            <div>
              <div className="muted mb6" style={{ fontSize: 12, fontWeight: 600 }}>
                推荐黄金标题候选（点击直接采用）：
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {item.titleCandidates.map((title, i) => (
                  <div
                    key={i}
                    onClick={() => {
                      notify(`已选中灵感标题：「${title}」，正在带入 AI 运营工坊...`);
                      onSelectInspirationForGenerate(item, title);
                    }}
                    style={{
                      padding: "8px 12px",
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: 6,
                      fontSize: 13,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      transition: "all var(--dur-fast)",
                    }}
                    className="inspiration-title-item"
                    role="button"
                    tabIndex={0}
                  >
                    <span style={{ flex: 1, paddingRight: 8 }}>{title}</span>
                    <ArrowRight size={14} style={{ color: "var(--accent)", flexShrink: 0 }} />
                  </div>
                ))}
              </div>
            </div>

            {/* 底部推荐标签与一键创作 */}
            <div className="row-between mt4" style={{ alignItems: "center", borderTop: "1px solid var(--border)", paddingTop: 10 }}>
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                {item.recommendedTags.map((t, idx) => (
                  <span key={idx} className="muted" style={{ fontSize: 11 }}>{t}</span>
                ))}
              </div>
              <button
                className="btn btn-sm btn-primary"
                onClick={() => {
                  const defaultTitle = item.titleCandidates[0];
                  notify(`已选中「${item.officialTag}」，正在带入 AI 工坊生成...`);
                  onSelectInspirationForGenerate(item, defaultTitle);
                }}
              >
                <Sparkles size={13} />
                以此灵感一键创作
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
