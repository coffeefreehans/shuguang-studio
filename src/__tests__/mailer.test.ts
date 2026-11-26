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

  it("builds branded verification email HTML with code and recipient", () => {
    const html = buildVerificationEmailHtml("849201", "creator@example.com");
    expect(html).toContain("849201");
    expect(html).toContain("creator@example.com");
    expect(html).toContain("support@followaigc.com");
    expect(html).toContain("重置密码身份验证");
    expect(html).toContain("10 分钟");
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
