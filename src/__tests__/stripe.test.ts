import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  getStripeConfig,
  verifyStripeWebhookEvent,
} from "../../server/stripe";
import {
  generateVerificationCode,
  verifyAdminPassword,
} from "../../server/auth";

describe("Stripe integration & security helpers", () => {
  it("validates STRIPE_SECRET_KEY prefix strictly", () => {
    const prev = process.env.STRIPE_SECRET_KEY;
    try {
      process.env.STRIPE_SECRET_KEY = "";
      expect(getStripeConfig()).toBeNull();

      process.env.STRIPE_SECRET_KEY = "invalid_key_123";
      expect(getStripeConfig()).toBeNull();

      process.env.STRIPE_SECRET_KEY = "sk_test_example123";
      expect(getStripeConfig()).toEqual({ secretKey: "sk_test_example123" });

      process.env.STRIPE_SECRET_KEY = "sk_live_example123";
      expect(getStripeConfig()).toEqual({ secretKey: "sk_live_example123" });
    } finally {
      if (prev === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = prev;
    }
  });

  it("verifies Stripe webhook HMAC signature and rejects tampering or replay", () => {
    const secret = "whsec_test_secret_123";
    const nowSec = 1_700_000_000;
    const payload = JSON.stringify({
      id: "evt_123",
      type: "checkout.session.completed",
      data: { object: { id: "cs_live_abc", payment_status: "paid" } },
    });
    const sig = createHmac("sha256", secret)
      .update(`${nowSec}.${payload}`)
      .digest("hex");

    const event = verifyStripeWebhookEvent(
      payload,
      `t=${nowSec},v1=${sig}`,
      secret,
      nowSec + 10,
    );
    expect(event.type).toBe("checkout.session.completed");
    expect(event.data.object.id).toBe("cs_live_abc");

    expect(() =>
      verifyStripeWebhookEvent(payload, `t=${nowSec},v1=${"0".repeat(64)}`, secret, nowSec),
    ).toThrow("签名校验失败");

    expect(() =>
      verifyStripeWebhookEvent(payload, `t=${nowSec - 600},v1=${sig}`, secret, nowSec),
    ).toThrow("时间戳已过期");
  });

  it("verifies admin password safely and generates 6-digit verification codes", () => {
    expect(verifyAdminPassword("StrongPass!1", "StrongPass!1")).toBe(true);
    expect(verifyAdminPassword("WrongPass", "StrongPass!1")).toBe(false);

    for (let i = 0; i < 20; i++) {
      expect(generateVerificationCode()).toMatch(/^\d{6}$/);
    }
  });
});
