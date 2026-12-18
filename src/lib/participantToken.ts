import { createHash } from "node:crypto";

const MIN_TOKEN_LENGTH = 32;

/**
 * 서버 전용. 토큰은 참여자의 브라우저가 만든다. 그래야 응답이 도중에 끊겨도
 * 자리를 고른 기기가 열쇠를 잃지 않는다.
 */
export function hashParticipantToken(
  token: string | null | undefined,
): string | undefined {
  const value = token?.trim() ?? "";
  if (value.length < MIN_TOKEN_LENGTH) return undefined;

  return createHash("sha256").update(value).digest("hex");
}
