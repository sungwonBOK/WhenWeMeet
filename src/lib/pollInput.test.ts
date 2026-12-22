import { describe, expect, it } from "vitest";
import { parseParticipantNames, validateCreatePollInput } from "@/lib/pollInput";
import type { CreatePollInput } from "@/types/poll";

const TODAY = "2026-12-17";
const base: CreatePollInput = {
  title: "송년회",
  expectedCount: 3,
  participantNames: ["민수", "지영"],
  dates: ["2026-12-19", "2026-12-27"],
  timeRange: { startHour: 18, endHour: 23 },
};

function errorsOf(input: unknown): string[] {
  const result = validateCreatePollInput(input, TODAY);
  return result.ok ? [] : result.errors;
}

describe("parseParticipantNames", () => {
  it("줄바꿈과 쉼표로 나누고 빈 항목과 중복을 없앤다", () => {
    expect(parseParticipantNames("민수, 지영\n현우\n\n민수 ")).toEqual([
      "민수",
      "지영",
      "현우",
    ]);
  });

  it("띄어쓰기로 늘어놓은 한글 이름도 나눈다", () => {
    expect(parseParticipantNames("민수 지영 현우, 서연B")).toEqual([
      "민수",
      "지영",
      "현우",
      "서연B",
    ]);
    expect(parseParticipantNames("1. 민수 2. 지영\n@준호 @하늘")).toEqual([
      "민수",
      "지영",
      "준호",
      "하늘",
    ]);
  });

  it("한 사람일 수 있는 띄어쓰기는 나누지 않는다", () => {
    expect(
      parseParticipantNames("김 민수, John Smith, 지영 선배, 박 교수님"),
    ).toEqual(["김 민수", "John Smith", "지영 선배", "박 교수님"]);
  });
});

describe("validateCreatePollInput", () => {
  it("올바른 입력을 정리해서 돌려준다", () => {
    const result = validateCreatePollInput(
      {
        ...base,
        title: "  송년회 ",
        dates: ["2026-12-27", "2026-12-19", "2026-12-19"],
      },
      TODAY,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.title).toBe("송년회");
    expect(result.value.dates).toEqual(["2026-12-19", "2026-12-27"]);
  });

  it("전체 인원이 이름 수보다 적으면 이름 수로 올린다", () => {
    const result = validateCreatePollInput({ ...base, expectedCount: 1 }, TODAY);
    expect(result.ok && result.value.expectedCount).toBe(2);
  });

  it("시간 범위가 없으면 날짜만 조율로 받는다", () => {
    const result = validateCreatePollInput(
      { ...base, timeRange: undefined },
      TODAY,
    );
    expect(result.ok && result.value.timeRange).toBeUndefined();
  });

  it("잘못된 입력마다 이유를 돌려준다", () => {
    expect(errorsOf({ ...base, title: "  " })).toContain("title_required");
    expect(errorsOf({ ...base, expectedCount: 0 })).toContain(
      "expected_count_invalid",
    );
    expect(errorsOf({ ...base, dates: [] })).toContain("dates_required");
    expect(
      errorsOf({
        ...base,
        dates: Array.from({ length: 8 }, (_, i) => `2026-12-${20 + i}`),
      }),
    ).toContain("too_many_dates");
    expect(errorsOf({ ...base, dates: ["2026-02-30"] })).toContain(
      "date_invalid",
    );
    expect(errorsOf({ ...base, dates: ["2026-12-16"] })).toContain(
      "date_out_of_range",
    );
    expect(errorsOf({ ...base, dates: ["2027-03-18"] })).toContain(
      "date_out_of_range",
    );
    expect(
      errorsOf({ ...base, timeRange: { startHour: 20, endHour: 20 } }),
    ).toContain("time_range_invalid");
    expect(
      errorsOf({ ...base, timeRange: { startHour: 18, endHour: 25 } }),
    ).toContain("time_range_invalid");
  });

  it("이름을 많이 넣어 인원 제한을 넘길 수 없다", () => {
    const participantNames = Array.from({ length: 101 }, (_, i) => `이름${i}`);
    expect(errorsOf({ ...base, participantNames })).toContain(
      "expected_count_invalid",
    );
  });

  it("오늘과 3개월 뒤 당일은 허용한다", () => {
    expect(errorsOf({ ...base, dates: ["2026-12-17", "2027-03-17"] })).toEqual(
      [],
    );
  });

  it("객체가 아닌 입력에도 죽지 않는다", () => {
    expect(errorsOf(null)).toContain("title_required");
    expect(errorsOf("문자열")).toContain("dates_required");
  });
});
