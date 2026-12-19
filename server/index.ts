import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { getQuota, hasCapability, quotaRemaining } from "../src/domain/entitlements";
import type { Plan } from "../src/domain/types";
import type { CaseTemplate } from "../src/domain/case";
import {
  generateVerificationCode,
  hashPassword,
  isValidEmail,
  newToken,
  validateRegistrationInput,
  verifyAdminPassword,
  verifyCodeRecord,
  verifyPassword,
} from "./auth";
import {
  addMember,
  cancelExpiredOrders,
  countOrders,
  countPaidUsers,
  countUsers,
  createOrderWithDetails,
  createSession,
  createSubscription,
  createTeam,
  createTeamNote,
  createUser,
  deleteSession,
  deleteVerificationCode,
  expireSubscription,
  extendSubscription,
  findMember,
  findOrder,
  findSession,
  findTeam,
  findUserByEmail,
  findUserById,
  findVerificationCode,
  getUserCloudData,
  incrementGenerateCount,
  isTeamAdmin,
  latestActiveSubscription,
  listCreatorInspirations,
  listMembers,
  listTeamNotes,
  listTeamsByUser,
  listUsers,
  markOrderPaidWithTradeNo,
  replaceCreatorInspirations,
  saveUserCloudData,
  saveVerificationCode,
  setGenerateCount,
  setUserPlan,
  setUserQuotaOverride,
  totalRevenue,
  totalRevenueByCurrency,
  updateUserPassword,
  type UserRow,
} from "./db";
import { sendVerificationEmail } from "./mailer.js";
import { getPoolModels, PoolProvider } from "./provider";
import { LocalProvider } from "../src/providers/local";
import { FEATURE_CREDITS, getFeatureCreditAmount } from "../src/domain/credits";

// 服务端未配置模型时的回退通道：确定性本地引擎（免 Key、零成本、不扣额度）
const LOCAL_PROVIDER = new LocalProvider();
import { expiresFrom, getPeriod, isBillingPeriod, isPurchasablePlan } from "../src/domain/billing";
import { parseRenderPayload, renderPayload } from "./render";
import { isToolId } from "../src/providers/types";
import { getToolMeta } from "../src/domain/xhs/registry";
import type { ToolCall } from "../src/domain/xhs/registry";
import {
  getHotPostInspirations,
  getHotPostRanking,
  startHotPostScheduler,
  syncHotPosts,
  type RankingPeriod,
} from "./hotPosts";
import {
  closeXhsBrowser,
  getXhsLoginQrCode,
  getXhsLoginStatus,
  collectNoteComments,
} from "./xiaohongshu";
import {
  checkCreatorLoginStatus,
  collectCreatorInspirations,
  collectMyNoteStats,
  getCreatorLoginQr,
} from "./creatorCollector";
import { publishNoteViaCreator } from "./creatorPublisher";
import { loadPublishAssets, savePublishAssets } from "./publishAssets";
import {
  createCheckoutSession,
  getStripeConfig,
  getStripeWebhookSecret,
  retrieveCheckoutSession,
  verifyStripeWebhookEvent,
} from "./stripe";
import { stripePriceCents } from "../src/domain/billing";
import {
  checkAllModelApis,
  checkModelApi,
  createModelApi,
  deleteModelApi,
  listModelApis,
  updateModelApi,
} from "./modelPool";

const PORT = Number(process.env.REDNOTE_PORT || 8787);
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 天
const VALID_PLANS: Plan[] = ["free", "pro", "team"];
const MAX_JSON_BYTES = 20 * 1024 * 1024; // 20MB（兼容高清缩略图与多图资产同步，防 OOM）
const IS_PRODUCTION = process.env.NODE_ENV === "production";

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const adminTokens = new Set<string>();

const DIST_DIR = path.resolve(process.cwd(), "dist");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
};

function send(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...CORS,
  });
  res.end(JSON.stringify(data));
}

function sendError(res: ServerResponse, status: number, message: string): void {
  send(res, status, { error: message });
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}
const rateLimitStore = new Map<string, RateLimitBucket>();

function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateLimitStore.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "127.0.0.1";
}

function isAllowedImageUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const hostname = parsed.hostname.toLowerCase();
    // 严禁内网回环与局域网专用地址（防 SSRF）
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname === "127.0.0.1" ||
      hostname === "0.0.0.0" ||
      hostname === "::1" ||
      /^10\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^169\.254\./.test(hostname)
    ) {
      return false;
    }
    const allowedSuffixes = [
      ".xhscdn.com",
      ".xiaohongshu.com",
      "xhscdn.com",
      "xiaohongshu.com",
      ".qpic.cn",
      ".sinaimg.cn",
      "images.unsplash.com",
    ];
    return allowedSuffixes.some((suffix) =>
      suffix.startsWith(".") ? hostname.endsWith(suffix) : hostname === suffix,
    );
  } catch {
    return false;
  }
}

const verifyFailStore = new Map<string, number>();

function recordVerifyFailure(email: string): void {
  const key = email.toLowerCase();
  const next = (verifyFailStore.get(key) ?? 0) + 1;
  if (next >= 5) {
    // 连续输错 5 次立即作废验证码，防止 6 位数字枚举
    deleteVerificationCode(key);
    verifyFailStore.delete(key);
  } else {
    verifyFailStore.set(key, next);
  }
}

function clearVerifyFailures(email: string): void {
  verifyFailStore.delete(email.toLowerCase());
}

/** 并发积分预占：避免同一用户并发请求绕过额度校验，同时保证失败不扣分。 */
const inFlightCredits = new Map<number, number>();

function reserveUserCredits(user: UserRow, amount: number): boolean {
  if (amount <= 0) return true;
  const reserved = inFlightCredits.get(user.id) ?? 0;
  if (getUserRemaining(user) - reserved < amount) {
    return false;
  }
  inFlightCredits.set(user.id, Math.round((reserved + amount) * 10) / 10);
  return true;
}

function releaseUserCredits(userId: number, amount: number): void {
  if (amount <= 0) return;
  const cur = inFlightCredits.get(userId) ?? 0;
  const next = Math.max(0, Math.round((cur - amount) * 10) / 10);
  if (next <= 0) inFlightCredits.delete(userId);
  else inFlightCredits.set(userId, next);
}

function resolveAppOrigin(req: IncomingMessage): string {
  const configured = process.env.APP_ORIGIN?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  const rawProto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  const proto = rawProto === "https" ? "https" : "http";
  const rawHost = String(req.headers.host || `localhost:${PORT}`).trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d+)?$/.test(rawHost) ? rawHost : `localhost:${PORT}`;
  return `${proto}://${safeHost}`;
}

