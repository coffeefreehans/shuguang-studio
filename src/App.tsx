import { useEffect, useState } from "react";
import { apiEnabled, apiLogout, apiMe, apiStripeCheckout, apiStripeVerify } from "./api/client";
import { useStore } from "./store/store";
import { Layout } from "./ui/Layout";
import type { Page } from "./ui/ui";
import { getPeriod, type BillingPeriod } from "./domain/billing";
import { UpgradeModal } from "./ui/UpgradeModal";
import { CreditConfirmProvider } from "./ui/CreditConfirmModal";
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
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [pendingCheckoutPeriod, setPendingCheckoutPeriod] = useState<BillingPeriod | null>(null);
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

  const notify = (msg: string) => setToast(msg);

  // 云端模式 + Stripe 回跳：统一串行校验，避免 apiMe 与 apiStripeVerify 并发覆盖 Pro 状态
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isStripeSuccess = params.get("stripe_success") === "1";
    const isStripeCancel = params.get("stripe_cancel") === "1";
    const urlSessionId = params.get("session_id") ?? "";

    if (isStripeSuccess || isStripeCancel) {
      params.delete("stripe_success");
      params.delete("stripe_cancel");
      params.delete("session_id");
      const clean = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${clean ? `?${clean}` : ""}`);
      if (isStripeSuccess && urlSessionId) {
        try {
          sessionStorage.setItem("pending_stripe_session_id", urlSessionId);
        } catch {}
      } else if (isStripeCancel) {
        notify("已取消支付，如需升级可随时再次开通");
      }
    }

    let pendingSession = "";
    try {
      pendingSession = sessionStorage.getItem("pending_stripe_session_id") ?? "";
    } catch {}

    const token = state.auth?.token;
    if (!apiEnabled || !token) {
      if (isStripeSuccess && urlSessionId) {
        notify("支付已完成，请登录账号后自动核验并开通 Pro");
      }
      return;
    }

    let cancelled = false;
    (async () => {
      if (pendingSession) {
        try {
          const res = await apiStripeVerify(token, pendingSession);
          try {
            sessionStorage.removeItem("pending_stripe_session_id");
          } catch {}
          if (cancelled) return;
          if (res.user) {
            dispatch({ type: "setPlan", plan: res.user.plan });
            dispatch({
              type: "setGenerate",
              count: res.user.generateCount,
              quotaOverride: res.user.quotaOverride ?? null,
            });
            dispatch({
              type: "setUserMeta",
              models: res.user.models,
              defaultModel: res.user.defaultModel,
              canChooseModel: res.user.canChooseModel,
              quotaOverride: res.user.quotaOverride ?? null,
            });
            notify(res.message || "Stripe 支付成功，订阅已开通！");
            return;
          }
        } catch (e) {
          const status = (e as { status?: number } | null)?.status;
          // 非 401/502 类确定性失败移除待核验缓存，避免反复报错
          if (status && status >= 400 && status < 500 && status !== 401) {
            try {
              sessionStorage.removeItem("pending_stripe_session_id");
            } catch {}
          }
          if (!cancelled) {
            notify(e instanceof Error ? e.message : "支付验证失败，请联系管理员");
          }
        }
      }

      try {
        const { user } = await apiMe(token);
        if (cancelled) return;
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
      } catch {
        if (!cancelled) {
          dispatch({ type: "setAuth", auth: null });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [apiEnabled, state.auth?.token]);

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
    setPendingCheckoutPeriod(null);
    setLoginNotice("");
    setShowLoginModal(true);
  }

  async function startCheckout(period: BillingPeriod = "quarterly", tokenOverride?: string) {
    const token = tokenOverride ?? state.auth?.token;
    if (!apiEnabled || !token) {
      const label = getPeriod(period).label;
      setPendingCheckoutPeriod(period);
      setLoginNotice(`请先登录账号，登录后将自动前往 Pro（${label}）收银台`);
      setShowLoginModal(true);
      return;
    }
    if (checkoutLoading) return;
    setCheckoutLoading(true);
    try {
      const res = await apiStripeCheckout(token, {
        plan: "pro",
        period,
      });
      window.location.href = res.url;
    } catch (e) {
      notify(e instanceof Error ? e.message : "发起支付失败，请稍后重试");
      setCheckoutLoading(false);
    }
  }

  function handleLogout() {
    const token = state.auth?.token;
    if (token) {
      void apiLogout(token).catch(() => {});
    }
    dispatch({ type: "setAuth", auth: null });
    dispatch({ type: "setPlan", plan: "free" });
    dispatch({ type: "setGenerate", count: 0, quotaOverride: null });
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
          upgrading={checkoutLoading}
          onEnterConsole={handleEnterConsole}
          onOpenLogin={handleOpenLogin}
          onLogout={handleLogout}
          onUpgrade={(period) => {
            void startCheckout(period ?? "quarterly");
          }}
          onQuickExplore={handleQuickExplore}
        />

        {showLoginModal && (
          <LoginView
            isModal={true}
            initialNotice={loginNotice}
            onClose={() => {
              setPendingCheckoutPeriod(null);
              setShowLoginModal(false);
            }}
            onSuccess={(token) => {
              setShowLoginModal(false);
              if (pendingCheckoutPeriod) {
                const nextPeriod = pendingCheckoutPeriod;
                setPendingCheckoutPeriod(null);
                notify("登录成功，正在为您跳转安全收银台…");
                void startCheckout(nextPeriod, token);
                return;
              }
              notify("登录成功！您可继续浏览官网或点击右上角「控制台」进入工作台");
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
    <CreditConfirmProvider onUpgrade={() => setShowUpgrade(true)}>
      <Layout
        page={page}
        onNavigate={setPage}
        onOpenStudioTool={(toolId) => {
          setGeneratePreset(toolId ? { tool: toolId } : {});
          setPage("generate");
        }}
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
    </CreditConfirmProvider>
  );
}
