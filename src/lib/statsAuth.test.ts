import { afterEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, readSessionToken } from "@/lib/session";
import {
  createStatsToken,
  getStatsPassword,
  isStatsPassword,
  isStatsToken,
} from "@/lib/statsAuth";

const SECRET = "s".repeat(40);
const PASSWORD = "correct-password";

afterEach(() => vi.unstubAllEnvs());

describe("통계 화면 잠금", () => {
  it("맞는 비밀번호만 받는다", () => {
    expect(isStatsPassword(PASSWORD, PASSWORD, SECRET)).toBe(true);
    expect(isStatsPassword("wrong", PASSWORD, SECRET)).toBe(false);
    expect(isStatsPassword("", PASSWORD, SECRET)).toBe(false);
  });

  it("비밀번호를 바꾸면 기존 로그인이 풀린다", () => {
    const token = createStatsToken(PASSWORD, SECRET);
    expect(isStatsToken(token, PASSWORD, SECRET)).toBe(true);
    expect(isStatsToken(token, "another-password", SECRET)).toBe(false);
    expect(isStatsToken(undefined, PASSWORD, SECRET)).toBe(false);
  });

  it("모임장 로그인과 서로 바꿔 쓸 수 없다", () => {
    const hostToken = createSessionToken("stats-viewer", SECRET);
    expect(isStatsToken(hostToken, PASSWORD, SECRET)).toBe(false);
    expect(
      readSessionToken(createStatsToken(PASSWORD, SECRET), SECRET),
    ).toBeUndefined();
  });

  it("비밀번호가 없거나 짧으면 열지 않는다", () => {
    vi.stubEnv("STATS_PASSWORD", "");
    expect(getStatsPassword()).toBeUndefined();
    vi.stubEnv("STATS_PASSWORD", "short");
    expect(getStatsPassword()).toBeUndefined();
    vi.stubEnv("STATS_PASSWORD", PASSWORD);
    expect(getStatsPassword()).toBe(PASSWORD);
  });
});