async function readRawBody(
  req: IncomingMessage,
  maxBytes: number = MAX_JSON_BYTES,
): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer);
    total += buf.length;
    if (total > maxBytes) {
      throw Object.assign(new Error("请求体过大"), { status: 413 });
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readJson(
  req: IncomingMessage,
  maxBytes: number = MAX_JSON_BYTES,
): Promise<Record<string, unknown>> {
  const body = await readRawBody(req, maxBytes);
  if (!body.trim()) return {};
  try {
    const parsed = JSON.parse(body);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    throw Object.assign(new Error("无效的 JSON 请求体"), { status: 400 });
  }
}

function getUserQuota(user: UserRow): number {
  const plan = (VALID_PLANS.includes(user.plan as Plan)
    ? user.plan
    : "free") as Plan;
  return getQuota(plan, "content.generate", user.quota_override ?? null);
}

function getUserRemaining(user: UserRow): number {
  const plan = (VALID_PLANS.includes(user.plan as Plan)
    ? user.plan
    : "free") as Plan;
  return quotaRemaining(
    plan,
    "content.generate",
    user.generate_count,
    user.quota_override ?? null,
  );
}

function userPayload(user: UserRow) {
  const plan = (VALID_PLANS.includes(user.plan as Plan)
    ? user.plan
    : "free") as Plan;
  const quota = getUserQuota(user);
  const sub = latestActiveSubscription(user.id);
  const poolModels = getPoolModels();
  const creditsUsed = Math.round(user.generate_count * 10) / 10;
  const creditsRemaining = Math.max(0, Math.round((quota - creditsUsed) * 10) / 10);
  return {
    email: user.email,
    plan,
    creditsUsed,
    creditsQuota: quota,
    creditsRemaining,
    generateCount: creditsUsed,
    quota,
    quotaOverride: user.quota_override ?? null,
    remaining: creditsRemaining,
    subscription: sub
      ? { plan: sub.plan, expiresAt: sub.expires_at }
      : null,
    models: plan === "free" ? [] : poolModels,
    defaultModel: plan === "free" ? "" : (poolModels[0] ?? ""),
    canChooseModel: poolModels.length > 0 && plan !== "free",
  };
}

// 订阅到期自动降级为 free；非法套餐值（如旧数据的 community）归一化为 free
function ensureActivePlan(user: UserRow): UserRow {
  let u = user;
  if (!VALID_PLANS.includes(u.plan as Plan)) {
    setUserPlan(u.id, "free");
    u = findUserById(u.id) ?? u;
  }
  const sub = latestActiveSubscription(u.id);
  if (sub && sub.expires_at < Date.now()) {
    expireSubscription(sub.id);
    setUserPlan(u.id, "free");
    u = findUserById(u.id) ?? u;
  }
  return u;
}

function authUser(req: IncomingMessage): UserRow {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw Object.assign(new Error("未登录"), { status: 401 });
  const session = findSession(token);
  if (!session || session.expires_at < Date.now()) {
    throw Object.assign(new Error("登录已过期，请重新登录"), { status: 401 });
  }
  const user = findUserById(session.user_id);
  if (!user) throw Object.assign(new Error("用户不存在"), { status: 401 });
  return ensureActivePlan(user);
}

function optionalAuthUser(req: IncomingMessage): UserRow | null {
  try {
    return authUser(req);
  } catch {
    return null;
  }
}

function authAdmin(req: IncomingMessage): boolean {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return token !== "" && adminTokens.has(token);
}

function teamGuard(user: UserRow): void {
  if (!hasCapability(user.plan as Plan, "team.workspace")) {
    throw Object.assign(new Error("团队协作是 Team 功能，请升级套餐"), {
      status: 403,
    });
  }
}

function startSession(userId: number): string {
  const token = newToken();
  createSession(token, userId, Date.now() + SESSION_TTL_MS);
  return token;
}

function newOrderId(): string {
  return "ORD-" + newToken().slice(0, 16).toUpperCase();
}

// ---- xhs-* 工具族输入解析（轻量运行时校验，类型安全由领域层 normalize 兜底） ----

function asObject(v: unknown): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    throw new Error("工具输入必须是对象");
  }
  return v as Record<string, unknown>;
}

