/** 复盘页：我的号数据自动同步卡片（连接 → 一键/自动拉取 → 匹配回填）。 */
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, LoaderCircle, RefreshCw } from "lucide-react";
import {
  apiMyNotes,
  apiMyNotesQr,
  type CreatorNoteStats,
} from "../api/client";
import { useStore } from "../store/store";
import {
  isAutoSyncedToday,
  matchCreatorNotes,
  toPerformanceRecord,
} from "../domain/xhs/autoSync";

type SyncState =
  | { phase: "idle" }
  | { phase: "syncing" }
  | { phase: "qr"; qrCode: string }
  | { phase: "done"; matched: number; added: number; unmatched: CreatorNoteStats[] }
  | { phase: "error"; message: string };

export function AccountSyncCard({ notify }: { notify: (msg: string) => void }) {
  const { state, dispatch } = useStore();
  const token = state.auth?.token ?? "";
  const [syncState, setSyncState] = useState<SyncState>({ phase: "idle" });

  const runSync = useCallback(async (silent = false): Promise<SyncState> => {
    if (!silent) setSyncState({ phase: "syncing" });
    try {
      const resp = await apiMyNotes(token);
      if (!resp.connected) {
        const qr = await apiMyNotesQr(token).catch(() => ({ qrCode: "" }));
        return qr.qrCode
          ? { phase: "qr", qrCode: qr.qrCode }
          : { phase: "error", message: "获取登录二维码失败，请稍后重试" };
      }
      if (resp.notes.length === 0) {
        return { phase: "done", matched: 0, added: 0, unmatched: [] };
      }
      const { matched, unmatched } = matchCreatorNotes(state.notes, resp.notes);
      let added = 0;
      for (const m of matched) {
        if (isAutoSyncedToday(m.note.id, state.records)) continue;
        dispatch({ type: "addRecord", record: toPerformanceRecord(m.stats, m.note.id) as never });
        added += 1;
      }
      return { phase: "done", matched: matched.length, added, unmatched };
    } catch (e) {
      return { phase: "error", message: e instanceof Error ? e.message : "同步失败" };
    }
  }, [token, state.notes, state.records, dispatch]);

  // 已连接时：每次打开复盘页静默自动同步（真正的监听体验，不闪加载态）
  useEffect(() => {
    if (!token) return;
    runSync(true).then((result) => {
      if (result.phase === "done") {
        if (result.added > 0) notify(`已自动同步 ${result.added} 篇笔记的真实数据`);
        setSyncState(result);
      }
      // 未连接（qr）与错误：保留 idle，不打扰用户，点「立即同步」时再展示
    });
    // 仅挂载时执行一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // 扫码连接中：轮询检测
  useEffect(() => {
    if (syncState.phase !== "qr") return undefined;
    const timer = window.setInterval(async () => {
      const resp = await apiMyNotes(token).catch(() => null);
      if (resp?.connected) {
        window.clearInterval(timer);
        notify("连接成功，开始同步数据");
        const result = await runSync();
        setSyncState(result);
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [syncState.phase, token, notify, runSync]);

  return (
    <div className="card card-pad">
      <div className="row-between" style={{ gap: 8 }}>
        <h2 className="card-title mb0">
          <RefreshCw size={15} aria-hidden style={{ verticalAlign: -2, marginRight: 6 }} />
          数据自动同步
        </h2>
        <button
          className="btn btn-sm btn-primary"
          style={{ flexShrink: 0 }}
          onClick={async () => setSyncState(await runSync())}
          disabled={syncState.phase === "syncing"}
        >
          {syncState.phase === "syncing" ? (
            <>
              <LoaderCircle size={14} className="ranking-spinner" aria-hidden />
              同步中…
            </>
          ) : (
            "立即同步"
          )}
        </button>
      </div>
      <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
        连接你的小红书号后，每次打开复盘页自动拉取创作者中心的真实数据（曝光/点赞/收藏/评论），按标题匹配回填。
      </p>

      {syncState.phase === "qr" && (
        <div className="xhs-login-panel mt16">
          <img src={syncState.qrCode} alt="小红书创作者中心登录二维码" />
          <div>
            <div className="strong">用小红书 App 扫码连接你的账号</div>
            <div className="muted mt8" style={{ fontSize: 12 }}>
              只连接一次；扫码后页面自动检测并开始同步。数据只写入你自己的复盘。
            </div>
          </div>
        </div>
      )}

      {syncState.phase === "done" && (
        <div className="mt12" style={{ fontSize: 13 }}>
          {syncState.matched > 0 ? (
            <div className="row" style={{ gap: 6, color: "var(--success)" }}>
              <CheckCircle2 size={15} aria-hidden />
              同步完成：匹配 {syncState.matched} 篇，本次新增 {syncState.added} 条记录
              {syncState.added === 0 && syncState.matched > 0 && "（今日已同步过）"}
            </div>
          ) : (
            <div className="muted">连接成功，但创作者中心还没有笔记数据。</div>
          )}
          {syncState.unmatched.length > 0 && (
            <div className="mt8">
              <div className="strong">未匹配到内容库（{syncState.unmatched.length} 篇）：</div>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 12, color: "var(--text-3)" }}>
                {syncState.unmatched.slice(0, 5).map((u) => (
                  <li key={u.noteId}>{u.title}</li>
                ))}
              </ul>
              <div className="muted mt4" style={{ fontSize: 12 }}>
                这些笔记不是本站生成，或发布时标题有改动；在内容库中把标题改成一致即可自动匹配。
              </div>
            </div>
          )}
        </div>
      )}

      {syncState.phase === "error" && (
        <div className="mt12" style={{ fontSize: 13, color: "var(--danger)" }} role="alert">
          {syncState.message}
        </div>
      )}
    </div>
  );
}


/** 复盘页轻量提示：未连接引导去设置；已连接静默同步并提示。 */
export function ReviewSyncBanner({
  notify,
  onNavigate,
}: {
  notify: (msg: string) => void;
  onNavigate: (page: "settings") => void;
}) {
  const { state, dispatch } = useStore();
  const token = state.auth?.token ?? "";
  const [status, setStatus] = useState<"checking" | "connected" | "disconnected">("checking");

  useEffect(() => {
    if (!token) return;
    apiMyNotes(token)
      .then((r) => setStatus(r.connected ? "connected" : "disconnected"))
      .catch(() => setStatus("disconnected"));
  }, [token]);

  // 已连接：静默同步（有新数据 toast）
  useEffect(() => {
    if (status !== "connected" || !token) return;
    (async () => {
      try {
        const resp = await apiMyNotes(token);
        if (!resp.notes.length) return;
        const { matched } = matchCreatorNotes(state.notes, resp.notes);
        let added = 0;
        for (const m of matched) {
          if (isAutoSyncedToday(m.note.id, state.records)) continue;
          dispatch({ type: "addRecord", record: toPerformanceRecord(m.stats, m.note.id) as never });
          added += 1;
        }
        if (added > 0) notify(`已自动同步 ${added} 篇笔记的真实数据`);
      } catch {
        // 静默失败不打扰
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, token]);

  if (status === "checking") return null;

  if (status === "disconnected") {
    return (
      <div className="card card-pad" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 13 }}>
          💡 连接你的小红书号后，这里的复盘数据会<b>自动同步</b>，不用手动填写。
        </span>
        <button className="btn btn-sm" onClick={() => onNavigate("settings")}>
          去账号设置连接
        </button>
      </div>
    );
  }
  return null;
}
