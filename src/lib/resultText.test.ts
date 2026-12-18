import { describe, expect, it } from "vitest";
import type { RecommendedBlock } from "@/lib/blocks";
import {
  formatBlockTag,
  formatBlockTitle,
  formatExpectedAttendance,
} from "@/lib/resultText";
import type { Participant } from "@/types/poll";

function people(...names: string[]): Participant[] {
  return names.map((name, index) => ({
    id: name,
    name,
    source: "host_entered",
    claimStatus: "claimed",
    slotOrder: index + 1,
  }));
}

function block(partial: Partial<RecommendedBlock>): RecommendedBlock {
  const available = partial.available ?? [];
  const maybe = partial.maybe ?? [];

  return {
    date: "2026-12-19",
    startHour: 19,
    endHour: 22,
    available,
    maybe,
    unavailable: [],
    score: available.length + maybe.length * 0.5,
    ...partial,
  };
}

describe("formatBlockTitle", () => {
  it("시간이 있으면 날짜와 시간 범위를 보여준다", () => {
    expect(formatBlockTitle(block({}), true)).toBe("12월 19일 (토) 19~22시");
  });

  it("날짜만 조율이면 날짜만 보여준다", () => {
    expect(formatBlockTitle(block({ startHour: 0, endHour: 1 }), false)).toBe(
      "12월 19일 (토)",
    );
  });
});

describe("formatBlockTag", () => {
  it("불가 인원에 따라 꼬리표를 만든다", () => {
    expect(formatBlockTag(block({}))).toBe("전원 가능");
    expect(formatBlockTag(block({}), true)).toBe("답한 사람 전원 가능");
    expect(formatBlockTag(block({ maybe: people("하은") }))).toBe("불가 없음");
    expect(formatBlockTag(block({ unavailable: people("민수") }))).toBe(
      "민수만 불가",
    );
    expect(
      formatBlockTag(block({ unavailable: people("민수", "지영", "현우") })),
    ).toBe("민수, 지영, 현우 불가");
    expect(
      formatBlockTag(
        block({ unavailable: people("민수", "지영", "현우", "수빈", "도윤") }),
      ),
    ).toBe("민수, 지영 외 3명 불가");
  });
});

describe("formatExpectedAttendance", () => {
  it("애매가 없으면 정확한 인원을 보여준다", () => {
    expect(
      formatExpectedAttendance(block({ available: people("a", "b", "c") })),
    ).toBe("3명");
  });

  it("애매가 있으면 어림으로 보여준다", () => {
    expect(
      formatExpectedAttendance(
        block({ available: people("a"), maybe: people("b", "c") }),
      ),
    ).toBe("약 2명");
    expect(
      formatExpectedAttendance(
        block({ available: people("a", "b"), maybe: people("c") }),
      ),
    ).toBe("약 2~3명");
  });
});
