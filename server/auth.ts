import {
  createHash,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

export function hashPassword(password: string): {
  salt: string;
  hash: string;
} {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyPassword(
  password: string,
  salt: string,
  expected: string,
): boolean {
  const hash = scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expected, "hex");
  return (
    hash.length === expectedBuf.length && timingSafeEqual(hash, expectedBuf)
  );
}

/** 使用 SHA-256 + timingSafeEqual 校验管理员密码，防止时序侧信道。 */
export function verifyAdminPassword(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** 使用密码学安全随机数生成 6 位数字验证码。 */
export function generateVerificationCode(): string {
  return String(randomInt(100_000, 1_000_000));
}

export function newToken(): string {
  return randomBytes(32).toString("hex");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_RE = /^\d{6}$/;

/** 校验邮箱格式是否合法。 */
export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim().toLowerCase());
}

/** 校验注册请求入参（邮箱、密码、二次确认密码、6 位验证码格式）。 */
export function validateRegistrationInput(input: {
  email: string;
  password: string;
  confirmPassword: string;
  code: string;
}): { ok: true; email: string; code: string } | { ok: false; error: string } {
  const email = input.email.trim().toLowerCase();
  const code = input.code.trim();
  if (!isValidEmail(email)) {
    return { ok: false, error: "邮箱格式不正确" };
  }
  if (input.password.length < 6) {
    return { ok: false, error: "密码至少 6 位" };
  }
  if (!input.confirmPassword) {
    return { ok: false, error: "请再次输入确认密码" };
  }
  if (input.password !== input.confirmPassword) {
    return { ok: false, error: "两次输入的密码不一致，请核对" };
  }
  if (!CODE_RE.test(code)) {
    return { ok: false, error: "请输入 6 位数字验证码" };
  }
  return { ok: true, email, code };
}

/** 校验数据库中的验证码记录是否有效、类型匹配、未过期且与用户输入一致。 */
export function verifyCodeRecord(
  record: { code: string; type?: string; expires_at: number } | undefined,
  code: string,
  expectedType: "reset" | "register",
  now: number = Date.now(),
): { ok: true } | { ok: false; error: string } {
  const trimmed = code.trim();
  if (!CODE_RE.test(trimmed)) {
    return { ok: false, error: "请输入 6 位数字验证码" };
  }
  if (!record || (record.type || "reset") !== expectedType || record.expires_at < now) {
    return {
      ok: false,
      error:
        expectedType === "register"
          ? "验证码已过期或不存在，请重新获取验证码"
          : "验证码已过期或不存在，请重新发送验证码",
    };
  }
  if (record.code !== trimmed) {
    return { ok: false, error: "验证码错误，请重新输入" };
  }
  return { ok: true };
}
