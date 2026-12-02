/** 复盘页 / 设置页：我的号数据自动同步卡片（连接 → 一键/自动拉取 → 匹配回填与导入）。 */
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, LoaderCircle, RefreshCw } from "lucide-react";
import {
  apiMyNotes,
  apiMyNotesQr,
  apiMyNotesStatus,
  type CreatorNoteStats,
} from "../api/client";
import { getActiveProfile, useStore } from "../store/store";
import {
  hasTodayStatsIncreased,
  isAutoSyncedToday,
  matchCreatorNotes,
  toImportedNote,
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
  const profile = getActiveProfile(state);
  const token = state.auth?.token ?? "";
  const [syncState, setSyncState] = useState<SyncState>({ phase: "idle" });

  const runSync = useCallback(async (silent = false): Promise<SyncState> => {
    if (!token) {
      return { phase: "error", message: "请先登录账号后再连接小红书创作者中心" };
    }
    if (!silent) setSyncState({ phase: "syncing" });
    try {
      const resp = await apiMyNotes(token);
      if (!resp.connected) {
        const qr = await apiMyNotesQr(token);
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
        const shouldAdd = silent
          ? !isAutoSyncedToday(m.note.id, state.records)
          : hasTodayStatsIncreased(m.note.id, m.stats, state.records);
        if (!shouldAdd) continue;
        dispatch({ type: "addRecord", record: toPerformanceRecord(m.stats, m.note.id) as never });
        added += 1;
      }
      return { phase: "done", matched: matched.length, added, unmatched };
    } catch (e) {
      return { phase: "error", message: e instanceof Error ? e.message : "同步失败" };
    }
  }, [token, state.notes, state.records, dispatch]);

  const refreshQr = useCallback(async () => {
    if (!token) return;
    setSyncState({ phase: "syncing" });
    try {
      const qr = await apiMyNotesQr(token);
      if (!qr.qrCode) {
        // 说明服务端实际上已连接成功，直接同步
        setSyncState(await runSync(false));
        return;
      }
      setSyncState({ phase: "qr", qrCode: qr.qrCode });
    } catch (e) {
      setSyncState({ phase: "error", message: e instanceof Error ? e.message : "刷新二维码失败" });
    }
  }, [token, runSync]);

  // 已连接时：挂载后静默检查并拉取一次
  useEffect(() => {
    if (!token) return;
    runSync(true).then((result) => {
      if (result.phase === "done") {
        if (result.added > 0) notify(`已自动同步 ${result.added} 篇笔记的真实数据`);
        setSyncState(result);
      }
      // 未连接（qr）与错误：保留 idle，不打扰用户，点「立即同步」时再展示
    });
    // 仅在 token 变更或挂载时执行
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // 扫码连接中：用轻量 status 接口轮询（不刷新页面，避免二维码过期失效）
  useEffect(() => {
    if (syncState.phase !== "qr" || !token) return undefined;
    const timer = window.setInterval(async () => {
      const statusRes = await apiMyNotesStatus(token).catch(() => null);
      if (statusRes?.connected) {
        window.clearInterval(timer);
        notify("连接成功，开始同步数据");
        const result = await runSync(false);
        setSyncState(result);
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [syncState.phase, token, notify, runSync]);

  function importUnmatched(list: CreatorNoteStats[]) {
    if (list.length === 0) return;
    let importedCount = 0;
    for (const stats of list) {
      const targetId = `xhs-${stats.noteId}`;
      const exists = state.notes.some((n) => n.id === targetId);
      if (!exists) {
        dispatch({
          type: "addNote",
          note: toImportedNote(stats, profile.contentTrack, state.activeProfileId),
        });
      }
      if (hasTodayStatsIncreased(targetId, stats, state.records)) {
        dispatch({ type: "addRecord", record: toPerformanceRecord(stats, targetId) as never });
      }
      importedCount += 1;
    }
    if (syncState.phase === "done") {
      setSyncState({
        ...syncState,
        matched: syncState.matched + importedCount,
        added: syncState.added + importedCount,
        unmatched: [],
      });
    }
    notify(`已导入 ${importedCount} 篇小红书历史笔记及真实数据`);
  }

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
          onClick={async () => setSyncState(await runSync(false))}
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
        连接你的小红书号后，每次打开数据看板自动拉取创作者中心的真实数据（曝光/点赞/收藏/评论），按标题匹配回填。
      </p>

      {syncState.phase === "qr" && (
        <div className="xhs-login-panel mt16">
          <img
            src={syncState.qrCode}
            alt="小红书创作者中心登录二维码"
            style={{ width: 168, height: 168, objectFit: "contain", background: "#fff", padding: 6, borderRadius: 10, border: "1px solid var(--border)" }}
          />
          <div>
            <div className="strong">请使用小红书 App「扫一扫」连接创作者中心</div>
            <div className="muted mt8" style={{ fontSize: 12, lineHeight: 1.5 }}>
              仅用于读取你的笔记表现数据并自动回填；连接成功后自动检测并同步，无需重复扫码。
            </div>
            <div className="row mt10" style={{ gap: 8 }}>
              <button type="button" className="btn btn-xs btn-secondary" onClick={refreshQr}>
                <RefreshCw size={12} aria-hidden />
                刷新二维码
              </button>
              <button type="button" className="btn btn-xs btn-ghost" onClick={() => setSyncState({ phase: "idle" })}>
                暂不连接
              </button>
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
              {syncState.added === 0 && syncState.matched > 0 && "（当前为今日最新数据）"}
            </div>
          ) : syncState.unmatched.length === 0 ? (
            <div className="muted">连接成功，但创作者中心还没有已发布笔记数据。</div>
          ) : null}
          {syncState.unmatched.length > 0 && (
            <div className="mt10" style={{ background: "var(--surface-2)", padding: "10px 12px", borderRadius: 8, border: "1px solid var(--border)" }}>
              <div className="row-between" style={{ alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div className="strong" style={{ fontSize: 13 }}>
                  检测到创作者中心有 {syncState.unmatched.length} 篇历史笔记未关联到本站内容库：
                </div>
                <button
                  type="button"
                  className="btn btn-xs btn-primary"
                  onClick={() => importUnmatched(syncState.unmatched)}
                >
                  <Download size={12} aria-hidden />
                  一键导入全部到内容库并同步数据
                </button>
              </div>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12, color: "var(--text-3)" }}>
                {syncState.unmatched.slice(0, 5).map((u) => (
                  <li key={u.noteId}>
                    {u.title}（曝光/观看 {u.views} · 赞 {u.likes} · 藏 {u.favorites}）
                  </li>
                ))}
              </ul>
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

/** 数据看板顶部同步状态条：未连接引导去设置；已连接展示状态并支持一键刷新同步。 */
export function ReviewSyncBanner({
  notify,
  onNavigate,
}: {
  notify: (msg: string) => void;
  onNavigate: (page: "settings") => void;
}) {
  const { state, dispatch } = useStore();
  const profile = getActiveProfile(state);
  const token = state.auth?.token ?? "";
  const [status, setStatus] = useState<"checking" | "connected" | "disconnected">("checking");
  const [syncing, setSyncing] = useState(false);
  const [lastSummary, setLastSummary] = useState<string>("");

  const performSync = useCallback(async (silent: boolean) => {
    if (!token) return;
    if (!silent) setSyncing(true);
    try {
      const resp = await apiMyNotes(token);
      if (!resp.connected) {
        setStatus("disconnected");
        return;
      }
      setStatus("connected");
      if (!resp.notes.length) {
        setLastSummary("已连接小红书创作者中心，暂未发现已发布笔记");
        return;
      }
      const { matched, unmatched } = matchCreatorNotes(state.notes, resp.notes);
      let added = 0;
      for (const m of matched) {
        const shouldAdd = silent
          ? !isAutoSyncedToday(m.note.id, state.records)
          : hasTodayStatsIncreased(m.note.id, m.stats, state.records);
        if (!shouldAdd) continue;
        dispatch({ type: "addRecord", record: toPerformanceRecord(m.stats, m.note.id) as never });
        added += 1;
      }
      // 自动同步期间若有未匹配的新笔记且用户手动点击刷新，也直接提示可导入或保持清晰反馈
      if (!silent && unmatched.length > 0 && matched.length === 0) {
        for (const stats of unmatched) {
          const targetId = `xhs-${stats.noteId}`;
          if (!state.notes.some((n) => n.id === targetId)) {
            dispatch({
              type: "addNote",
              note: toImportedNote(stats, profile.contentTrack, state.activeProfileId),
            });
          }
          if (hasTodayStatsIncreased(targetId, stats, state.records)) {
            dispatch({ type: "addRecord", record: toPerformanceRecord(stats, targetId) as never });
            added += 1;
          }
        }
      }
      const msg = added > 0
        ? `已同步 ${added} 条最新笔记数据`
        : `已连接小红书创作者中心 · 已扫描 ${resp.notes.length} 篇笔记（均为最新）`;
      setLastSummary(msg);
      if (added > 0 || !silent) notify(msg);
    } catch (e) {
      if (!silent) notify(e instanceof Error ? e.message : "同步失败");
    } finally {
      if (!silent) setSyncing(false);
    }
  }, [token, state.notes, state.records, state.activeProfileId, profile.contentTrack, dispatch, notify]);

  useEffect(() => {
    if (!token) {
      setStatus("disconnected");
      return;
    }
    apiMyNotesStatus(token)
      .then((r) => {
        if (r.connected) {
          setStatus("connected");
          performSync(true);
        } else {
          setStatus("disconnected");
        }
      })
      .catch(() => setStatus("disconnected"));
    // 仅在 token 变更或挂载时检查一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (status === "checking") return null;

  if (status === "disconnected") {
    return (
      <div className="card card-pad mb16" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <span style={{ fontSize: 13 }}>
          💡 连接你的小红书号后，这里的复盘与看板数据会<b>自动同步</b>，不用手动填写。
        </span>
        <button className="btn btn-sm btn-primary" onClick={() => onNavigate("settings")}>
          去账号设置扫码连接
        </button>
      </div>
    );
  }

  return (
    <div className="card card-pad mb16" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
      <div className="row" style={{ gap: 8, alignItems: "center" }}>
        <CheckCircle2 size={15} style={{ color: "var(--success)", flexShrink: 0 }} aria-hidden />
        <span style={{ fontSize: 13 }}>
          {lastSummary || "已连接小红书创作者中心 · 数据自动同步已开启"}
        </span>
      </div>
      <button
        className="btn btn-sm btn-secondary"
        onClick={() => performSync(false)}
        disabled={syncing}
      >
        {syncing ? (
          <>
            <LoaderCircle size={13} className="ranking-spinner" aria-hidden />
            同步中…
          </>
        ) : (
          <>
            <RefreshCw size={13} aria-hidden />
            立即刷新同步
          </>
        )}
      </button>
    </div>
  );
}
