import { describe, expect, it } from "vitest";
import { toAnalyticsUrl } from "@/lib/analyticsUrl";

const SITE = "https://example.com";

describe("방문 통계에 남길 주소", () => {
  it("약속의 고유 주소를 가린다", () => {
    expect(toAnalyticsUrl(`${SITE}/polls/poll_abc123`)).toBe(
      `${SITE}/polls/[pollId]`,
    );
    expect(toAnalyticsUrl(`${SITE}/polls/poll_abc123/results`)).toBe(
      `${SITE}/polls/[pollId]/results`,
    );
    expect(toAnalyticsUrl(`${SITE}/polls/newyear`)).toBe(
      `${SITE}/polls/[pollId]`,
    );
  });

  it("? 와 # 뒤의 값을 지운다", () => {
    expect(toAnalyticsUrl(`${SITE}/auth/error?next=/polls/poll_abc#x`)).toBe(
      `${SITE}/auth/error`,
    );
  });

  it("다른 화면은 그대로 둔다", () => {
    expect(toAnalyticsUrl(`${SITE}/`)).toBe(`${SITE}/`);
    expect(toAnalyticsUrl(`${SITE}/polls/new`)).toBe(`${SITE}/polls/new`);
  });

  it("통계 화면은 세지 않는다", () => {
    expect(toAnalyticsUrl(`${SITE}/stats?error=1`)).toBeUndefined();
  });
});
