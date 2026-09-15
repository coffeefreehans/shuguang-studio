/**
 * Stripe Checkout 最小集成（REST 直连，不引 SDK）。
 * 自部署环境无法稳定收 webhook，采用「跳转托管收银台 → 回跳后服务端
 * retrieve session 验证支付状态」的激活模式，天然防伪造回调。
 */
const STRIPE_API = "https://api.stripe.com/v1";

export interface StripeConfig {
  secretKey: string;
}

export function getStripeConfig(): StripeConfig | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  return secretKey ? { secretKey } : null;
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
  const session = await stripeRequest<Record<string, unknown>>(
    input.secretKey,
    "POST",
    "/checkout/sessions",
    {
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
    },
  );
  return {
    id: String(session.id),
    url: String(session.url),
    paymentStatus: String(session.payment_status ?? "unpaid"),
  };
}

export async function retrieveCheckoutSession(
  secretKey: string,
  sessionId: string,
): Promise<StripeSession & { orderId: string; userId: number; plan: string; period: string }> {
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
    orderId: meta.orderId ?? s.client_reference_id as string ?? "",
    userId: Number(meta.userId ?? 0),
    plan: meta.plan ?? "",
    period: meta.period ?? "",
  };
}
