import type { GeneratedNote } from "../domain/generator";
import type { CaseTemplate } from "../domain/case";
import type { AccountProfile, ContentGoal, Plan } from "../domain/types";
import type {
  HotPostRanking,
  RankingPeriod,
} from "../domain/hotposts";
import type { ToolId } from "../domain/xhs/registry";

/** API 地址：同源固定 /api（分离部署由构建期 VITE_API_BASE 决定）；不对用户暴露可配置入口。 */
export function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE || "/api").trim().replace(/\/+$/, "");
}

// 始终启用 API：同源部署用相对路径 /api（后端托管前端），分离部署用 VITE_API_BASE 指定绝对地址。
export const apiEnabled = true;

export interface ApiUser {
  email: string;
  plan: Plan;
  generateCount: number;
  quota: number;
  quotaOverride?: number | null;
  remaining: number;
  subscription: { plan: Plan; expiresAt: number } | null;
  models: string[];
  defaultModel: string;
  canChooseModel: boolean;
}

export interface AdminUserRow {
  id: number;
  email: string;
  plan: Plan;
  generateCount: number;
  quota: number;
  remaining: number;
  quotaOverride: number | null;
  createdAt: number;
  subscriptionExpiresAt: number | null;
}

/** 小红书采集账号状态。 */
export interface XhsLoginStatus {
  /** 当前持久化会话是否已登录。 */
  loggedIn: boolean;
  /** 内置浏览器是否可用。 */
  browserReady: boolean;
  /** 当前状态说明。 */
  message: string;
}

/** 小红书扫码登录响应。 */
export interface XhsLoginQrCode {
  /** 当前是否已经登录。 */
  loggedIn: boolean;
  /** 二维码 PNG 的 Data URL。 */
  qrCode: string;
}

/** 一次热门榜同步结果。 */
export interface HotPostSyncResult {
  /** 保存的笔记分类记录数。 */
  itemCount: number;
  /** 完成采集的分类数。 */
  categoryCount: number;
  /** 采集完成时间。 */
  finishedAt: number;
}

interface RequestOpts {
  method?: "GET" | "POST" | "DELETE";
  token?: string;
  body?: unknown;
}

