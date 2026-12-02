import { describe, expect, it } from "vitest";
import {
  DEFAULT_SENDER,
  buildVerificationEmailHtml,
  sendVerificationEmail,
} from "../../server/mailer";

describe("Mailer & Verification Code Service", () => {
  it("uses support@followaigc.com as default sender", () => {
    expect(DEFAULT_SENDER).toContain("support@followaigc.com");
  });

  it("builds branded verification email HTML for reset and register", () => {
    const resetHtml = buildVerificationEmailHtml("849201", "creator@example.com");
    expect(resetHtml).toContain("849201");
    expect(resetHtml).toContain("creator@example.com");
    expect(resetHtml).toContain("support@followaigc.com");
    expect(resetHtml).toContain("重置密码身份验证");
    expect(resetHtml).toContain("10 分钟");

    const registerHtml = buildVerificationEmailHtml("314159", "new@example.com", "register");
    expect(registerHtml).toContain("314159");
    expect(registerHtml).toContain("new@example.com");
    expect(registerHtml).toContain("注册账号邮箱验证");
  });

  it("safely falls back to dev-mock when external API keys are not provided", async () => {
    const prevKey = process.env.RESEND_API_KEY;
    const prevSmtp = process.env.SMTP_HOST;
    delete process.env.RESEND_API_KEY;
    delete process.env.SMTP_HOST;

    try {
      const result = await sendVerificationEmail("user@example.com", "654321");
      expect(result.ok).toBe(true);
      expect(result.provider).toBe("dev-mock");
      expect(result.devCode).toBe("654321");
    } finally {
      if (prevKey) process.env.RESEND_API_KEY = prevKey;
      if (prevSmtp) process.env.SMTP_HOST = prevSmtp;
    }
  });
});
