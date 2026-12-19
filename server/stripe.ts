import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Stripe Checkout 集成（REST 直连，不引 SDK）。
 * 支持双保险履约：
 * 1. 用户支付后回跳前端 → POST /api/billing/stripe/verify 主动向 Stripe 查询会话履约；
 * 2. 配置 STRIPE_WEBHOOK_SECRET 后，POST /api/billing/stripe/webhook 验签接收异步事件兜底。
 */
const STRIPE_API = "https://api.stripe.com/v1";

export interface StripeConfig {
  secretKey: string;
}

export function getStripeConfig(): StripeConfig | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  if (!secretKey.startsWith("sk_live_") && !secretKey.startsWith("sk_test_")) {
    return null;
  }
  return { secretKey };
}

export function getStripeWebhookSecret(): string | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  return secret || null;
}

function formEncode(data: Record<string, string>): string {
  return Object.entries(data)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

async function stripeRequest<T>(
  secretKey: string,
  method: "GET" | "POST",
  path: string,
  data?: Record<string, string>,
): Promise<T> {
  const res = await fetch(`${STRIPE_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(data ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: data ? formEncode(data) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = json.error as { message?: string } | undefined;
    throw new Error(err?.message || `Stripe 请求失败 (${res.status})`);
  }
  return json as T;
}

export interface CheckoutInput {
  secretKey: string;
  productName: string;
  /** 单位：分（USD） */
  amountCents: number;
  orderId: string;
  userId: number;
  customerEmail?: string;
  plan: string;
  period: string;
  successUrl: string;
  cancelUrl: string;
}

export interface StripeSession {
  id: string;
  url: string;
  paymentStatus: string;
}

export async function createCheckoutSession(input: CheckoutInput): Promise<StripeSession> {
  const params: Record<string, string> = {
    mode: "payment",
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    client_reference_id: input.orderId,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(input.amountCents),
    "line_items[0][price_data][product_data][name]": input.productName,
    "metadata[orderId]": input.orderId,
    "metadata[userId]": String(input.userId),
    "metadata[plan]": input.plan,
    "metadata[period]": input.period,
    customer_creation: "always",
  };
  if (input.customerEmail) {
    params.customer_email = input.customerEmail;
  }
  const session = await stripeRequest<Record<string, unknown>>(
    input.secretKey,
    "POST",
    "/checkout/sessions",
    params,
  );
  return {
    id: String(session.id),
    url: String(session.url),
    paymentStatus: String(session.payment_status ?? "unpaid"),
  };
}

export interface RetrievedStripeSession extends StripeSession {
  orderId: string;
  userId: number;
  plan: string;
  period: string;
  amountTotal: number;
  currency: string;
}

export async function retrieveCheckoutSession(
  secretKey: string,
  sessionId: string,
): Promise<RetrievedStripeSession> {
  const s = await stripeRequest<Record<string, unknown>>(
    secretKey,
    "GET",
    `/checkout/sessions/${encodeURIComponent(sessionId)}`,
  );
  const meta = (s.metadata ?? {}) as Record<string, string>;
  return {
    id: String(s.id),
    url: String(s.url ?? ""),
    paymentStatus: String(s.payment_status ?? "unpaid"),
    orderId: meta.orderId ?? (s.client_reference_id as string) ?? "",
    userId: Number(meta.userId ?? 0),
    plan: meta.plan ?? "",
    period: meta.period ?? "",
    amountTotal: Number(s.amount_total ?? 0),
    currency: String(s.currency ?? "usd").toLowerCase(),
  };
}

export interface StripeWebhookEvent {
  id: string;
  type: string;
  data: {
    object: Record<string, unknown>;
  };
}

/**
 * 校验 Stripe-Signature 请求头（HMAC-SHA256 + 防重放时间窗）。
 */
export function verifyStripeWebhookEvent(
  rawBody: string,
  signatureHeader: string,
  webhookSecret: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): StripeWebhookEvent {
  if (!signatureHeader) {
    throw new Error("缺少 Stripe-Signature 请求头");
  }
  const parts = signatureHeader.split(",").map((s) => s.trim());
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx);
    const v = part.slice(idx + 1);
    if (k === "t") timestamp = v;
    else if (k === "v1" && v) signatures.push(v);
  }
  const tsNum = Number(timestamp);
  if (!timestamp || !Number.isFinite(tsNum) || signatures.length === 0) {
    throw new Error("Stripe-Signature 格式无效");
  }
  if (Math.abs(nowSec - tsNum) > 300) {
    throw new Error("Stripe Webhook 时间戳已过期");
  }

  const expectedHex = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const matched = signatures.some((sig) => {
    try {
      const sigBuf = Buffer.from(sig, "hex");
      return sigBuf.length === expectedBuf.length && timingSafeEqual(sigBuf, expectedBuf);
    } catch {
      return false;
    }
  });
  if (!matched) {
    throw new Error("Stripe Webhook 签名校验失败");
  }

  const parsed = JSON.parse(rawBody) as StripeWebhookEvent;
  if (!parsed || typeof parsed.type !== "string" || !parsed.data?.object) {
    throw new Error("Stripe Webhook 事件结构无效");
  }
  return parsed;
}