async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const base = getApiBase();
  const res = await fetch(`${base}${path}`, {
    method: opts.method ?? "POST",
    headers: {
      "Content-Type": "application/json",
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof data.error === "string" ? data.error : `请求失败 (${res.status})`;
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export function apiRegister(
  email: string,
  password: string,
  confirmPassword: string,
  code: string,
): Promise<{ token: string; user: ApiUser }> {
  return request("/auth/register", { body: { email, password, confirmPassword, code } });
}

export function apiLogin(
  email: string,
  password: string,
): Promise<{ token: string; user: ApiUser }> {
  return request("/auth/login", { body: { email, password } });
}

export function apiSendCode(
  email: string,
  type: "reset" | "register" = "reset",
): Promise<{ ok: boolean; code?: string; provider?: string; message: string }> {
  return request("/auth/send-code", { body: { email, type } });
}

export function apiForgotPassword(
  email: string,
): Promise<{ ok: boolean; token?: string; message: string }> {
  return request("/auth/forgot-password", { body: { email } });
}

export function apiResetPassword(
  credentials: { token?: string; email?: string; code?: string } | string,
  newPassword: string,
): Promise<{ ok: boolean; message: string; token?: string; user?: ApiUser }> {
  const body =
    typeof credentials === "string"
      ? { token: credentials, newPassword }
      : { ...credentials, newPassword };
  return request("/auth/reset-password", { body });
}

export function apiLogout(token: string): Promise<{ ok: boolean }> {
  return request("/auth/logout", { token });
}

export function apiMe(token: string): Promise<{ user: ApiUser }> {
  return request("/me", { method: "GET", token });
}

// ---- 用户数据云端持久化与多端同步 ----

export function apiPullUserData(token: string): Promise<{
  data: {
    profiles: AccountProfile[];
    notes: any[];
    packages: Record<string, any>;
    records: any[];
  };
}> {
  return request("/user/sync", { method: "GET", token });
}

export function apiPushUserData(
  token: string,
  data: {
    profiles?: AccountProfile[];
    notes?: any[];
    packages?: Record<string, any>;
    records?: any[];
  },
): Promise<{ ok: boolean; data: any }> {
  return request("/user/sync", { token, body: data });
}

// ---- SSE 流式生成大模型输出 ----

export async function apiGenerateNoteStream(
  token: string,
  params: {
    profile: AccountProfile;
    goal: ContentGoal;
    topicTitle: string;
    caseTemplate?: CaseTemplate;
    model?: string;
  },
  onDelta: (delta: string) => void,
): Promise<{ note: GeneratedNote; usage: ApiUser }> {
  const base = getApiBase();
  const res = await fetch(`${base}/generate/note/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new Error(
      typeof data.error === "string" ? data.error : `请求失败 (${res.status})`,
    );
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error("环境不支持流式读取");
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: { note: GeneratedNote; usage: ApiUser } | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    let currentEvent = "";
    for (const line of lines) {
      if (line.startsWith("event: ")) {
        currentEvent = line.slice(7).trim();
      } else if (line.startsWith("data: ")) {
        const dataStr = line.slice(6).trim();
        try {
          const parsed = JSON.parse(dataStr);
          if (currentEvent === "chunk" && parsed.delta) {
            onDelta(parsed.delta);
          } else if (currentEvent === "done") {
            finalResult = parsed;
          } else if (currentEvent === "error") {
            throw new Error(parsed.error || "生成失败");
          }
        } catch (e) {
          if (e instanceof Error && e.message !== "Unexpected end of JSON input") {
            throw e;
          }
        }
      }
    }
  }

  if (!finalResult) {
    throw new Error("流式输出未返回完整数据");
  }
  return finalResult;
}

export function apiGenerateTopics(
  token: string,
  profile: AccountProfile,
  goal: ContentGoal,
  count: number,
  model?: string,
): Promise<{ topics: string[]; usage: ApiUser }> {
  return request("/generate/topics", {
    token,
    body: { profile, goal, count, model },
  });
}

export function apiGenerateNote(
  token: string,
  profile: AccountProfile,
  goal: ContentGoal,
  topicTitle: string,
  caseTemplate?: CaseTemplate,
  model?: string,
): Promise<{ note: GeneratedNote; usage: ApiUser }> {
  return request("/generate/note", {
    token,
    body: { profile, goal, topicTitle, caseTemplate, model },
  });
}

export function apiGenerateBatch(
  token: string,
  profile: AccountProfile,
  goal: ContentGoal,
  count: number,
  caseTemplate?: CaseTemplate,
  model?: string,
): Promise<{ notes: GeneratedNote[]; usage: ApiUser }> {
  return request("/generate/batch", {
    token,
    body: { profile, goal, count, caseTemplate, model },
  });
}

/** 执行 xhs-* 工具族任务（服务端鉴权 + 扣额度）。 */
export function apiRunTool<T>(
  token: string,
  toolId: ToolId,
  input: unknown,
  model?: string,
): Promise<{ result: T; usage: ApiUser }> {
  return request(`/tools/${toolId}`, {
    token,
    body: { input, model },
  });
}

export interface CommentAnalysisResp {
  total: number;
  groups: Array<{
    intent: string;
    label: string;
    count: number;
    samples: Array<{ author: string; content: string; likeCount: number }>;
  }>;
  topicSeeds: string[];
  summary: string;
}

export interface CreatorNoteStats {
  noteId: string;
  title: string;
  views: number;
  likes: number;
  favorites: number;
  comments: number;
  shares: number;
  publishedLabel: string;
}

/** 我的号数据监听：创作者中心笔记数据（connected=false 表示未连接） */
export function apiMyNotes(token: string): Promise<{ notes: CreatorNoteStats[]; connected: boolean; message?: string }> {
  // 服务端只接受 GET；request 默认 POST 会 404「接口不存在」
  return request("/xhs/my-notes", { token, method: "GET" });
}

/** 轻量检测创作者中心连接状态（不触发页面跳转，避免扫码期间二维码失效） */
export function apiMyNotesStatus(token: string): Promise<{ connected: boolean }> {
  return request("/xhs/my-notes/status", { token, method: "GET" });
}

/** 连接我的号：返回创作者中心登录二维码 */
export function apiMyNotesQr(token: string): Promise<{ qrCode: string }> {
  return request("/xhs/my-notes/qr", { token, method: "POST" });
}

/** 保存自动发布用的高清图资产（覆盖旧资产） */
export function apiSavePublishAssets(
  token: string,
  noteId: string,
  images: string[],
): Promise<{ saved: number }> {
  return request(`/notes/${encodeURIComponent(noteId)}/assets`, {
    token,
    body: { images },
  });
}

/** 自动发布：浏览器驱动创作者中心发布 / 存入草稿箱 */
export function apiAutoPublish(
  token: string,
  payload: {
    noteId: string;
    mode: "publish" | "draft";
    title: string;
    body: string;
    tags: string[];
  },
): Promise<{ ok: boolean; noteUrl: string; message: string }> {
  return request("/xhs/auto-publish", { token, body: payload });
}

/** 评论分析（需采集账号登录；409 = 未登录或无入口） */
export function apiXhsComments(token: string, noteId: string): Promise<{ analysis: CommentAnalysisResp }> {
  // 服务端只接受 GET，同 apiMyNotes
  return request(`/xhs/comments?noteId=${encodeURIComponent(noteId)}`, { token, method: "GET" });
}

export interface RenderedImage {
  pageNo: number;
  label: string;
  dataUrl: string;
}

/** 服务端渲染：封面 / 排版方案 → 3:4 PNG（登录即可用，不消耗生成额度） */
export function apiRender(
  token: string,
  payload: { kind: "cover" | "layout"; title: string; plan: unknown },
): Promise<{ images: RenderedImage[] }> {
  return request("/render", { token, body: payload });
}

export function apiSubscribe(
  token: string,
  plan: Plan,
  period: string = "monthly",
): Promise<{ user: ApiUser; message: string; simulated: boolean }> {
  return request("/billing/subscribe", { token, body: { plan, period } });
}

export function apiCheckout(
  token: string,
  plan: Plan,
  period: string = "monthly",
  channel: string = "wechat",
): Promise<{
  orderId: string;
  amount: number;
  currency: string;
  status: string;
  channel: string;
  expireAt: number;
  message: string;
}> {
  return request("/billing/checkout", { token, body: { plan, period, channel } });
}

export function apiCreatePay(
  token: string,
  orderId: string,
  channel: string = "wechat",
): Promise<{
  orderId: string;
  amount: number;
  channel: string;
  qrCodeUrl: string;
  payUrl: string;
  expireAt?: number;
}> {
  return request("/billing/create-pay", { token, body: { orderId, channel } });
}

export function apiGetOrder(
  token: string,
  orderId: string,
): Promise<{
  order: {
    id: string;
    status: string;
    amount: number;
    plan: string;
    channel?: string;
    paidAt?: number;
    expireAt?: number;
  };
}> {
  return request(`/billing/orders/${encodeURIComponent(orderId)}`, {
    method: "GET",
    token,
  });
}

export function apiStripeCheckout(
  token: string,
  payload: { plan: string; period: string },
): Promise<{ orderId: string; sessionId: string; url: string }> {
  return request("/billing/stripe/checkout", { token, body: payload });
}

export function apiStripeVerify(
  token: string,
  sessionId: string,
): Promise<{ user?: ApiUser; alreadyPaid?: boolean; message?: string }> {
  return request("/billing/stripe/verify", { token, body: { sessionId } });
}

export function apiTriggerWebhook(
  token: string,
  orderId: string,
): Promise<{ ok: boolean; orderId: string; tradeNo: string; message: string }> {
  return request("/billing/webhook", { token, body: { orderId } });
}

export interface TeamRow {
  id: number;
  name: string;
  owner_id: number;
  created_at: number;
}

export interface TeamMemberRow {
  team_id: number;
  user_id: number;
  role: string;
  email: string;
}

export function apiCreateTeam(
  token: string,
  name: string,
): Promise<{ team: TeamRow }> {
  return request("/teams", { token, body: { name } });
}

export function apiListTeams(token: string): Promise<{ teams: TeamRow[] }> {
  return request("/teams", { method: "GET", token });
}

export function apiAddMember(
  token: string,
  teamId: number,
  email: string,
): Promise<{ ok: boolean }> {
  return request(`/teams/${teamId}/members`, { token, body: { email } });
}

export function apiListMembers(
  token: string,
  teamId: number,
): Promise<{ members: TeamMemberRow[] }> {
  return request(`/teams/${teamId}/members`, { method: "GET", token });
}

export interface TeamNoteRow {
  id: number;
  title: string;
  body: string;
  tags: string;
  track: string;
  goal: string;
  cover_text: string;
  author_email: string;
  created_at: number;
}

export function apiShareNoteToTeam(
  token: string,
  teamId: number,
  data: {
    title: string;
    body: string;
    tags: string[];
    track: string;
    goal: string;
    coverText: string;
  },
): Promise<{ note: TeamNoteRow }> {
  return request(`/teams/${teamId}/notes`, { token, body: data });
}

export function apiListTeamNotes(
  token: string,
  teamId: number,
): Promise<{ notes: TeamNoteRow[] }> {
  return request(`/teams/${teamId}/notes`, { method: "GET", token });
}

export function apiAdminLogin(password: string): Promise<{ token: string }> {
  return request("/admin/login", { body: { password } });
}

export function apiAdminStats(
  adminToken: string,
): Promise<{ users: number; paidUsers: number; orders: number; revenue: number }> {
  return request("/admin/stats", { method: "GET", token: adminToken });
}

export function apiAdminUsers(
  adminToken: string,
): Promise<{ users: AdminUserRow[] }> {
  return request("/admin/users", { method: "GET", token: adminToken });
}

export function apiAdminSetPlan(
  adminToken: string,
  id: number,
  plan: Plan,
): Promise<{ ok: boolean }> {
  return request(`/admin/users/${id}/plan`, { token: adminToken, body: { plan } });
}

export function apiAdminSetQuota(
  adminToken: string,
  id: number,
  payload: { quota?: number | null; used?: number },
): Promise<{ ok: boolean; user?: ApiUser }> {
  return request(`/admin/users/${id}/quota`, { token: adminToken, body: payload });
}

/** 获取真实采集生成的热门榜。 */
export function apiHotPosts(
  category: string,
  period: RankingPeriod,
  limit = 50,
): Promise<HotPostRanking> {
  const query = new URLSearchParams({
    category,
    period,
    limit: String(limit),
  });
  return request(`/hot-posts?${query.toString()}`, { method: "GET" });
}

/** 获取管理员采集账号状态。 */
export function apiAdminXhsStatus(
  adminToken: string,
): Promise<XhsLoginStatus> {
  return request("/admin/xhs/status", { method: "GET", token: adminToken });
}

// ---- 官方模型 API 池（后台管理） ----

export interface AdminModelApi {
  id: number;
  name: string;
  baseUrl: string;
  apiKey: string;
  models: string[];
  enabled: boolean;
  status: "ok" | "fail" | "unknown";
  failCount: number;
  lastChecked: number;
}

export function apiAdminListModelApis(
  adminToken: string,
): Promise<{ apis: AdminModelApi[] }> {
  return request("/admin/model-apis", { method: "GET", token: adminToken });
}

export function apiAdminCreateModelApi(
  adminToken: string,
  payload: { name: string; baseUrl: string; apiKey: string; models: string[] },
): Promise<{ api: AdminModelApi }> {
  return request("/admin/model-apis", { token: adminToken, body: payload });
}

export function apiAdminUpdateModelApi(
  adminToken: string,
  id: number,
  patch: Record<string, unknown>,
): Promise<{ api: AdminModelApi }> {
  return request(`/admin/model-apis/${id}`, { token: adminToken, body: patch });
}

export function apiAdminDeleteModelApi(
  adminToken: string,
  id: number,
): Promise<{ ok: boolean }> {
  return request(`/admin/model-apis/${id}`, { token: adminToken, method: "DELETE" });
}

export function apiAdminCheckModelApi(
  adminToken: string,
  id: number,
): Promise<{ api: AdminModelApi }> {
  return request(`/admin/model-apis/${id}/check`, { token: adminToken, method: "POST" });
}

export function apiAdminCheckAllModelApis(
  adminToken: string,
): Promise<{ checked: number }> {
  return request("/admin/model-apis/check-all", { token: adminToken, method: "POST" });
}


/** 打开登录页并返回管理员扫码二维码。 */
export function apiAdminXhsLoginQr(
  adminToken: string,
): Promise<XhsLoginQrCode> {
  return request("/admin/xhs/login-qr", { token: adminToken });
}

/** 获取代理图片 URL */
export function getProxyImageUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("data:") || rawUrl.startsWith("blob:")) return rawUrl;
  return `${getApiBase()}/proxy-image?url=${encodeURIComponent(rawUrl)}`;
}

/** AI 拆解案例请求参数 */
export interface ExtractCaseParams {
  title: string;
  content?: string;
  categoryLabel?: string;
  sourceUrl?: string;
  authorName?: string;
  heatScore?: number;
  sourceNoteId?: string;
  sourceCategory?: string;
}

/** 提炼爆款案例模板 */
export function apiExtractCase(
  token: string,
  data: ExtractCaseParams,
): Promise<{ caseTemplate: CaseTemplate }> {
  return request("/cases/extract", { token, body: data });
}

/** 立即同步全部热门榜分类。 */
export function apiAdminSyncHotPosts(
  adminToken: string,
): Promise<HotPostSyncResult> {
  return request("/admin/hot-posts/sync", { token: adminToken });
}
