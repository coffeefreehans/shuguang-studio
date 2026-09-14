import {
  randomBytes,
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

export function newToken(): string {
  return randomBytes(32).toString("hex");
}
