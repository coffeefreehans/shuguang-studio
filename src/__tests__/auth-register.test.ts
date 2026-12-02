/**
 * 注册二次密码与邮箱验证码校验单元测试（含独立临时 SQLite 验证码存取）。
 */
import { afterAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { validateRegistrationInput, verifyCodeRecord } from "../../server/auth";

const dir = mkdtempSync(path.join(tmpdir(), "rednote-auth-reg-"));
process.env.REDNOTE_DB_PATH = path.join(dir, "auth-test.db");

const {
  saveVerificationCode,
  findVerificationCode,
  deleteVerificationCode,
} = await import("../../server/db");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {
    // Windows 下 sqlite 句柄可能未即时释放，残留文件交由系统临时目录清理
  }
});

describe("注册二次密码与验证码校验", () => {
  it("要求邮箱合法、密码不少于 6 位、二次密码一致且为 6 位数字验证码", () => {
    expect(
      validateRegistrationInput({
        email: "bad-email",
        password: "secret",
        confirmPassword: "secret",
        code: "123456",
      }).ok,
    ).toBe(false);

    expect(
      validateRegistrationInput({
        email: "new@example.com",
        password: "123",
        confirmPassword: "123",
        code: "123456",
      }),
    ).toEqual({ ok: false, error: "密码至少 6 位" });

    expect(
      validateRegistrationInput({
        email: "new@example.com",
        password: "password1",
        confirmPassword: "",
        code: "123456",
      }),
    ).toEqual({ ok: false, error: "请再次输入确认密码" });

    expect(
      validateRegistrationInput({
        email: "new@example.com",
        password: "password1",
        confirmPassword: "password2",
        code: "123456",
      }),
    ).toEqual({ ok: false, error: "两次输入的密码不一致，请核对" });

    expect(
      validateRegistrationInput({
        email: "new@example.com",
        password: "password1",
        confirmPassword: "password1",
        code: "12ab56",
      }),
    ).toEqual({ ok: false, error: "请输入 6 位数字验证码" });

    expect(
      validateRegistrationInput({
        email: "  NewUser@Example.COM ",
        password: "password1",
        confirmPassword: "password1",
        code: " 849201 ",
      }),
    ).toEqual({ ok: true, email: "newuser@example.com", code: "849201" });
  });

  it("验证码必须类型匹配、未过期且输入正确才能通过验证", () => {
    const email = "verify@example.com";
    const now = 1_700_000_000_000;
    saveVerificationCode(email, "654321", now + 10 * 60 * 1000, "register");

    const record = findVerificationCode(email);
    expect(record?.code).toBe("654321");
    expect(record?.type).toBe("register");

    expect(verifyCodeRecord(record, "000000", "register", now)).toEqual({
      ok: false,
      error: "验证码错误，请重新输入",
    });

    expect(verifyCodeRecord(record, "654321", "reset", now).ok).toBe(false);

    expect(verifyCodeRecord(record, "654321", "register", now + 11 * 60 * 1000)).toEqual({
      ok: false,
      error: "验证码已过期或不存在，请重新获取验证码",
    });

    expect(verifyCodeRecord(record, "654321", "register", now)).toEqual({ ok: true });

    deleteVerificationCode(email);
    expect(findVerificationCode(email)).toBeUndefined();
  });
});
