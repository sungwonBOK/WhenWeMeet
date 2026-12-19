import { createHmac, timingSafeEqual } from "node:crypto";
import { createSessionToken, readSessionToken } from "@/lib/session";

export const STATS_COOKIE = "wwm_stats";
export const MIN_STATS_PASSWORD_LENGTH = 12;
const VIEWER = "stats-viewer";

/** 통계 화면 비밀번호. 없거나 너무 짧으면 화면을 열지 않는다. 서버 전용. */
export function getStatsPassword(): string | undefined {
  const password = process.env.STATS_PASSWORD?.trim();
  return password && password.length >= MIN_STATS_PASSWORD_LENGTH
    ? password
    : undefined;
}

/** 비밀번호를 섞은 열쇠라서, 비밀번호를 바꾸면 기존 로그인이 모두 풀린다. */
function deriveSecret(password: string, sessionSecret: string): string {
  return createHmac("sha256", sessionSecret)
    .update(`stats:${password}`)
    .digest("hex");
}

export function isStatsPassword(
  input: string,
  password: string,
  sessionSecret: string,
): boolean {
  return timingSafeEqual(
    Buffer.from(deriveSecret(input.trim(), sessionSecret)),
    Buffer.from(deriveSecret(password, sessionSecret)),
  );
}

export function createStatsToken(
  password: string,
  sessionSecret: string,
  now?: Date,
): string {
  return createSessionToken(VIEWER, deriveSecret(password, sessionSecret), now);
}

export function isStatsToken(
  token: string | undefined,
  password: string,
  sessionSecret: string,
  now?: Date,
): boolean {
  return (
    readSessionToken(token, deriveSecret(password, sessionSecret), now) === VIEWER
  );
}
