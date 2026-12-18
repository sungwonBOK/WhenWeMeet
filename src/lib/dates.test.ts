import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  formatKoreanDate,
  formatKstRange,
  formatKstDateTime,
  formatKstTime,
  formatShortDate,
  isNextDay,
  isValidDate,
  todayInKst,
  toKstIso,
} from "@/lib/dates";

describe("dates", () => {
  it("한국 시간 기준 오늘 날짜를 돌려준다", () => {
    expect(todayInKst(new Date("2026-12-17T14:59:00Z"))).toBe("2026-12-17");
    expect(todayInKst(new Date("2026-12-17T15:00:00Z"))).toBe("2026-12-18");
  });

  it("날짜와 달을 더한다", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2026-12-17", 3)).toBe("2027-03-17");
  });

  it("바로 다음 날인지 판단한다", () => {
    expect(isNextDay("2026-12-18", "2026-12-19")).toBe(true);
    expect(isNextDay("2026-12-18", "2026-12-20")).toBe(false);
  });

  it("형식이 틀리거나 존재하지 않는 날짜를 거부한다", () => {
    expect(isValidDate("2026-12-19")).toBe(true);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-2-3")).toBe(false);
    expect(isValidDate("")).toBe(false);
  });

  it("한국어로 날짜를 표기한다", () => {
    expect(formatKoreanDate("2026-12-19")).toBe("12월 19일 (토)");
    expect(formatShortDate("2026-12-19")).toBe("12/19 (토)");
  });

  it("날짜와 시각을 한국 시간 ISO 문자열로 만든다", () => {
    expect(toKstIso("2026-12-19", 19)).toBe("2026-12-19T19:00:00+09:00");
    expect(toKstIso("2026-12-19", 19, 30)).toBe("2026-12-19T19:30:00+09:00");
    expect(toKstIso("2026-12-19", 24)).toBe("2026-12-20T00:00:00+09:00");
  });

  it("ISO 문자열을 한국 시간으로 표기한다", () => {
    expect(formatKstDateTime("2026-12-19T19:30:00+09:00")).toBe(
      "12월 19일 (토) 19:30",
    );
    expect(formatKstDateTime("2026-12-19T10:30:00Z")).toBe(
      "12월 19일 (토) 19:30",
    );
    expect(formatKstTime("2026-12-19T22:00:00+09:00")).toBe("22:00");
  });

  it("범위가 자정을 넘으면 다음 날임을 밝힌다", () => {
    const start = "2026-12-19T19:30:00+09:00";
    expect(formatKstRange(start, "2026-12-19T22:00:00+09:00")).toBe(
      "12월 19일 (토) 19:30~22:00",
    );
    expect(formatKstRange(start, "2026-12-20T00:00:00+09:00")).toBe(
      "12월 19일 (토) 19:30~24:00",
    );
    expect(formatKstRange(start, "2026-12-20T01:00:00+09:00")).toBe(
      "12월 19일 (토) 19:30~다음 날 01:00",
    );
  });
});
