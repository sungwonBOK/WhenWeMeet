import { describe, expect, it } from "vitest";
import {
  buildConfirmNotice,
  buildReminderMessage,
  splitMissing,
} from "@/lib/messages";
import type { Participant } from "@/types/poll";

function slot(
  name: string,
  source: Participant["source"] = "host_entered",
  claimStatus: Participant["claimStatus"] = "unclaimed",
): Participant {
  return { id: name, name, source, claimStatus, slotOrder: 1 };
}

const URL = "https://example.com/polls/p1";

describe("splitMissing", () => {
  it("이름 없는 빈 자리는 인원수로만 센다", () => {
    expect(
      splitMissing([
        slot("민수"),
        slot("현우", "empty_slot", "claimed"),
        slot("빈 자리 1", "empty_slot"),
        slot("빈 자리 2", "empty_slot"),
      ]),
    ).toEqual({ names: ["민수", "현우"], unnamedCount: 2 });
  });
});

describe("buildReminderMessage", () => {
  it("미응답자 이름과 링크를 넣는다", () => {
    expect(
      buildReminderMessage({
        title: "송년회",
        missing: [slot("민수"), slot("지영"), slot("빈 자리 1", "empty_slot")],
        url: URL,
      }),
    ).toBe(
      [
        "[송년회] 가능한 시간 투표",
        "아직 응답 안 한 분: 민수, 지영 외 1명",
        `30초면 끝나요: ${URL}`,
      ].join("\n"),
    );
  });

  it("이름 있는 미응답자가 없으면 인원수만 적는다", () => {
    expect(
      buildReminderMessage({
        title: "송년회",
        missing: [slot("빈 자리 1", "empty_slot"), slot("빈 자리 2", "empty_slot")],
        url: URL,
      }),
    ).toContain("아직 응답 안 한 분: 2명");
  });

  it("날짜만 조율이면 날짜 투표라고 적는다", () => {
    expect(
      buildReminderMessage({
        title: "송년회",
        missing: [slot("민수")],
        url: URL,
        hasTime: false,
      }),
    ).toContain("가능한 날짜 투표");
  });

  it("미응답자가 없으면 빈 문자열이다", () => {
    expect(buildReminderMessage({ title: "송년회", missing: [], url: URL })).toBe(
      "",
    );
  });
});

describe("buildConfirmNotice", () => {
  it("확정 시간과 참석자를 넣는다", () => {
    expect(
      buildConfirmNotice({
        title: "송년회",
        startsAt: "2026-12-19T19:30:00+09:00",
        endsAt: "2026-12-19T22:00:00+09:00",
        hasTime: true,
        attendeeNames: ["민수", "지영"],
        maybeNames: ["하은"],
        missing: [slot("준호"), slot("빈 자리 1", "empty_slot")],
        url: URL,
      }),
    ).toBe(
      [
        "[송년회 확정]",
        "날짜: 12월 19일 (토) 19:30~22:00",
        "장소: 미정",
        "참석: 민수, 지영",
        "미정: 하은",
        "미응답: 준호 외 1명",
        `일정 확인: ${URL}`,
      ].join("\n"),
    );
  });

  it("날짜만 조율이면 시간을 빼고, 참석자가 없으면 확인 중으로 적는다", () => {
    const notice = buildConfirmNotice({
      title: "송년회",
      startsAt: "2026-12-19T00:00:00+09:00",
      endsAt: "2026-12-20T00:00:00+09:00",
      hasTime: false,
      attendeeNames: [],
      maybeNames: [],
      missing: [],
      url: URL,
    });

    expect(notice).toContain("날짜: 12월 19일 (토)\n");
    expect(notice).toContain("참석: 참석자 확인 중");
    expect(notice).not.toContain("\n미정:");
    expect(notice).not.toContain("미응답:");
  });
});
