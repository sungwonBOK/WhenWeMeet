import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const MIN_SECRET_LENGTH = 32;

function sign(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

/** 사용자 식별자와 만료 시각을 서명한 값. 서버 전용. */
export function createSessionToken(
  userId: string,
  secret: string,
  now: Date = new Date(),
): string {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`SESSION_SECRET must be ${MIN_SECRET_LENGTH}+ characters`);
  }

  const payload = Buffer.from(
    JSON.stringify({
      userId,
      expiresAt: now.getTime() + SESSION_MAX_AGE_SECONDS * 1000,
    }),
  ).toString("base64url");
  return `${payload}.${sign(payload, secret).toString("base64url")}`;
}

export function readSessionToken(
  token: string | undefined,
  secret: string,
  now: Date = new Date(),
): string | undefined {
  const [payload, signature] = token?.split(".") ?? [];
  if (!payload || !signature) return undefined;

  const expected = sign(payload, secret);
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return undefined;
  }

  const { userId, expiresAt } = JSON.parse(
    Buffer.from(payload, "base64url").toString(),
  ) as { userId: string; expiresAt: number };
  return expiresAt > now.getTime() ? userId : undefined;
}