function asStr(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asNum(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function asProfile(v: unknown): import("../src/domain/types").AccountProfile {
  // 档案可省略：领域引擎对缺失字段有默认值兜底
  const o = asObject(v ?? {});
  return {
    id: asStr(o.id, "default"),
    accountName: asStr(o.accountName, "我的小红书账号"),
    accountPosition: asStr(o.accountPosition),
    targetAudience: asStr(o.targetAudience),
    contentTrack: asStr(o.contentTrack, "美妆个护"),
    productName: asStr(o.productName),
    productSellingPoints: asStr(o.productSellingPoints),
    writingStyle: asStr(o.writingStyle, "素人分享") as never,
    conversionGoal: asStr(o.conversionGoal, "种草"),
  };
}

function parseToolCall(toolId: string, rawInput: unknown): ToolCall {
  const input = asObject(rawInput);
  switch (toolId) {
    case "buddy":
    case "audit":
      return {
        tool: toolId,
        input: {
          profile: asProfile(input.profile),
          notes: Array.isArray(input.notes) ? (input.notes as never[]) : [],
          records: Array.isArray(input.records) ? (input.records as never[]) : [],
          packages:
            typeof input.packages === "object" && input.packages !== null
              ? (input.packages as never)
              : {},
        },
      } as ToolCall;
    case "positioning":
      return {
        tool: "positioning",
        input: {
          track: asStr(input.track).slice(0, 40) || "综合分享",
          accountName: asStr(input.accountName).slice(0, 60),
          audience: asStr(input.audience).slice(0, 200),
          strength: asStr(input.strength).slice(0, 300),
          product: asStr(input.product).slice(0, 120),
          tone: asStr(input.tone).slice(0, 60),
        },
      };
    case "hotspot": {
      const posts = Array.isArray(input.hotPosts) ? input.hotPosts : [];
      return {
        tool: "hotspot",
        input: {
          profile: asProfile(input.profile),
          goal: asStr(input.goal, "种草") as never,
          keyword: asStr(input.keyword).slice(0, 40),
          count: Math.min(Math.max(Math.round(asNum(input.count, 6)), 3), 12),
          hotPosts: posts.slice(0, 50).map((p) => {
            const po = typeof p === "object" && p !== null ? (p as Record<string, unknown>) : {};
            return {
              title: asStr(po.title).slice(0, 120),
              heatScore: asNum(po.heatScore, 0),
              categoryLabel: asStr(po.categoryLabel).slice(0, 20),
              likeCount: asNum(po.likeCount, 0),
            };
          }),
        },
      };
    }
    case "titles":
      return {
        tool: "titles",
        input: {
          topic: asStr(input.topic).slice(0, 120),
          goal: asStr(input.goal, "种草") as never,
          track: asStr(input.track, "美妆个护").slice(0, 40),
          audience: asStr(input.audience).slice(0, 80),
          product: asStr(input.product).slice(0, 80),
          count: Math.min(Math.max(Math.round(asNum(input.count, 6)), 3), 12),
        },
      };
    case "writer": {
      const rawCase = input.caseTemplate;
      return {
        tool: "writer",
        input: {
          profile: asProfile(input.profile),
          goal: asStr(input.goal, "种草") as never,
          topic: asStr(input.topic).slice(0, 120),
          caseTemplate:
            typeof rawCase === "object" && rawCase !== null ? (rawCase as never) : null,
          titleHint: asStr(input.titleHint).slice(0, 60),
          deAI: input.deAI === true,
        },
      };
    }
    case "cover":
      return {
        tool: "cover",
        input: {
          title: asStr(input.title).slice(0, 120),
          goal: asStr(input.goal, "种草") as never,
          track: asStr(input.track, "美妆个护").slice(0, 40),
          coverText: asStr(input.coverText).slice(0, 60),
          productName: asStr(input.productName).slice(0, 80),
        },
      };
    case "layout":
      return {
        tool: "layout",
        input: {
          title: asStr(input.title).slice(0, 120),
          bodyText: asStr(input.bodyText).slice(0, 8000),
          tags: Array.isArray(input.tags)
            ? input.tags.filter((t): t is string => typeof t === "string").slice(0, 10)
            : [],
          goal: asStr(input.goal, "种草") as never,
        },
      };
    case "imaging":
      return {
        tool: "imaging",
        input: {
          topic: asStr(input.topic).slice(0, 120),
          goal: asStr(input.goal, "种草") as never,
          track: asStr(input.track, "美妆个护").slice(0, 40),
          styleHint: asStr(input.styleHint).slice(0, 60),
          pageCount: Math.min(Math.max(Math.round(asNum(input.pageCount, 4)), 1), 10),
        },
      };
    case "keywords":
      return {
        tool: "keywords",
        input: {
          topic: asStr(input.topic).slice(0, 120),
          goal: asStr(input.goal, "种草") as never,
          track: asStr(input.track, "美妆个护").slice(0, 40),
          audience: asStr(input.audience).slice(0, 80),
          product: asStr(input.product).slice(0, 80),
        },
      };
    case "analytics":
      return {
        tool: "analytics",
        input: {
          note:
            typeof input.note === "object" && input.note !== null
              ? (input.note as never)
              : null,
          records: Array.isArray(input.records) ? (input.records as never[]).slice(0, 100) : [],
        },
      };
    default:
      throw new Error("未知工具");
  }
}

function serveStatic(res: ServerResponse, pathname: string, isHead = false): boolean {
  if (!existsSync(DIST_DIR)) return false;
  let rel: string;
  try {
    const decoded = decodeURIComponent(pathname);
    rel = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  } catch {
    return false;
  }
  const root = path.resolve(DIST_DIR);
  // 运营后台独立入口：/admin → admin.html（与用户端分包构建）
  let target =
    rel === "admin" || rel === "admin/"
      ? path.resolve(root, "admin.html")
      : path.resolve(root, rel);
  if (target !== root && !target.startsWith(root + path.sep)) {
    sendError(res, 403, "Forbidden");
    return true;
  }
  if (!existsSync(target) || statSync(target).isDirectory()) {
    target = path.join(root, "index.html");
    if (!existsSync(target)) return false;
  }
  const ext = path.extname(target).toLowerCase();
  // HTML 不缓存：改版后任何刷新立即生效（SW 已 network-only，双保险）
  const headers: Record<string, string> = {
    "Content-Type": MIME[ext] ?? "application/octet-stream",
    ...CORS,
  };
  if (ext === ".html") headers["Cache-Control"] = "no-cache";
  res.writeHead(200, headers);
  if (isHead) {
    res.end();
  } else {
    res.end(readFileSync(target));
  }
  return true;
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;
  const method = req.method || "GET";

  if (method === "OPTIONS") {
    res.writeHead(204, CORS);
    res.end();
    return;
  }

  if ((method === "GET" || method === "HEAD") && !pathname.startsWith("/api")) {
    if (serveStatic(res, pathname, method === "HEAD")) return;
  }

  try {
    if (method === "GET" && pathname === "/api/health") {
      send(res, 200, { ok: true });
      return;
    }

    if (method === "GET" && pathname === "/api/proxy-image") {
      const targetUrl = url.searchParams.get("url");
      if (!targetUrl) {
        return sendError(res, 400, "缺少图片 url 参数");
      }
      if (!isAllowedImageUrl(targetUrl)) {
        return sendError(res, 403, "非法图片地址或非受信域名");
      }
      try {
        const imgRes = await fetch(targetUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            Referer: "https://www.xiaohongshu.com/",
            Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
          },
        });
        if (!imgRes.ok) {
          return sendError(res, imgRes.status, `图片拉取失败: ${imgRes.statusText}`);
        }
        const contentType = imgRes.headers.get("content-type") || "image/jpeg";
        const buffer = await imgRes.arrayBuffer();
        res.writeHead(200, {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=86400",
          ...CORS,
        });
        res.end(Buffer.from(buffer));
        return;
      } catch (err) {
        return sendError(res, 500, err instanceof Error ? err.message : "图片代理异常");
      }
    }

    if (method === "GET" && pathname === "/api/hot-posts") {
      const category = url.searchParams.get("category") || "all";
      const requestedPeriod = url.searchParams.get("period") || "total";
      const period: RankingPeriod = ["total", "day", "week"].includes(
        requestedPeriod,
      )
        ? (requestedPeriod as RankingPeriod)
        : "total";
      const requestedLimit = Number(url.searchParams.get("limit") || 50);
      const limit = Number.isFinite(requestedLimit)
        ? Math.min(Math.max(Math.round(requestedLimit), 1), 100)
        : 50;
      send(res, 200, getHotPostRanking(category, period, limit));
      return;
    }

    if (method === "POST" && pathname === "/api/auth/register") {
      const ip = getClientIp(req);
      if (!checkRateLimit(`auth:${ip}`, 30, 5 * 60 * 1000)) {
        return sendError(res, 429, "注册/登录尝试过于频繁，请 5 分钟后再试");
      }
      const body = await readJson(req);
      const parsed = validateRegistrationInput({
        email: String(body.email ?? ""),
        password: String(body.password ?? ""),
        confirmPassword: String(body.confirmPassword ?? ""),
        code: String(body.code ?? ""),
      });
      if (!parsed.ok) {
        return sendError(res, 400, parsed.error);
      }
      if (findUserByEmail(parsed.email)) {
        return sendError(res, 409, "该邮箱已注册");
      }
      const codeCheck = verifyCodeRecord(
        findVerificationCode(parsed.email),
        parsed.code,
        "register",
      );
      if (!codeCheck.ok) {
        recordVerifyFailure(parsed.email);
        return sendError(res, 400, codeCheck.error);
      }
      clearVerifyFailures(parsed.email);
      deleteVerificationCode(parsed.email);
      const { salt, hash } = hashPassword(String(body.password ?? ""));
      const user = createUser(parsed.email, hash, salt);
      const token = startSession(user.id);
      send(res, 200, { token, user: userPayload(user) });
      return;
    }

    if (method === "POST" && pathname === "/api/auth/login") {
      const ip = getClientIp(req);
      if (!checkRateLimit(`auth:${ip}`, 30, 5 * 60 * 1000)) {
        return sendError(res, 429, "注册/登录尝试过于频繁，请 5 分钟后再试");
      }
      const body = await readJson(req);
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const user = findUserByEmail(email);
      if (!user || !verifyPassword(password, user.salt, user.password_hash)) {
        return sendError(res, 401, "邮箱或密码错误");
      }
      const fresh = ensureActivePlan(user);
      const token = startSession(fresh.id);
      send(res, 200, { token, user: userPayload(fresh) });
      return;
    }

    if (method === "POST" && pathname === "/api/auth/send-code") {
      const ip = getClientIp(req);
      if (!checkRateLimit(`send-code:${ip}`, 15, 5 * 60 * 1000)) {
        return sendError(res, 429, "验证码请求过于频繁，请 5 分钟后再试");
      }
      const body = await readJson(req);
      const email = String(body.email ?? "").trim().toLowerCase();
      const rawType = String(body.type ?? "reset");
      if (rawType !== "reset" && rawType !== "register") {
        return sendError(res, 400, "验证码类型无效");
      }
      const type = rawType;
      if (!isValidEmail(email)) {
        return sendError(res, 400, "请输入有效的邮箱地址");
      }
      const existingUser = findUserByEmail(email);
      if (type === "reset" && !existingUser) {
        return sendError(res, 404, "该邮箱尚未注册，请核对邮箱或直接点击「注册」");
      }
      if (type === "register" && existingUser) {
        return sendError(res, 409, "该邮箱已注册，请直接登录或找回密码");
      }

      // 防频繁发送限制：60 秒内只能发送一次
      const existing = findVerificationCode(email);
      if (existing && Date.now() - existing.created_at < 60 * 1000) {
        const waitSec = Math.ceil((60 * 1000 - (Date.now() - existing.created_at)) / 1000);
        return sendError(res, 429, `验证码发送过于频繁，请 ${waitSec} 秒后再试`);
      }

      // 生成 6 位密码学随机数字验证码（有效期 10 分钟）
      const code = generateVerificationCode();
      saveVerificationCode(email, code, Date.now() + 10 * 60 * 1000, type);
      clearVerifyFailures(email);

      // 通过 support@followaigc.com 真实邮件通道分发
      const mailResult = await sendVerificationEmail(email, code, type);

      if (IS_PRODUCTION && mailResult.provider === "dev-mock") {
        deleteVerificationCode(email);
        return sendError(res, 503, "邮件投递服务暂不可用，请稍后重试或联系管理员");
      }

      send(res, 200, {
        ok: true,
        provider: mailResult.provider,
        ...(IS_PRODUCTION ? {} : { code: mailResult.devCode }),
        message:
          mailResult.provider === "dev-mock"
            ? "验证码已生成（模拟环境已在服务端控制台输出）"
            : "验证码已发送至您的邮箱，请查收",
      });
      return;
    }

    if (method === "POST" && pathname === "/api/auth/reset-password") {
      const ip = getClientIp(req);
      if (!checkRateLimit(`reset:${ip}`, 20, 5 * 60 * 1000)) {
        return sendError(res, 429, "密码重置尝试过于频繁，请 5 分钟后再试");
      }
      const body = await readJson(req);
      const email = String(body.email ?? "").trim().toLowerCase();
      const code = String(body.code ?? "").trim();
      const newPassword = String(body.newPassword ?? "");
      if (!isValidEmail(email)) {
        return sendError(res, 400, "请输入有效的邮箱地址");
      }
      if (newPassword.length < 6) {
        return sendError(res, 400, "新密码至少 6 位");
      }
      if (!code) {
        return sendError(res, 400, "请提供 6 位邮箱验证码");
      }

      const codeCheck = verifyCodeRecord(findVerificationCode(email), code, "reset");
      if (!codeCheck.ok) {
        recordVerifyFailure(email);
        return sendError(res, 400, codeCheck.error);
      }
      const user = findUserByEmail(email);
      if (!user) {
        return sendError(res, 404, "该邮箱对应用户不存在");
      }
      clearVerifyFailures(email);
      deleteVerificationCode(email);

      const { salt, hash } = hashPassword(newPassword);
      updateUserPassword(user.id, hash, salt);

      const fresh = ensureActivePlan(findUserById(user.id) ?? user);
      const sessionToken = startSession(fresh.id);
      send(res, 200, {
        ok: true,
        token: sessionToken,
        user: userPayload(fresh),
        message: "密码重置成功，已自动为你登录",
      });
      return;
    }

    if (method === "POST" && pathname === "/api/auth/logout") {
      const header = req.headers.authorization || "";
      const token = header.startsWith("Bearer ") ? header.slice(7) : "";
      if (token) deleteSession(token);
      send(res, 200, { ok: true });
      return;
    }

    // ---- 用户数据云端持久化与多端同步 ----
    if (method === "GET" && pathname === "/api/user/sync") {
      const user = authUser(req);
      const data = getUserCloudData(user.id);
      send(res, 200, { data });
      return;
    }

    if (method === "POST" && pathname === "/api/user/sync") {
      const user = authUser(req);
      const body = await readJson(req);
      saveUserCloudData(user.id, body as any);
      const data = getUserCloudData(user.id);
      send(res, 200, { ok: true, data });
      return;
    }

    if (method === "GET" && pathname === "/api/me") {
      const user = authUser(req);
      send(res, 200, { user: userPayload(user) });
      return;
    }

    if (method === "POST" && pathname === "/api/generate/topics") {
      const user = authUser(req);
      if (!checkRateLimit(`gen:${user.id}`, 60, 60 * 1000)) {
        return sendError(res, 429, "生成请求过于频繁，请稍候再试");
      }
      const plan = user.plan as Plan;
      const requiredCredits = FEATURE_CREDITS.topics; // 5 积分
      if (!reserveUserCredits(user, requiredCredits)) {
        return sendError(res, 402, `积分不足（生成选题需 ${requiredCredits} 积分），请升级套餐或补充积分`);
      }
      try {
        const body = await readJson(req);
        const provider = new PoolProvider(plan, body.model);
        const profile = (body.profile ?? {}) as never;
        const goal = body.goal as never;
        const count = Number(body.count ?? 6);
        const topics = await provider.generateTopics(profile, goal, count);
        incrementGenerateCount(user.id, requiredCredits);
        send(res, 200, { topics, creditsDeducted: requiredCredits, usage: userPayload(findUserById(user.id)!) });
      } catch (err) {
        sendError(res, 503, `无法生成：${err instanceof Error ? err.message : "AI 服务不可用"}`);
      } finally {
        releaseUserCredits(user.id, requiredCredits);
      }
      return;
    }

    if (method === "POST" && pathname === "/api/generate/note") {
      const user = authUser(req);
      if (!checkRateLimit(`gen:${user.id}`, 60, 60 * 1000)) {
        return sendError(res, 429, "生成请求过于频繁，请稍候再试");
      }
      const plan = user.plan as Plan;
      const requiredCredits = FEATURE_CREDITS.writer; // 15 积分
      if (!reserveUserCredits(user, requiredCredits)) {
        return sendError(res, 402, `积分不足（生成笔记成稿需 ${requiredCredits} 积分），请升级套餐或补充积分`);
      }
      try {
        const body = await readJson(req);
        const provider = new PoolProvider(plan, body.model);
        const profile = (body.profile ?? {}) as never;
        const goal = body.goal as never;
        const topicTitle = String(body.topicTitle ?? "");
        const rawCase = body.caseTemplate;
        const caseTemplate =
          rawCase && typeof rawCase === "object"
            ? (rawCase as CaseTemplate)
            : undefined;
        const note = await provider.generateNote(
          profile,
          goal,
          topicTitle,
          caseTemplate,
        );
        incrementGenerateCount(user.id, requiredCredits);
        send(res, 200, { note, creditsDeducted: requiredCredits, usage: userPayload(findUserById(user.id)!) });
      } catch (err) {
        sendError(res, 503, `无法生成：${err instanceof Error ? err.message : "AI 服务不可用"}`);
      } finally {
        releaseUserCredits(user.id, requiredCredits);
      }
      return;
    }

    // SSE 流式生成接口：打字机式逐步推送正文，自动容灾降级
    if (method === "POST" && pathname === "/api/generate/note/stream") {
      const user = authUser(req);
      if (!checkRateLimit(`gen:${user.id}`, 60, 60 * 1000)) {
        return sendError(res, 429, "生成请求过于频繁，请稍候再试");
      }
      const plan = user.plan as Plan;
      const requiredCredits = FEATURE_CREDITS.writer; // 15 积分
      if (!reserveUserCredits(user, requiredCredits)) {
        return sendError(res, 402, `积分不足（生成笔记成稿需 ${requiredCredits} 积分），请升级套餐或补充积分`);
      }

      let body: Record<string, unknown>;
      try {
        body = await readJson(req);
      } catch (err) {
        releaseUserCredits(user.id, requiredCredits);
        throw err;
      }

      const provider = new PoolProvider(plan, body.model);
      const profile = (body.profile ?? {}) as never;
      const goal = body.goal as never;
      const topicTitle = String(body.topicTitle ?? "");
      const rawCase = body.caseTemplate;
      const caseTemplate =
        rawCase && typeof rawCase === "object"
          ? (rawCase as CaseTemplate)
          : undefined;

      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        ...CORS,
      });

      try {
        const note = await provider.generateNote(
          profile,
          goal,
          topicTitle,
          caseTemplate,
        );
        incrementGenerateCount(user.id, requiredCredits);

        const fullText = note.bodyText;
        const chunkSize = 15;
        for (let i = 0; i < fullText.length; i += chunkSize) {
          const slice = fullText.slice(i, i + chunkSize);
          res.write(`event: chunk\ndata: ${JSON.stringify({ delta: slice })}\n\n`);
          await new Promise((resolve) => setTimeout(resolve, 25));
        }

        const freshUser = findUserById(user.id) ?? user;
        res.write(
          `event: done\ndata: ${JSON.stringify({
            note,
            usage: userPayload(freshUser),
          })}\n\n`,
        );
        res.end();
      } catch (err) {
        res.write(
          `event: error\ndata: ${JSON.stringify({
            error: err instanceof Error ? err.message : "流式生成失败",
          })}\n\n`,
        );
        res.end();
      } finally {
        releaseUserCredits(user.id, requiredCredits);
      }
      return;
    }

    // 批量生成（Pro 能力）：一次生成 N 篇完整笔记
    if (method === "POST" && pathname === "/api/generate/batch") {
      const user = authUser(req);
      if (!checkRateLimit(`gen:${user.id}`, 30, 60 * 1000)) {
        return sendError(res, 429, "批量生成请求过于频繁，请稍候再试");
      }
      const plan = user.plan as Plan;
      if (!hasCapability(plan, "content.batch")) {
        return sendError(res, 403, "批量生成是 Pro 功能，请升级套餐");
      }
      const requiredCredits = FEATURE_CREDITS.writer_batch; // 90 积分
      if (!reserveUserCredits(user, requiredCredits)) {
        return sendError(res, 402, `积分不足（批量生成一周需 ${requiredCredits} 积分），请升级套餐或补充积分`);
      }
      try {
        const body = await readJson(req);
        const provider = new PoolProvider(plan, body.model);
        const profile = (body.profile ?? {}) as never;
        const goal = body.goal as never;
        const count = Math.min(Math.max(Number(body.count ?? 7), 1), 7);
        const rawCase = body.caseTemplate;
        const caseTemplate =
          rawCase && typeof rawCase === "object"
            ? (rawCase as CaseTemplate)
            : undefined;
        const topics = await provider.generateTopics(profile, goal, count);
        const notes = [];
        for (const t of topics) {
          notes.push(
            await provider.generateNote(profile, goal, t, caseTemplate),
          );
        }
        incrementGenerateCount(user.id, requiredCredits);
        send(res, 200, { notes, creditsDeducted: requiredCredits, usage: userPayload(findUserById(user.id)!) });
      } catch (err) {
        sendError(res, 503, `无法生成：${err instanceof Error ? err.message : "AI 服务不可用"}`);
      } finally {
        releaseUserCredits(user.id, requiredCredits);
      }
      return;
    }

    // 我的号数据监听：抓取创作者中心笔记数据（自动复盘数据源）
    if (method === "GET" && pathname === "/api/xhs/my-notes") {
      const user = authUser(req);
      try {
        const notes = await collectMyNoteStats(user.id);
        send(res, 200, { notes, connected: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : "采集失败";
        if (message.includes("NEED_CONNECT")) {
          send(res, 200, { notes: [], connected: false, message: "请先连接你的小红书号" });
        } else if (/Page crashed|Target closed|Session closed|Browser has been closed/i.test(message)) {
          sendError(res, 409, "创作者中心页面加载异常，请点击重试");
        } else {
          sendError(res, 409, message);
        }
      }
      return;
    }

    // 轻量检测创作者中心扫码连接状态（轮询时不重载登录页，防止二维码刷新失效）
    if (method === "GET" && pathname === "/api/xhs/my-notes/status") {
      const user = authUser(req);
      try {
        const connected = await checkCreatorLoginStatus(user.id);
        send(res, 200, { connected });
      } catch {
        send(res, 200, { connected: false });
      }
      return;
    }

    if (method === "POST" && pathname === "/api/xhs/my-notes/qr") {
      const user = authUser(req);
      try {
        const result = await getCreatorLoginQr(user.id);
        send(res, 200, result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "二维码获取失败";
        sendError(
          res,
          409,
          /Page crashed|Target closed|Session closed|Browser has been closed/i.test(message)
            ? "创作者中心登录页加载异常，请点击重试"
            : message,
        );
      }
      return;
    }

    // 笔记灵感：优先返回已同步的创作者官方话题；未连接时自动回退至热榜实时提炼话题（免扫码）
    if (method === "GET" && pathname === "/api/xhs/inspiration") {
      const user = optionalAuthUser(req);
      if (user) {
        const connected = await checkCreatorLoginStatus(user.id).catch(() => false);
        const cached = listCreatorInspirations(user.id);
        if (cached.items.length > 0) {
          send(res, 200, {
            items: cached.items,
            connected,
            updatedAt: cached.updatedAt,
            source: "creator",
          });
          return;
        }
        const shared = listCreatorInspirations(0);
        if (shared.items.length > 0) {
          send(res, 200, {
            items: shared.items,
            connected,
            updatedAt: shared.updatedAt,
            source: "shared",
          });
          return;
        }
        const hot = getHotPostInspirations();
        send(res, 200, {
          items: hot.items,
          connected,
          updatedAt: hot.updatedAt,
          source: hot.items.length > 0 ? "hotposts" : "builtin",
        });
        return;
      }

      const shared = listCreatorInspirations(0);
      if (shared.items.length > 0) {
        send(res, 200, {
          items: shared.items,
          connected: false,
          updatedAt: shared.updatedAt,
          source: "shared",
        });
        return;
      }
      const hot = getHotPostInspirations();
      send(res, 200, {
        items: hot.items,
        connected: false,
        updatedAt: hot.updatedAt,
        source: hot.items.length > 0 ? "hotposts" : "builtin",
      });
      return;
    }

    // 笔记灵感：免个人扫码，基于全站热榜刷新热门话题与主题
    if (method === "POST" && pathname === "/api/xhs/inspiration/refresh-hot") {
      const current = getHotPostInspirations();
      const stale = !current.updatedAt || Date.now() - current.updatedAt > 2 * 60_000;
      if (stale || current.items.length === 0) {
        try {
          await syncHotPosts();
        } catch (err) {
          if (current.items.length === 0) {
            const message = err instanceof Error ? err.message : "热榜热门话题采集失败";
            return sendError(res, 409, message);
          }
        }
      }
      const latest = getHotPostInspirations();
      send(res, 200, {
        items: latest.items,
        connected: false,
        updatedAt: latest.updatedAt,
        source: latest.items.length > 0 ? "hotposts" : "builtin",
      });
      return;
    }

    // 笔记灵感：从创作者中心实时抓取官方热门话题与活动并落库
    if (method === "POST" && pathname === "/api/xhs/inspiration/sync") {
      const user = authUser(req);
      try {
        const items = await collectCreatorInspirations(user.id);
        const updatedAt = replaceCreatorInspirations(user.id, items);
        send(res, 200, {
          items,
          connected: true,
          updatedAt,
          source: "creator",
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "官方话题同步失败";
        if (message.includes("NEED_CONNECT")) {
          send(res, 200, {
            items: [],
            connected: false,
            updatedAt: null,
            source: "builtin",
            message: "请先扫码连接你的小红书创作者中心",
          });
        } else if (/Page crashed|Target closed|Session closed|Browser has been closed/i.test(message)) {
          sendError(res, 409, "创作者中心页面加载异常，请点击重试");
        } else {
          sendError(res, 409, message);
        }
      }
      return;
    }

    // 自动发布前置：保存高清图资产（按用户/笔记隔离存盘）
    if (method === "POST" && pathname?.match(/^\/api\/notes\/([0-9a-zA-Z_-]+)\/assets$/)) {
      const user = authUser(req);
      const noteId = pathname.match(/^\/api\/notes\/([0-9a-zA-Z_-]+)\/assets$/)![1];
      const assetBody = await readJson(req);
      const images = Array.isArray(assetBody.images) ? (assetBody.images as string[]).slice(0, 10) : [];
      if (images.length === 0) return sendError(res, 400, "缺少图片数据");
      try {
        const saved = savePublishAssets(user.id, noteId, images);
        send(res, 200, { saved });
      } catch (err) {
        sendError(res, 400, err instanceof Error ? err.message : "图片保存失败");
      }
      return;
    }

    // 自动发布：浏览器驱动创作者中心完成发布/存草稿（不消耗生成额度）
    if (method === "POST" && pathname === "/api/xhs/auto-publish") {
      const user = authUser(req);
      const pubBody = await readJson(req);
      const pubNoteId = String(pubBody.noteId ?? "").replace(/[^0-9a-zA-Z_-]/g, "");
      const pubMode = pubBody.mode === "draft" ? "draft" : "publish";
      if (!pubNoteId) return sendError(res, 400, "缺少笔记 ID");
      const assetImages = loadPublishAssets(user.id, pubNoteId);
      const pubTitle = String(pubBody.title ?? "").slice(0, 20);
      const pubBodyText = String(pubBody.body ?? "");
      const pubTags = Array.isArray(pubBody.tags) ? (pubBody.tags as string[]).slice(0, 10) : [];
      if (pubMode === "publish" && assetImages.length === 0 && !pubBodyText.trim()) {
        return sendError(res, 400, "没有可发布的内容（无图片且正文为空）");
      }
      try {
        const result = await publishNoteViaCreator({
          title: pubTitle || "未命名笔记",
          body: pubBodyText,
          tags: pubTags,
          images: assetImages.map((f) => `data:image/png;base64,${f.toString("base64")}`),
          mode: pubMode,
        }, user.id);
        if (!result.ok && result.message === "NEED_CONNECT") {
          return sendError(res, 409, "请先在「账号设置 → 数据自动同步」扫码连接你的小红书号");
        }
        send(res, 200, result);
      } catch (err) {
        sendError(res, 409, err instanceof Error ? err.message : "自动发布失败");
      }
      return;
    }

    // 评论分析：登录态采集笔记评论区并本地分析（不消耗生成额度）
    if (method === "GET" && pathname === "/api/xhs/comments") {
      authUser(req);
      const noteId = url.searchParams.get("noteId") ?? "";
      if (!/^[0-9a-f]{24}$/.test(noteId)) {
        return sendError(res, 400, "无效的笔记 ID");
      }
      try {
        const comments = await collectNoteComments(noteId);
        const { analyzeComments } = await import("../src/domain/xhs/comments");
        send(res, 200, { analysis: analyzeComments(comments) });
      } catch (err) {
        sendError(res, 409, err instanceof Error ? err.message : "评论采集失败");
      }
      return;
    }

    // 服务端渲染：封面 / 排版方案 → 3:4 PNG（登录即可用，纯本地渲染不消耗生成额度）
    if (method === "POST" && pathname === "/api/render") {
      authUser(req);
      const body = await readJson(req);
      let payload;
      try {
        payload = parseRenderPayload(body);
      } catch (err) {
        return sendError(res, 400, err instanceof Error ? err.message : "无效的渲染输入");
      }
      try {
        const images = await renderPayload(payload);
        send(res, 200, { images });
      } catch (err) {
        sendError(res, 500, `渲染失败：${err instanceof Error ? err.message : "未知错误"}`);
      }
      return;
    }

    // xhs-* 工具族：统一入口，服务端鉴权 + 扣额度
    const toolMatch = pathname.match(/^\/api\/tools\/([a-z-]+)$/);
    if (method === "POST" && toolMatch) {
      const toolId = toolMatch[1];
      if (!isToolId(toolId)) {
        return sendError(res, 404, "未知工具");
      }
      const user = authUser(req);
      const plan = user.plan as Plan;
      const body = await readJson(req);
      const engine = getToolMeta(toolId).engine;
      const isAiTool = engine === "ai" || engine === "free+ai";
      const requiredCredits = isAiTool ? getFeatureCreditAmount(toolId) : 0;
      let call: ToolCall;
      try {
        call = parseToolCall(toolId, body.input);
      } catch (err) {
        return sendError(res, 400, err instanceof Error ? err.message : "无效的工具输入");
      }
      if (isAiTool) {
        if (!reserveUserCredits(user, requiredCredits)) {
          return sendError(res, 402, `积分不足（本次调用需 ${requiredCredits} 积分），请升级套餐或补充积分`);
        }
        try {
          const provider = new PoolProvider(plan, body.model);
          const result = await provider.runTool(call);
          incrementGenerateCount(user.id, requiredCredits);
          send(res, 200, { result, creditsDeducted: requiredCredits, usage: userPayload(findUserById(user.id)!) });
        } catch (err) {
          sendError(res, 503, `无法生成：${err instanceof Error ? err.message : "AI 服务不可用"}`);
        } finally {
          releaseUserCredits(user.id, requiredCredits);
        }
      } else {
        const result = await LOCAL_PROVIDER.runTool(call);
        send(res, 200, { result, creditsDeducted: 0, usage: userPayload(findUserById(user.id)!) });
      }
      return;
    }

    // AI 爆款案例拆解（从热榜或输入文本/链接提炼结构）
    if (method === "POST" && pathname === "/api/cases/extract") {
      const user = authUser(req);
      const body = await readJson(req);
      const caseDomain = await import("../src/domain/case");
      const title = String(body.title ?? "").trim();
      const content = String(body.content ?? "").trim();
      const categoryLabel = String(body.categoryLabel ?? "小红书爆款").trim();
      const rawSourceUrl = String(body.sourceUrl ?? "").trim();
      const sourceUrl = rawSourceUrl || caseDomain.extractUrlFromText(`${title} ${content}`) || "";
      const authorName = String(body.authorName ?? "").trim();
      const heatScore = Number(body.heatScore ?? 88);
      const rawNoteId = String(body.sourceNoteId ?? "").trim();
      const sourceNoteId = rawNoteId || (sourceUrl ? caseDomain.extractNoteIdFromUrl(sourceUrl) : undefined);
      const sourceCategory = String(body.sourceCategory ?? "").trim() || undefined;

      if (!title && !content) {
        return sendError(res, 400, "标题或正文内容不能为空");
      }

      const resolvedTitle = caseDomain.resolveExtractedCaseName(title, content, categoryLabel);

      const plan = user.plan as Plan;
      if (getPoolModels().length === 0) {
        // 未配置官方模型：降级使用本地确定性拆解（不扣积分）
        const extracted = caseDomain.extractCaseLocal({
          title: resolvedTitle,
          body: content,
          categoryLabel,
          heatScore,
          sourceUrl: sourceUrl || undefined,
          authorName,
          sourceNoteId,
          sourceCategory,
        });
        send(res, 200, { caseTemplate: extracted, creditsDeducted: 0 });
        return;
      }

      const requiredCredits = FEATURE_CREDITS.case_extract; // 5 积分
      if (!reserveUserCredits(user, requiredCredits)) {
        return sendError(res, 402, `积分不足（案例结构拆解需 ${requiredCredits} 积分），请升级套餐或补充积分`);
      }

      try {
        const EXTRACT_SYSTEM = `你是小红书内容爆款结构拆解专家。请深度分析提供的小红书笔记，提炼出可复用的文案骨架模板。
只输出严格合法的 JSON，不要输出任何其它字符或 Markdown 代码块以外的内容：
{
  "description": "一句话说明这个结构的核心逻辑与适用场景（可点明结构类型，如痛点反转型/平价避坑型/保姆级干货型）",
  "hook": "黄金3秒开头钩子模板，必须包含 {product} 或 {audience} 占位符",
  "outline": ["· 步骤一：...", "· 步骤二：...", "· 步骤三：...", "· 步骤四：..."],
  "writingTips": "针对该结构的写作与语气技巧（如口语化、短句交错、评论区互动话术）",
  "why": "深度剖析为什么这篇笔记能爆（用户心理、停留动机、互动触发点）",
  "reusable": "提炼 1-2 条最核心的可迁移复用规律",
  "avoid": "提醒 1-2 个使用该结构容易踩雷的误区",
  "goals": ["种草", "教程"]
}
要求：
1. hook 必须包含 {product}（代表产品/主题）或 {audience}（代表目标人群）占位符。
2. outline 为 3-5 个段落步骤，每条以 '· ' 开头。
3. goals 只能在 ["种草", "教程", "避坑", "测评", "清单", "探店", "经验分享"] 中选择 1-3 个。`;

        const provider = new PoolProvider(plan, undefined);
        const chatPrompt = `请拆解这篇小红书笔记：
【标题】：${resolvedTitle}
【正文/描述】：${content || "（无详细正文，请依据爆款标题与赛道属性进行深度骨架提炼）"}
【分类赛道】：${categoryLabel}`;

        const rawResult = await (provider as any).chat([
          { role: "system", content: EXTRACT_SYSTEM },
          { role: "user", content: chatPrompt },
        ]);
        const jsonHelper = await import("../src/providers/json");
        const parsed = jsonHelper.extractJson(rawResult) as Record<string, unknown> | null;
        if (!parsed || !parsed.hook) {
          throw new Error("模型返回结构不完整");
        }

        const outlineArr = jsonHelper.asStringArray(parsed.outline);
        const goalsArr = jsonHelper.asStringArray(parsed.goals);
        const generatedCase: CaseTemplate = {
          id: `extracted-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: resolvedTitle,
          description: String(parsed.description || "爆款结构提炼").trim(),
          exampleTitle: resolvedTitle,
          track: categoryLabel,
          hook: String(parsed.hook).trim(),
          outline: outlineArr.length > 0 ? outlineArr : ["· 步骤一：痛点引入", "· 步骤二：核心解法", "· 步骤三：行动建议"],
          writingTips: String(parsed.writingTips || "短句交错，口语化表达").trim(),
          why: String(parsed.why || "直击痛点，高共鸣").trim(),
          reusable: String(parsed.reusable || "痛点+解法三段式").trim(),
          avoid: String(parsed.avoid || "避免夸大宣传").trim(),
          goals: (goalsArr.length > 0 ? goalsArr : ["种草"]) as any,
          heat: Math.min(100, Math.max(70, Math.round(heatScore > 1000 ? 90 + Math.log10(heatScore) : heatScore))),
          builtin: false,
          sourceTitle: resolvedTitle,
          sourceUrl: sourceUrl || undefined,
          sourceAuthor: authorName,
          sourceHeat: heatScore,
          sourceNoteId,
          sourceCategory,
        };

        incrementGenerateCount(user.id, requiredCredits);
        send(res, 200, {
          caseTemplate: generatedCase,
          creditsDeducted: requiredCredits,
          usage: userPayload(findUserById(user.id)!),
        });
        return;
      } catch (_extractErr) {
        // 大模型提取失败时无缝降级为本地规则提炼，保证业务不中断（不扣积分）
        const fallback = caseDomain.extractCaseLocal({
          title: resolvedTitle,
          body: content,
          categoryLabel,
          heatScore,
          sourceUrl: sourceUrl || undefined,
          authorName,
          sourceNoteId,
          sourceCategory,
        });
        send(res, 200, { caseTemplate: fallback, creditsDeducted: 0 });
        return;
      } finally {
        releaseUserCredits(user.id, requiredCredits);
      }
    }

    // ---- Stripe 正式支付接入（Checkout 创建 → 回跳核验 → Webhook 异步兜底） ----
    function fulfillStripeOrder(
      orderId: string,
      tradeNo: string,
      periodRaw: string,
    ): { alreadyPaid: boolean; userId: number } {
      const order = findOrder(orderId);
      if (!order) {
        throw Object.assign(new Error("订单不存在"), { status: 404 });
      }
      if (order.status === "paid") {
        return { alreadyPaid: true, userId: order.user_id };
      }
      markOrderPaidWithTradeNo(order.id, tradeNo);
      const months = getPeriod(isBillingPeriod(periodRaw) ? periodRaw : "monthly").months;
      const oldSub = latestActiveSubscription(order.user_id);
      const now = Date.now();
      if (oldSub && oldSub.plan === order.plan) {
        extendSubscription(oldSub.id, expiresFrom(Math.max(oldSub.expires_at, now), months));
      } else {
        if (oldSub) expireSubscription(oldSub.id);
        createSubscription(order.user_id, order.plan, expiresFrom(now, months));
      }
      setUserPlan(order.user_id, order.plan);
      setGenerateCount(order.user_id, 0);
      return { alreadyPaid: false, userId: order.user_id };
    }

    if (method === "POST" && pathname === "/api/billing/stripe/checkout") {
      const stripe = getStripeConfig();
      if (!stripe) {
        return sendError(res, 503, "Stripe 支付尚未配置（缺少有效 STRIPE_SECRET_KEY），请联系管理员");
      }
      const user = authUser(req);
      const body = await readJson(req);
      const plan = String(body.plan ?? "") as Plan;
      if (!isPurchasablePlan(plan)) {
        return sendError(res, 400, "该套餐暂不支持购买");
      }
      const period = String(body.period ?? "monthly");
      if (!isBillingPeriod(period)) {
        return sendError(res, 400, "无效的订阅周期");
      }
      const orderId = newOrderId();
      const amount = stripePriceCents(period);
      const expireAt = Date.now() + 30 * 60 * 1000;
      createOrderWithDetails(orderId, user.id, plan, amount, "USD", "stripe", expireAt);
      cancelExpiredOrders();

      const origin = resolveAppOrigin(req);
      try {
        const session = await createCheckoutSession({
          secretKey: stripe.secretKey,
          productName: `薯光 Pro · ${getPeriod(period).label}`,
          amountCents: amount,
          orderId,
          userId: user.id,
          customerEmail: user.email,
          plan,
          period,
          successUrl: `${origin}/?stripe_success=1&session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${origin}/?stripe_cancel=1`,
        });
        send(res, 200, { orderId, sessionId: session.id, url: session.url });
      } catch (err) {
        sendError(
          res,
          502,
          `Stripe 收银台创建失败：${err instanceof Error ? err.message : "上游异常"}`,
        );
      }
      return;
    }

    // Stripe 回跳验证：前端从 success_url 返回后调用，服务端查 Stripe 会话并履约（幂等）
    if (method === "POST" && pathname === "/api/billing/stripe/verify") {
      const stripe = getStripeConfig();
      if (!stripe) {
        return sendError(res, 503, "Stripe 支付尚未配置，请联系管理员");
      }
      const user = authUser(req);
      const body = await readJson(req);
      const sessionId = String(body.sessionId ?? "").trim();
      if (!sessionId || !/^cs_(?:live|test)_[a-zA-Z0-9_]+$/.test(sessionId)) {
        return sendError(res, 400, "无效的 Stripe 会话 ID");
      }
      let session;
      try {
        session = await retrieveCheckoutSession(stripe.secretKey, sessionId);
      } catch (err) {
        return sendError(
          res,
          502,
          `Stripe 会话查询失败：${err instanceof Error ? err.message : "上游异常"}`,
        );
      }
      if (session.userId !== user.id) {
        return sendError(res, 403, "会话归属校验失败");
      }
      const order = session.orderId ? findOrder(session.orderId) : undefined;
      if (!order || order.user_id !== user.id) {
        return sendError(res, 404, "订单不存在");
      }
      if (order.status === "paid") {
        return send(res, 200, { user: userPayload(findUserById(user.id)!), alreadyPaid: true });
      }
      if (session.paymentStatus !== "paid") {
        return sendError(res, 402, "Stripe 会话尚未支付完成");
      }
      if (session.currency !== "usd" || session.amountTotal < order.amount) {
        return sendError(res, 400, "Stripe 支付金额或币种校验不匹配");
      }
      fulfillStripeOrder(order.id, `stripe_${session.id}`, session.period);
      send(res, 200, { user: userPayload(findUserById(user.id)!), message: "Stripe 支付成功，订阅已开通" });
      return;
    }

    // Stripe Webhook 异步通知（需配置 STRIPE_WEBHOOK_SECRET 验签，防未回跳丢单）
    if (method === "POST" && pathname === "/api/billing/stripe/webhook") {
      const webhookSecret = getStripeWebhookSecret();
      if (!webhookSecret) {
        return sendError(res, 501, "未配置 STRIPE_WEBHOOK_SECRET");
      }
      const rawBody = await readRawBody(req, 1024 * 1024);
      const sig = String(req.headers["stripe-signature"] ?? "");
      let event;
      try {
        event = verifyStripeWebhookEvent(rawBody, sig, webhookSecret);
      } catch (err) {
        return sendError(res, 400, err instanceof Error ? err.message : "Webhook 验签失败");
      }
      if (event.type === "checkout.session.completed") {
        const obj = event.data.object;
        const meta = (obj.metadata ?? {}) as Record<string, string>;
        const orderId = String(meta.orderId ?? obj.client_reference_id ?? "");
        const sessionId = String(obj.id ?? "");
        const paymentStatus = String(obj.payment_status ?? "");
        const currency = String(obj.currency ?? "usd").toLowerCase();
        const amountTotal = Number(obj.amount_total ?? 0);
        const period = String(meta.period ?? "monthly");
        if (orderId && paymentStatus === "paid") {
          const order = findOrder(orderId);
          if (order && currency === "usd" && amountTotal >= order.amount) {
            fulfillStripeOrder(order.id, `stripe_${sessionId}`, period);
          }
        }
      }
      send(res, 200, { received: true });
      return;
    }

    // ---- 团队协作与审核（Team 功能） ----

    if (method === "POST" && pathname === "/api/teams") {
      const user = authUser(req);
      teamGuard(user);
      const body = await readJson(req);
      const name = String(body.name ?? "").trim();
      if (!name) return sendError(res, 400, "团队名称不能为空");
      send(res, 200, { team: createTeam(name, user.id) });
      return;
    }

    if (method === "GET" && pathname === "/api/teams") {
      const user = authUser(req);
      teamGuard(user);
      send(res, 200, { teams: listTeamsByUser(user.id) });
      return;
    }

    const membersMatch = pathname.match(/^\/api\/teams\/(\d+)\/members$/);
    if (method === "POST" && membersMatch) {
      const user = authUser(req);
      teamGuard(user);
      const teamId = Number(membersMatch[1]);
      if (!isTeamAdmin(teamId, user.id)) {
        return sendError(res, 403, "只有管理员能添加成员");
      }
      const body = await readJson(req);
      const email = String(body.email ?? "").trim().toLowerCase();
      const target = findUserByEmail(email);
      if (!target) return sendError(res, 404, "用户不存在（需先注册）");
      addMember(teamId, target.id, "member");
      send(res, 200, { ok: true });
      return;
    }

    if (method === "GET" && membersMatch) {
      const user = authUser(req);
      teamGuard(user);
      const teamId = Number(membersMatch[1]);
      if (!findMember(teamId, user.id)) {
        return sendError(res, 403, "非团队成员");
      }
      send(res, 200, { members: listMembers(teamId) });
      return;
    }

    // 团队共享内容
    const teamNotesMatch = pathname.match(/^\/api\/teams\/(\d+)\/notes$/);
    if (method === "POST" && teamNotesMatch) {
      const user = authUser(req);
      teamGuard(user);
      const teamId = Number(teamNotesMatch[1]);
      if (!findMember(teamId, user.id)) {
        return sendError(res, 403, "非团队成员");
      }
      const body = await readJson(req);
      const title = String(body.title ?? "").trim();
      const bodyText = String(body.body ?? "").trim();
      if (!title || !bodyText) {
        return sendError(res, 400, "标题和内容不能为空");
      }
      const tags = Array.isArray(body.tags)
        ? body.tags.filter((t): t is string => typeof t === "string")
        : [];
      const note = createTeamNote(teamId, user.id, {
        title,
        body: bodyText,
        tags,
        track: String(body.track ?? ""),
        goal: String(body.goal ?? ""),
        coverText: String(body.coverText ?? ""),
      });
      send(res, 200, { note });
      return;
    }

    if (method === "GET" && teamNotesMatch) {
      const user = authUser(req);
      teamGuard(user);
      const teamId = Number(teamNotesMatch[1]);
      if (!findMember(teamId, user.id)) {
        return sendError(res, 403, "非团队成员");
      }
      send(res, 200, { notes: listTeamNotes(teamId) });
      return;
    }

    // ---- 管理后台 ----

    if (method === "POST" && pathname === "/api/admin/login") {
      const ip = getClientIp(req);
      if (!checkRateLimit(`admin-login:${ip}`, 15, 5 * 60 * 1000)) {
        return sendError(res, 429, "管理登录尝试过于频繁，请 5 分钟后再试");
      }
      const body = await readJson(req);
      if (!verifyAdminPassword(String(body.password ?? ""), ADMIN_PASSWORD)) {
        return sendError(res, 401, "管理密码错误");
      }
      const token = newToken();
      adminTokens.add(token);
      send(res, 200, { token });
      return;
    }

    if (method === "GET" && pathname === "/api/admin/stats") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const rev = totalRevenueByCurrency();
      send(res, 200, {
        users: countUsers(),
        paidUsers: countPaidUsers(),
        orders: countOrders(),
        revenue: totalRevenue(),
        revenueUsd: rev.usd,
        revenueCny: rev.cny,
      });
      return;
    }

    if (method === "GET" && pathname === "/api/admin/users") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const users = listUsers().map((u) => {
        const sub = latestActiveSubscription(u.id);
        const quota = getUserQuota(u);
        const creditsUsed = Math.round(u.generate_count * 10) / 10;
        return {
          id: u.id,
          email: u.email,
          plan: u.plan,
          generateCount: creditsUsed,
          quota,
          remaining: Math.max(0, Math.round((quota - creditsUsed) * 10) / 10),
          quotaOverride: u.quota_override ?? null,
          createdAt: u.created_at,
          subscriptionExpiresAt: sub ? sub.expires_at : null,
        };
      });
      send(res, 200, { users });
      return;
    }

    // 管理员快捷设置指定用户套餐与额度
    const adminUserPlanMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/plan$/);
    if (method === "POST" && adminUserPlanMatch) {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const targetUserId = Number(adminUserPlanMatch[1]);
      const body = await readJson(req);
      const plan = String(body.plan ?? "pro") as Plan;
      if (!VALID_PLANS.includes(plan)) {
        return sendError(res, 400, "无效的套餐");
      }
      const months = Number(body.months ?? 12);
      const targetUser = findUserById(targetUserId);
      if (!targetUser) return sendError(res, 404, "用户不存在");

      const oldSub = latestActiveSubscription(targetUserId);
      if (oldSub) expireSubscription(oldSub.id);
      if (plan !== "free") {
        createSubscription(targetUserId, plan, expiresFrom(Date.now(), months));
      }
      setUserPlan(targetUserId, plan);
      setGenerateCount(targetUserId, 0);
      send(res, 200, {
        ok: true,
        user: userPayload(findUserById(targetUserId)!),
        message: `用户（${targetUser.email}）已调整为 ${plan} 套餐`,
      });
      return;
    }

    if (method === "GET" && pathname === "/api/admin/xhs/status") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      send(res, 200, await getXhsLoginStatus());
      return;
    }

    if (method === "POST" && pathname === "/api/admin/xhs/login-qr") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      send(res, 200, await getXhsLoginQrCode());
      return;
    }

    if (method === "POST" && pathname === "/api/admin/hot-posts/sync") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      send(res, 200, await syncHotPosts());
      return;
    }

    if (method === "POST" && pathname === "/api/admin/inspiration/sync") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      try {
        const items = await collectCreatorInspirations();
        const updatedAt = replaceCreatorInspirations(0, items);
        send(res, 200, { ok: true, count: items.length, updatedAt });
      } catch (err) {
        const message = err instanceof Error ? err.message : "官方话题同步失败";
        sendError(res, 409, message.includes("NEED_CONNECT") ? "管理端采集会话未登录创作者中心" : message);
      }
      return;
    }

    const quotaMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/quota$/);
    if (method === "POST" && quotaMatch) {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const id = Number(quotaMatch[1]);
      const targetUser = findUserById(id);
      if (!targetUser) return sendError(res, 404, "用户不存在");
      const body = await readJson(req);

      if (body.quota !== undefined) {
        if (body.quota === null) {
          setUserQuotaOverride(id, null);
        } else {
          const nextQuota = Number(body.quota);
          if (!Number.isFinite(nextQuota) || nextQuota < 0) {
            return sendError(res, 400, "无效的额度");
          }
          setUserQuotaOverride(id, Math.round(nextQuota));
        }
      }

      if (body.used !== undefined || body.count !== undefined) {
        const used = Number(body.used ?? body.count);
        if (!Number.isFinite(used) || used < 0) {
          return sendError(res, 400, "无效的已用额度");
        }
        setGenerateCount(id, Math.round(used * 10) / 10);
      }

      send(res, 200, { ok: true, user: userPayload(findUserById(id)!) });
      return;
    }

    // ---- 官方模型 API 池管理（后台） ----
    if (method === "GET" && pathname === "/api/admin/model-apis") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const apis = listModelApis().map((a) => ({
        ...a,
        apiKey: a.apiKey ? `${a.apiKey.slice(0, 6)}…` : "",
      }));
      send(res, 200, { apis });
      return;
    }

    if (method === "POST" && pathname === "/api/admin/model-apis") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const body = await readJson(req);
      const name = String(body.name ?? "").trim();
      const baseUrl = String(body.baseUrl ?? "").trim();
      const models = Array.isArray(body.models)
        ? (body.models as unknown[]).map((x) => String(x).trim()).filter(Boolean)
        : String(body.models ?? "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
      if (!name || !baseUrl || models.length === 0) {
        return sendError(res, 400, "名称、接口地址、模型列表均必填");
      }
      const api = createModelApi({
        name,
        baseUrl,
        apiKey: String(body.apiKey ?? "").trim(),
        models,
        enabled: body.enabled !== false,
      });
      send(res, 200, {
        api: {
          ...api,
          apiKey: api.apiKey ? `${api.apiKey.slice(0, 6)}…` : "",
        },
      });
      return;
    }

    const modelApiCheckMatch = pathname.match(/^\/api\/admin\/model-apis\/(\d+)\/check$/);
    if (method === "POST" && modelApiCheckMatch) {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const api = await checkModelApi(Number(modelApiCheckMatch[1]));
      if (!api) return sendError(res, 404, "接口不存在");
      send(res, 200, { api: { ...api, apiKey: api.apiKey ? `${api.apiKey.slice(0, 6)}…` : "" } });
      return;
    }

    const modelApiMatch = pathname.match(/^\/api\/admin\/model-apis\/(\d+)$/);
    if (modelApiMatch) {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const id = Number(modelApiMatch[1]);
      if (method === "PUT" || method === "POST") {
        const body = await readJson(req);
        const patch: Record<string, unknown> = {};
        if (body.name !== undefined) patch.name = String(body.name);
        if (body.baseUrl !== undefined) patch.baseUrl = String(body.baseUrl);
        if (body.apiKey !== undefined && String(body.apiKey).trim() !== "" && !String(body.apiKey).includes("…")) {
          patch.apiKey = String(body.apiKey);
        }
        if (body.models !== undefined) {
          patch.models = Array.isArray(body.models)
            ? (body.models as unknown[]).map((x) => String(x).trim()).filter(Boolean)
            : String(body.models).split(",").map((s) => s.trim()).filter(Boolean);
        }
        if (body.enabled !== undefined) patch.enabled = Boolean(body.enabled);
        const api = updateModelApi(id, patch);
        if (!api) return sendError(res, 404, "接口不存在");
        send(res, 200, { api: { ...api, apiKey: api.apiKey ? `${api.apiKey.slice(0, 6)}…` : "" } });
        return;
      }
      if (method === "DELETE") {
        const ok = deleteModelApi(id);
        if (!ok) return sendError(res, 404, "接口不存在");
        send(res, 200, { ok: true });
        return;
      }
    }

    if (method === "POST" && pathname === "/api/admin/model-apis/check-all") {
      if (!authAdmin(req)) return sendError(res, 401, "无管理权限");
      const total = await checkAllModelApis();
      send(res, 200, { checked: total });
      return;
    }

    sendError(res, 404, "接口不存在");
  } catch (err) {
    const status =
      err instanceof Error && "status" in err
        ? (err as Error & { status: number }).status
        : 500;
    const message = err instanceof Error ? err.message : "服务器错误";
    sendError(res, status, message);
  }
}

const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    sendError(res, 500, err instanceof Error ? err.message : "服务器错误");
  });
});

const stopHotPostScheduler = startHotPostScheduler();

/** 停止定时任务和内置浏览器后退出进程。 */
async function shutdown(): Promise<void> {
  stopHotPostScheduler();
  await closeXhsBrowser().catch(() => undefined);
  server.close(() => process.exit(0));
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

server.listen(PORT, () => {
  console.log(`Rednote Studio server listening on http://localhost:${PORT}`);
  if (ADMIN_PASSWORD === "admin123") {
    console.log("[warn] 使用默认管理密码 admin123，生产环境请设置 ADMIN_PASSWORD 环境变量");
  }
});
