import { useEffect, useState } from "react";
import { apiEnabled, apiMe } from "./api/client";
import { useStore } from "./store/store";
import { Layout } from "./ui/Layout";
import type { Page } from "./ui/ui";
import { UpgradeModal } from "./ui/UpgradeModal";
import { LoginView } from "./ui/LoginView";
import { Dashboard } from "./ui/Dashboard";
import { AIStudioPage, type StudioPreset } from "./ui/studio/AIStudioPage";
import { HotPostsPage } from "./ui/HotPostsPage";
import { CasePage } from "./ui/CasePage";
import { TeamPage } from "./ui/TeamPage";
import { LibraryPage } from "./ui/LibraryPage";
import { PublishPage } from "./ui/PublishPage";
import { ReviewPage } from "./ui/ReviewPage";
import { SettingsPage } from "./ui/SettingsPage";

export function App() {
  const { state, dispatch } = useStore();
  const [page, setPage] = useState<Page>("dashboard");
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [toast, setToast] = useState("");
  const [generatePreset, setGeneratePreset] = useState<StudioPreset | null>(null);
  const [reviewNoteId, setReviewNoteId] = useState<string | null>(null);
  // 发布中心「去编辑补图」/ 工作台「最近内容」：跳到内容库并自动打开该笔记的编辑弹窗
  const [libraryFocus, setLibraryFocus] = useState<{ id: string; tab: "content" | "cover" | "layout"; nonce: number } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Android 硬件返回键与侧滑手势适配：优先关闭弹窗或返回首页
  useEffect(() => {
    function handleBackButton(e: Event) {
      if (showUpgrade) {
        e.preventDefault();
        setShowUpgrade(false);
      } else if (page !== "dashboard") {
        e.preventDefault();
        setPage("dashboard");
      }
    }
    document.addEventListener("backbutton", handleBackButton);
    return () => {
      document.removeEventListener("backbutton", handleBackButton);
    };
  }, [showUpgrade, page]);

  // 云端模式：登录后从服务端同步套餐与额度
  useEffect(() => {
    if (!apiEnabled || !state.auth) return;
    apiMe(state.auth.token)
      .then(({ user }) => {
        dispatch({ type: "setPlan", plan: user.plan });
        dispatch({ type: "setGenerate", count: user.generateCount });
        dispatch({
          type: "setUserMeta",
          models: user.models,
          defaultModel: user.defaultModel,
          canChooseModel: user.canChooseModel,
        });
      })
      .catch(() => {
        dispatch({ type: "setAuth", auth: null });
      });
  }, [apiEnabled, state.auth?.token]);

  const notify = (msg: string) => setToast(msg);

  if (apiEnabled && !state.auth) {
    return <LoginView />;
  }

  return (
    <>
      <Layout
        page={page}
        onNavigate={setPage}
        plan={state.plan}
        onUpgrade={() => setShowUpgrade(true)}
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
          />
        )}
        {page === "cases" && (
          <CasePage
            onNavigate={setPage}
            notify={notify}
            onSelectCaseForGenerate={(caseId, topic) => {
              setGeneratePreset({ tool: "writer", input: { caseId, topic } });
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
            presetNoteId={reviewNoteId ?? undefined}
            onGenerate={(p) => {
              setGeneratePreset({ tool: "writer", input: { goal: p.goal, caseId: p.caseId } });
              setPage("generate");
            }}
          />
        )}
        {page === "settings" && <SettingsPage notify={notify} />}
      </Layout>

      {showUpgrade && (
        <UpgradeModal
          current={state.plan}
          onClose={() => setShowUpgrade(false)}
          notify={notify}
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
