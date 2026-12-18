import { describe, expect, it } from "vitest";
import { toConfirmRange } from "@/lib/confirmRange";

const date = "2026-12-19";

describe("toConfirmRange", () => {
  it("날짜와 시각을 한국 시간 범위로 만든다", () => {
    expect(toConfirmRange({ date, start: "19:30", end: "22:00" }, true)).toEqual({
      startsAt: "2026-12-19T19:30:00+09:00",
      endsAt: "2026-12-19T22:00:00+09:00",
    });
  });

  it("끝이 시작보다 이르면 다음 날로 본다", () => {
    expect(
      toConfirmRange({ date, start: "22:00", end: "00:00" }, true)?.endsAt,
    ).toBe("2026-12-20T00:00:00+09:00");
    expect(
      toConfirmRange({ date, start: "23:00", end: "01:30" }, true)?.endsAt,
    ).toBe("2026-12-20T01:30:00+09:00");
  });

  it("날짜만 조율이면 하루 전체다", () => {
    expect(toConfirmRange({ date, start: "", end: "" }, false)).toEqual({
      startsAt: "2026-12-19T00:00:00+09:00",
      endsAt: "2026-12-20T00:00:00+09:00",
    });
  });

  it("시각이 비었거나 같으면 만들지 않는다", () => {
    expect(toConfirmRange({ date, start: "", end: "22:00" }, true)).toBeUndefined();
    expect(
      toConfirmRange({ date, start: "19:00", end: "19:00" }, true),
    ).toBeUndefined();
  });
});
