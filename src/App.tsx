import { useEffect, useState } from "react";
import { apiEnabled, apiMe, apiStripeVerify } from "./api/client";
import { useStore } from "./store/store";
import { Layout } from "./ui/Layout";
import type { Page } from "./ui/ui";
import type { BillingPeriod } from "./domain/billing";
import { UpgradeModal } from "./ui/UpgradeModal";
import { LoginView } from "./ui/LoginView";
import { PortalHome } from "./ui/portal/PortalHome";
import { Dashboard } from "./ui/Dashboard";
import { AIStudioPage, type StudioPreset } from "./ui/studio/AIStudioPage";
import { HotPostsPage } from "./ui/HotPostsPage";
import { CasePage } from "./ui/CasePage";
import { TeamPage } from "./ui/TeamPage";
import { LibraryPage } from "./ui/LibraryPage";
import { PublishPage } from "./ui/PublishPage";
import { ReviewPage } from "./ui/ReviewPage";
import { SettingsPage } from "./ui/SettingsPage";
import { InspirationPage } from "./ui/inspiration/InspirationPage";
import { CreationWikiPage } from "./ui/wiki/CreationWikiPage";
import { SafetyGuidePage } from "./ui/wiki/SafetyGuidePage";

export function App() {
  const { state, dispatch } = useStore();
  const [viewMode, setViewMode] = useState<"portal" | "console">(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("console") === "1" || window.location.hash === "#console") {
      return "console";
    }
    return "portal";
  });
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginNotice, setLoginNotice] = useState("");
  const [page, setPage] = useState<Page>("dashboard");
  const [reviewSubTab, setReviewSubTab] = useState<string>("overview");
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [upgradePeriod, setUpgradePeriod] = useState<BillingPeriod | undefined>(undefined);
  const [toast, setToast] = useState("");
  const [generatePreset, setGeneratePreset] = useState<StudioPreset | null>(null);
  const [reviewNoteId, setReviewNoteId] = useState<string | null>(null);
  // 发布中心「去编辑补图」/ 工作台「最近内容」：跳到内容库并自动打开该笔记的编辑弹窗
  const [libraryFocus, setLibraryFocus] = useState<{ id: string; tab: "content" | "cover" | "layout"; nonce: number } | null>(null);
  // 对标案例库「热榜定位」：跳到全网热榜并高亮对应笔记
  const [hotPostFocus, setHotPostFocus] = useState<{ noteId: string; category?: string; nonce: number } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // 初始化视觉皮肤主题（默认经典红 neo）
  useEffect(() => {
    const savedTheme = localStorage.getItem("rednote_theme") || "neo";
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, []);

  // Android 硬件返回键与侧滑手势适配：优先关闭弹窗或返回首页
  useEffect(() => {
    function handleBackButton(e: Event) {
      if (showUpgrade) {
        e.preventDefault();
        setShowUpgrade(false);
      } else if (showLoginModal) {
        e.preventDefault();
        setShowLoginModal(false);
      } else if (viewMode === "console" && page !== "dashboard") {
        e.preventDefault();
        setPage("dashboard");
      }
    }
    document.addEventListener("backbutton", handleBackButton);
    return () => {
      document.removeEventListener("backbutton", handleBackButton);
    };
  }, [showUpgrade, showLoginModal, viewMode, page]);

  // 云端模式：登录后从服务端同步套餐与额度
  useEffect(() => {
    if (!apiEnabled || !state.auth) return;
    apiMe(state.auth.token)
      .then(({ user }) => {
        dispatch({ type: "setPlan", plan: user.plan });
        dispatch({
          type: "setGenerate",
          count: user.generateCount,
          quotaOverride: user.quotaOverride ?? null,
        });
        dispatch({
          type: "setUserMeta",
          models: user.models,
          defaultModel: user.defaultModel,
          canChooseModel: user.canChooseModel,
          quotaOverride: user.quotaOverride ?? null,
        });
      })
      .catch(() => {
        dispatch({ type: "setAuth", auth: null });
      });
  }, [apiEnabled, state.auth?.token]);

  const notify = (msg: string) => setToast(msg);

  // Stripe 支付回跳：?stripe_success=1&session_id=… → 服务端验会话并激活订阅
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("stripe_success") !== "1") return;
    const sessionId = params.get("session_id") ?? "";
    params.delete("stripe_success");
    params.delete("session_id");
    const clean = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${clean ? `?${clean}` : ""}`);
    if (!sessionId || !state.auth?.token) {
      notify("支付已完成，请登录后查看订阅状态");
      return;
    }
    apiStripeVerify(state.auth.token, sessionId)
      .then((res) => {
        if (res.user) {
          dispatch({ type: "setPlan", plan: res.user.plan });
          dispatch({
            type: "setGenerate",
            count: res.user.generateCount,
            quotaOverride: res.user.quotaOverride ?? null,
          });
        }
        notify(res.message || "支付成功，订阅已开通！");
      })
      .catch((e) => {
        notify(e instanceof Error ? e.message : "支付验证失败，请联系管理员");
      });
    // 仅挂载时执行一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleEnterConsole(targetPage?: Page) {
    if (!state.auth && apiEnabled) {
      setLoginNotice("请先登录账号以进入小红书运营控制台");
      setShowLoginModal(true);
      return;
    }
    if (targetPage) {
      setPage(targetPage);
    }
    setViewMode("console");
  }

  function handleOpenLogin() {
    setLoginNotice("");
    setShowLoginModal(true);
  }

  function handleLogout() {
    dispatch({ type: "setAuth", auth: null });
    notify("已退出登录");
  }

  function handleQuickExplore(prompt: string) {
    setGeneratePreset({ tool: "writer", input: { topic: prompt } });
    if (!state.auth && apiEnabled) {
      setLoginNotice("请先登录以探索 AI 写作功能");
      setShowLoginModal(true);
      return;
    }
    setPage("generate");
    setViewMode("console");
  }

  if (viewMode === "portal") {
    return (
      <>
        <PortalHome
          userEmail={state.auth?.email}
          userPlan={state.plan}
          onEnterConsole={handleEnterConsole}
          onOpenLogin={handleOpenLogin}
          onLogout={handleLogout}
          onUpgrade={(period) => {
            setUpgradePeriod(period);
            setShowUpgrade(true);
          }}
          onQuickExplore={handleQuickExplore}
        />

        {showLoginModal && (
          <LoginView
            isModal={true}
            initialNotice={loginNotice}
            onClose={() => setShowLoginModal(false)}
            onSuccess={() => {
              setShowLoginModal(false);
              notify("登录成功！您可继续浏览官网或点击右上角「控制台」进入工作台");
            }}
          />
        )}

        {showUpgrade && (
          <UpgradeModal
            current={state.plan}
            initialPeriod={upgradePeriod}
            onRequestLogin={() => {
              setShowUpgrade(false);
              setShowLoginModal(true);
            }}
            onClose={() => {
              setShowUpgrade(false);
              setUpgradePeriod(undefined);
            }}
          />
        )}

        {toast && (
          <div className="toast" role="status" aria-live="polite">
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <Layout
        page={page}
        onNavigate={setPage}
        subTab={page === "review" ? reviewSubTab : undefined}
        onNavigateSubTab={(p, sub) => {
          setPage(p);
          if (p === "review") setReviewSubTab(sub);
        }}
        plan={state.plan}
        onUpgrade={() => setShowUpgrade(true)}
        onReturnPortal={() => setViewMode("portal")}
      >
        {page === "dashboard" && (
          <Dashboard
            onNavigate={setPage}
            onUpgrade={() => setShowUpgrade(true)}
            onOpenNote={(noteId) => {
              setLibraryFocus({ id: noteId, tab: "content", nonce: Date.now() });
              setPage("library");
            }}
          />
        )}
        {page === "generate" && (
          <AIStudioPage
            onUpgrade={() => setShowUpgrade(true)}
            notify={notify}
            preset={generatePreset}
          />
        )}
        {page === "library" && (
          <LibraryPage
            onNavigate={setPage}
            onUpgrade={() => setShowUpgrade(true)}
            notify={notify}
            focusNote={libraryFocus}
            onConsumeFocus={() => setLibraryFocus(null)}
          />
        )}
        {page === "ranking" && (
          <HotPostsPage
            notify={notify}
            onNavigate={setPage}
            onSelectCaseForGenerate={(caseId, topic) => {
              setGeneratePreset({ tool: "writer", input: { caseId, topic } });
            }}
            focusPost={hotPostFocus}
            onConsumeFocus={() => setHotPostFocus(null)}
          />
        )}
        {page === "cases" && (
          <CasePage
            onNavigate={setPage}
            notify={notify}
            onSelectCaseForGenerate={(caseId, topic) => {
              setGeneratePreset({ tool: "writer", input: { caseId, topic } });
            }}
            onOpenHotPost={(noteId, category) => {
              setHotPostFocus({ noteId, category, nonce: Date.now() });
              setPage("ranking");
            }}
          />
        )}
        {page === "inspiration" && (
          <InspirationPage
            notify={notify}
            onSelectInspirationForGenerate={(topic, title) => {
              setGeneratePreset({
                tool: "writer",
                input: {
                  topic: title,
                  goal: topic.goal,
                },
              });
              setPage("generate");
            }}
          />
        )}
        {page === "team" && (
          <TeamPage
            onUpgrade={() => setShowUpgrade(true)}
            notify={notify}
          />
        )}
        {page === "publish" && (
          <PublishPage
            notify={notify}
            onNavigateReview={(noteId) => {
              setReviewNoteId(noteId);
              setPage("review");
            }}
            onOpenInLibrary={(noteId, tab) => {
              setLibraryFocus({ id: noteId, tab, nonce: Date.now() });
              setPage("library");
            }}
          />
        )}
        {page === "review" && (
          <ReviewPage
            onUpgrade={() => setShowUpgrade(true)}
            notify={notify}
            onNavigate={setPage}
            onOpenTool={(toolId) => {
              setGeneratePreset({ tool: toolId as StudioPreset["tool"] });
              setPage("generate");
            }}
            subTab={reviewSubTab}
            onSubTabChange={setReviewSubTab}
            presetNoteId={reviewNoteId ?? undefined}
            onGenerate={(p) => {
              setGeneratePreset({ tool: "writer", input: { goal: p.goal, caseId: p.caseId } });
              setPage("generate");
            }}
          />
        )}
        {page === "wiki" && (
          <CreationWikiPage
            notify={notify}
            onNavigateToStudio={() => setPage("generate")}
          />
        )}
        {page === "safety" && (
          <SafetyGuidePage
            onNavigateToWiki={() => setPage("wiki")}
          />
        )}
        {page === "settings" && <SettingsPage notify={notify} />}
      </Layout>

      {showUpgrade && (
        <UpgradeModal
          current={state.plan}
          onClose={() => setShowUpgrade(false)}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}
