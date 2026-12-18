import { describe, expect, it } from "vitest";
import { createSessionToken, readSessionToken } from "@/lib/session";

const SECRET = "s".repeat(40);
const NOW = new Date("2026-12-19T00:00:00Z");
const DAY = 86_400_000;

describe("로그인 세션", () => {
  const token = createSessionToken("kakao:123", SECRET, NOW);

  it("서명한 세션에서 사용자를 읽는다", () => {
    expect(readSessionToken(token, SECRET, NOW)).toBe("kakao:123");
  });

  it("내용을 고치거나 다른 열쇠로 만든 세션은 거부한다", () => {
    const [, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ userId: "kakao:999", expiresAt: NOW.getTime() + DAY }),
    ).toString("base64url");

    expect(readSessionToken(`${forged}.${signature}`, SECRET, NOW)).toBeUndefined();
    expect(readSessionToken(token, "x".repeat(40), NOW)).toBeUndefined();
  });

  it("30일이 지나면 만료된다", () => {
    const at = (days: number) => new Date(NOW.getTime() + days * DAY);
    expect(readSessionToken(token, SECRET, at(29))).toBe("kakao:123");
    expect(readSessionToken(token, SECRET, at(31))).toBeUndefined();
  });

  it("엉뚱한 값에도 죽지 않는다", () => {
    for (const value of [undefined, "", "abc", "a.b", "..", "가.나"]) {
      expect(readSessionToken(value, SECRET, NOW)).toBeUndefined();
    }
  });

  it("짧은 열쇠로는 세션을 만들지 않는다", () => {
    expect(() => createSessionToken("kakao:1", "short", NOW)).toThrow();
  });
});
