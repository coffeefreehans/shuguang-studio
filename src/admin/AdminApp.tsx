/**
 * 运营管理后台（独立入口 /admin，与用户端分开构建）。
 * 布局：顶栏 + 概览 / 采集 / 用户管理三个区块。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  LayoutDashboard,
  LogOut,
  QrCode,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { PasswordInput } from "../ui/PasswordInput";
import {
  apiAdminCheckAllModelApis,
  apiAdminCheckModelApi,
  apiAdminCreateModelApi,
  apiAdminDeleteModelApi,
  apiAdminListModelApis,
  apiAdminLogin,
  apiAdminUpdateModelApi,
  type AdminModelApi,
  apiAdminSetPlan,
  apiAdminSetQuota,
  apiAdminStats,
  apiAdminSyncHotPosts,
  apiAdminUsers,
  apiAdminXhsLoginQr,
  apiAdminXhsStatus,
  type AdminUserRow,
  type XhsLoginStatus,
} from "../api/client";
import { PLAN_LABELS, type Plan } from "../domain/types";
import { StatCard } from "../ui/ui";

const TOKEN_KEY = "rednote-admin-token";

interface Stats {
  users: number;
  paidUsers: number;
  orders: number;
  revenue: number;
  revenueUsd?: number;
  revenueCny?: number;
}

function fmtRevenue(s: Stats | null): string {
  if (!s) return "—";
  const usd = s.revenueUsd ?? 0;
  const cny = s.revenueCny ?? 0;
  const parts: string[] = [];
  if (usd > 0 || cny === 0) {
    parts.push(`$${(usd / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  }
  if (cny > 0) {
    parts.push(`¥${(cny / 100).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  }
  return parts.join(" + ");
}

function fmtDate(ts: number | null): string {
  if (!ts) return "—";
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function AdminApp() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [xhsStatus, setXhsStatus] = useState<XhsLoginStatus | null>(null);
  const [xhsLoading, setXhsLoading] = useState(false);
  const [qrCode, setQrCode] = useState("");
  const [qrLoading, setQrLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [search, setSearch] = useState("");
  const [quotaDraft, setQuotaDraft] = useState<Record<number, string>>({});
  const [modelApis, setModelApis] = useState<AdminModelApi[]>([]);
  const [modelForm, setModelForm] = useState({ name: "", baseUrl: "", apiKey: "", models: "" });
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const [checkingAll, setCheckingAll] = useState(false);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  const load = useCallback(async (t: string) => {
    setLoading(true);
    setXhsLoading(true);

    // 采集状态检测需要启动/访问浏览器，独立异步加载，绝不阻塞概览与用户列表
    apiAdminXhsStatus(t)
      .then((xhs) => setXhsStatus(xhs))
      .catch((e) => {
        if (e instanceof Error && (e as Error & { status?: number }).status === 401) return;
        setXhsStatus((prev) =>
          prev ?? {
            loggedIn: false,
            browserReady: false,
            message: e instanceof Error ? e.message : "采集状态检测失败",
          },
        );
      })
      .finally(() => setXhsLoading(false));

    try {
      const [s, u, mp] = await Promise.all([
        apiAdminStats(t),
        apiAdminUsers(t),
        apiAdminListModelApis(t).catch(() => ({ apis: [] as AdminModelApi[] })),
      ]);
      setStats(s);
      setUsers(u.users);
      setModelApis(mp.apis);
      setError("");
    } catch (e) {
      if (e instanceof Error && (e as Error & { status?: number }).status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        setToken("");
      }
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) load(token);
  }, [token, load]);

  // 扫码后自动检测登录结果
  useEffect(() => {
    if (!token || !qrCode) return undefined;
    const timer = window.setInterval(async () => {
      const status = await apiAdminXhsStatus(token).catch(() => null);
      if (!status) return;
      setXhsStatus(status);
      if (status.loggedIn) {
        setQrCode("");
        notify("采集账号登录成功");
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [token, qrCode, notify]);

  async function login() {
    setError("");
    try {
      const res = await apiAdminLogin(password);
      localStorage.setItem(TOKEN_KEY, res.token);
      setToken(res.token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "登录失败");
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setStats(null);
    setUsers([]);
  }

  async function showLoginQr() {
    setError("");
    setQrLoading(true);
    try {
      const result = await apiAdminXhsLoginQr(token);
      setQrCode(result.qrCode);
      if (result.loggedIn) {
        setXhsStatus({ loggedIn: true, browserReady: true, message: "采集账号已登录" });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "二维码加载失败");
    } finally {
      setQrLoading(false);
    }
  }

  async function syncRanking() {
    setError("");
    setSyncMessage("");
    setSyncing(true);
    try {
      const result = await apiAdminSyncHotPosts(token);
      setSyncMessage(`同步完成：${result.categoryCount} 个分类，共 ${result.itemCount} 条记录`);
      notify("排行榜同步完成");
    } catch (e) {
      setError(e instanceof Error ? e.message : "排行榜同步失败");
    } finally {
      setSyncing(false);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.email.toLowerCase().includes(q));
  }, [users, search]);

  if (!token) {
    return (
      <div className="admin-login-wrap">
        <div className="card card-pad admin-login-card">
          <div className="row" style={{ gap: 12, alignItems: "center" }}>
            <div className="brand-mark" style={{ width: 44, height: 44, fontSize: 22 }}>管</div>
            <div>
              <div className="strong" style={{ fontSize: 17 }}>运营管理后台</div>
              <div className="muted" style={{ fontSize: 13 }}>Shuguang Studio Admin</div>
            </div>
          </div>
          <div className="field mt16">
            <label htmlFor="admin-password">管理密码</label>
            <PasswordInput
              id="admin-password"
              value={password}
              autoFocus
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && login()}
            />
          </div>
          {error && (
            <div className="strong mt8" style={{ color: "var(--danger)" }} role="alert">
              {error}
            </div>
          )}
          <button className="btn btn-primary btn-block mt12" onClick={login}>
            进入后台
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="row" style={{ gap: 10, alignItems: "center" }}>
          <div className="brand-mark" style={{ width: 32, height: 32, fontSize: 15 }}>管</div>
          <span className="strong">薯光 · 运营后台</span>
          <span className="badge">内部系统</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-sm" onClick={() => load(token)} disabled={loading}>
            <RefreshCw size={14} aria-hidden />
            刷新
          </button>
          <button className="btn btn-sm" onClick={logout}>
            <LogOut size={14} aria-hidden />
            退出
          </button>
        </div>
      </header>

      <main className="admin-main">
        {error && (
          <div className="admin-alert" role="alert">
            <AlertCircle size={16} aria-hidden />
            {error}
          </div>
        )}

        <section>
          <h2 className="admin-section-title">
            <LayoutDashboard size={16} aria-hidden />
            经营概览
          </h2>
          <div className="grid grid-4">
            <StatCard label="注册用户" value={stats?.users ?? "—"} />
            <StatCard label="付费用户" value={stats?.paidUsers ?? "—"} />
            <StatCard label="订单数" value={stats?.orders ?? "—"} />
            <StatCard label="累计收入" value={fmtRevenue(stats)} />
          </div>
        </section>

        <section>
          <h2 className="admin-section-title">
            <Database size={16} aria-hidden />
            排行榜采集
          </h2>
          <div className="card card-pad">
            <div className="row-between wrap" style={{ gap: 12 }}>
              <div className="row" style={{ gap: 10, alignItems: "center" }}>
                <span
                  className={`admin-status-pill ${xhsStatus?.loggedIn ? "ok" : "off"}`}
                >
                  {xhsStatus?.loggedIn ? <CheckCircle2 size={14} aria-hidden /> : <AlertCircle size={14} aria-hidden />}
                  {xhsLoading && !xhsStatus
                    ? "正在检测采集状态…"
                    : xhsStatus?.loggedIn
                      ? "已登录 · 搜索采集（指标最全）"
                      : "游客模式 · 免登录采集中"}
                </span>
                <span className="muted" style={{ fontSize: 12 }}>
                  未登录也会自动同步出数；扫码后自动升级为更全的搜索采集（含收藏/评论）
                </span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {!xhsStatus?.loggedIn && (
                  <button className="btn" onClick={showLoginQr} disabled={qrLoading || xhsStatus?.browserReady === false}>
                    <QrCode size={16} aria-hidden />
                    {qrLoading ? "正在打开" : "扫码升级采集（可选）"}
                  </button>
                )}
                <button className="btn btn-primary" onClick={syncRanking} disabled={syncing}>
                  <Database size={16} aria-hidden />
                  {syncing ? "正在采集…" : "立即同步"}
                </button>
              </div>
            </div>

            {qrCode && (
              <div className="xhs-login-panel mt16">
                <img src={qrCode} alt="小红书登录二维码" />
                <div>
                  <div className="strong">使用小红书 App 扫码</div>
                  <div className="muted mt8" style={{ fontSize: 12 }}>
                    页面每 3 秒自动检测登录结果；二维码过期后重新点击「扫码登录」。
                  </div>
                </div>
              </div>
            )}

            {syncMessage && (
              <div className="strong mt12" style={{ color: "var(--success)", fontSize: 13 }}>
                {syncMessage}
              </div>
            )}
          </div>
        </section>


        <section>
          <h2 className="admin-section-title">
            <Database size={16} aria-hidden />
            官方模型 API 池
          </h2>
          <div className="card card-pad">
            <div className="row-between wrap" style={{ gap: 12 }}>
              <span className="muted" style={{ fontSize: 12 }}>
                套餐用户的「官方模型」走这些接口（OpenAI Chat Completions 协议）。自动健康检测，调用失败自动切换下一个。
              </span>
              <button
                className="btn btn-sm"
                disabled={checkingAll}
                onClick={async () => {
                  setCheckingAll(true);
                  try {
                    await apiAdminCheckAllModelApis(token);
                    await load(token);
                    notify("全部接口检测完成");
                  } finally {
                    setCheckingAll(false);
                  }
                }}
              >
                {checkingAll ? "检测中…" : "一键检测全部"}
              </button>
            </div>

            {modelApis.length > 0 && (
              <div className="mt12" style={{ overflowX: "auto" }}>
                <table className="table" style={{ width: "100%", fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th>名称</th><th>接口地址</th><th>Key</th><th>模型</th><th>状态</th><th>启用</th><th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modelApis.map((a) => (
                      <tr key={a.id}>
                        <td>{a.name}</td>
                        <td style={{ maxWidth: 220, wordBreak: "break-all" }}>{a.baseUrl}</td>
                        <td>{a.apiKey || "—"}</td>
                        <td style={{ maxWidth: 180, wordBreak: "break-all" }}>{a.models.join(", ")}</td>
                        <td>
                          <span className={`badge ${a.status === "ok" ? "badge-green" : a.status === "fail" ? "badge-red" : ""}`}>
                            {a.status === "ok" ? "正常" : a.status === "fail" ? `故障(${a.failCount})` : "未检测"}
                          </span>
                        </td>
                        <td>{a.enabled ? "是" : "否"}</td>
                        <td>
                          <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                            <button
                              className="btn btn-sm"
                              disabled={checkingId === a.id}
                              onClick={async () => {
                                setCheckingId(a.id);
                                try {
                                  const r = await apiAdminCheckModelApi(token, a.id);
                                  setModelApis((prev) => prev.map((x) => (x.id === a.id ? { ...r.api, apiKey: r.api.apiKey } : x)));
                                  notify(`「${a.name}」${r.api.status === "ok" ? "可用" : "不可用"}`);
                                } finally {
                                  setCheckingId(null);
                                }
                              }}
                            >
                              {checkingId === a.id ? "检测中" : "检测"}
                            </button>
                            <button
                              className="btn btn-sm"
                              onClick={async () => {
                                const r = await apiAdminUpdateModelApi(token, a.id, { enabled: !a.enabled });
                                setModelApis((prev) => prev.map((x) => (x.id === a.id ? { ...r.api } : x)));
                              }}
                            >
                              {a.enabled ? "停用" : "启用"}
                            </button>
                            <button
                              className="btn btn-sm btn-danger"
                              onClick={async () => {
                                await apiAdminDeleteModelApi(token, a.id);
                                setModelApis((prev) => prev.filter((x) => x.id !== a.id));
                              }}
                            >
                              删除
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="row wrap mt12" style={{ gap: 8, alignItems: "flex-end" }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="mp-name">名称</label>
                <input id="mp-name" className="input" style={{ width: 120 }} value={modelForm.name}
                  onChange={(e) => setModelForm({ ...modelForm, name: e.target.value })} placeholder="如 DeepSeek" />
              </div>
              <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 200 }}>
                <label htmlFor="mp-base">接口地址</label>
                <input id="mp-base" className="input" style={{ width: "100%" }} value={modelForm.baseUrl}
                  onChange={(e) => setModelForm({ ...modelForm, baseUrl: e.target.value })} placeholder="https://api.deepseek.com/v1" />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="mp-key">API Key</label>
                <input id="mp-key" className="input" style={{ width: 180 }} value={modelForm.apiKey}
                  onChange={(e) => setModelForm({ ...modelForm, apiKey: e.target.value })} placeholder="sk-…" />
              </div>
              <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 180 }}>
                <label htmlFor="mp-models">模型列表（逗号分隔）</label>
                <input id="mp-models" className="input" style={{ width: "100%" }} value={modelForm.models}
                  onChange={(e) => setModelForm({ ...modelForm, models: e.target.value })} placeholder="deepseek-chat, deepseek-reasoner" />
              </div>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  if (!modelForm.name || !modelForm.baseUrl || !modelForm.models) {
                    notify("请填写名称、接口地址和模型列表");
                    return;
                  }
                  const r = await apiAdminCreateModelApi(token, {
                    name: modelForm.name,
                    baseUrl: modelForm.baseUrl,
                    apiKey: modelForm.apiKey,
                    models: modelForm.models.split(",").map((s) => s.trim()).filter(Boolean),
                  });
                  setModelApis((prev) => [...prev, { ...r.api }]);
                  setModelForm({ name: "", baseUrl: "", apiKey: "", models: "" });
                  const checked = await apiAdminCheckModelApi(token, r.api.id).catch(() => null);
                  if (checked) setModelApis((prev) => prev.map((x) => (x.id === r.api.id ? { ...checked.api } : x)));
                  notify("接口已加入模型池并完成首次检测");
                }}
              >
                添加接口
              </button>
            </div>
          </div>
        </section>

        <section>
          <h2 className="admin-section-title">
            <Users size={16} aria-hidden />
            用户管理（{users.length}）
          </h2>
          <div className="card card-pad">
            <div className="row-between wrap" style={{ marginBottom: 12 }}>
              <div className="admin-search">
                <Search size={15} aria-hidden />
                <input
                  className="input"
                  placeholder="搜索邮箱…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <span className="muted" style={{ fontSize: 12 }}>
                显示 {filteredUsers.length} / {users.length} 条
              </span>
            </div>
            {loading && users.length === 0 ? (
              <div className="empty">
                <Users size={24} className="empty-icon" aria-hidden />
                <div className="strong">正在加载用户列表…</div>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="empty">
                <Users size={24} className="empty-icon" aria-hidden />
                <div className="strong">暂无匹配用户</div>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table admin-user-table">
                  <thead>
                    <tr>
                      <th>邮箱</th>
                      <th>套餐</th>
                      <th>已用 / 总额度</th>
                      <th>订阅到期</th>
                      <th>注册时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="admin-email">{u.email}</td>
                        <td>
                          <select
                            className="select admin-inline-select"
                            value={u.plan}
                            onChange={async (e) => {
                              const nextPlan = e.target.value as Plan;
                              try {
                                await apiAdminSetPlan(token, u.id, nextPlan);
                                notify(`已将 ${u.email} 套餐改为 ${PLAN_LABELS[nextPlan]}`);
                                load(token);
                              } catch (err) {
                                setError(err instanceof Error ? err.message : "修改套餐失败");
                              }
                            }}
                          >
                            {(Object.keys(PLAN_LABELS) as Plan[]).map((p) => (
                              <option key={p} value={p}>
                                {PLAN_LABELS[p]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                            <span className="admin-quota-used" title={`剩余 ${u.remaining} 积分`}>
                              {u.generateCount} / {u.quota}
                            </span>
                            {u.quotaOverride !== null && (
                              <span className="badge badge-blue" style={{ fontSize: 11 }}>
                                自定义
                              </span>
                            )}
                            <input
                              className="input admin-inline-select"
                              style={{ width: 88 }}
                              inputMode="numeric"
                              placeholder="总额度"
                              value={quotaDraft[u.id] ?? ""}
                              onChange={(e) =>
                                setQuotaDraft((d) => ({ ...d, [u.id]: e.target.value.replace(/\D/g, "") }))
                              }
                            />
                            <button
                              className="btn btn-sm"
                              disabled={quotaDraft[u.id] === undefined || quotaDraft[u.id] === ""}
                              onClick={async () => {
                                const nextQuota = Number(quotaDraft[u.id]);
                                try {
                                  await apiAdminSetQuota(token, u.id, { quota: nextQuota });
                                  setQuotaDraft((d) => ({ ...d, [u.id]: "" }));
                                  notify(`已将 ${u.email} 总额度设为 ${nextQuota}`);
                                  load(token);
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : "设置额度失败");
                                }
                              }}
                            >
                              设置
                            </button>
                            {u.quotaOverride !== null && (
                              <button
                                className="btn btn-sm"
                                title="恢复套餐默认额度"
                                onClick={async () => {
                                  try {
                                    await apiAdminSetQuota(token, u.id, { quota: null });
                                    notify(`已恢复 ${u.email} 套餐默认额度`);
                                    load(token);
                                  } catch (err) {
                                    setError(err instanceof Error ? err.message : "恢复默认额度失败");
                                  }
                                }}
                              >
                                恢复默认
                              </button>
                            )}
                          </div>
                        </td>
                        <td>{fmtDate(u.subscriptionExpiresAt)}</td>
                        <td>{fmtDate(u.createdAt)}</td>
                        <td>
                          <button
                            className="btn btn-sm"
                            onClick={async () => {
                              try {
                                await apiAdminSetQuota(token, u.id, { used: 0 });
                                notify(`已重置 ${u.email} 的已用额度`);
                                load(token);
                              } catch (err) {
                                setError(err instanceof Error ? err.message : "重置用量失败");
                              }
                            }}
                          >
                            重置用量
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
