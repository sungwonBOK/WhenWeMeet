import { describe, expect, it } from "vitest";
import { groupPolls } from "@/lib/pollList";
import type { EventPoll } from "@/types/poll";

const TODAY = "2026-12-20";

function poll(id: string, dates: string[], confirmedDate?: string): EventPoll {
  return {
    id,
    title: id,
    expectedCount: 2,
    status: confirmedDate ? "confirmed" : "voting",
    dates,
    participants: [],
    availability: [],
    confirmedStartsAt: confirmedDate && `${confirmedDate}T19:00:00+09:00`,
  };
}

function ids(polls: EventPoll[]) {
  const { upcoming, past } = groupPolls(polls, TODAY);
  return {
    upcoming: upcoming.map((item) => item.id),
    past: past.map((item) => item.id),
  };
}

describe("groupPolls", () => {
  it("오늘까지는 다가오는 약속, 어제부터는 지난 약속이다", () => {
    expect(
      ids([poll("today", ["2026-12-20"]), poll("yesterday", ["2026-12-19"])]),
    ).toEqual({ upcoming: ["today"], past: ["yesterday"] });
  });

  it("확정된 약속은 후보 날짜가 아니라 확정된 날로 나눈다", () => {
    expect(
      ids([poll("done", ["2026-12-18", "2026-12-30"], "2026-12-18")]),
    ).toEqual({ upcoming: [], past: ["done"] });
  });

  it("다가오는 약속은 남은 날짜가 가까운 순, 지난 약속은 최근 순이다", () => {
    expect(
      ids([
        poll("far", ["2026-12-10", "2026-12-31"]),
        poll("near", ["2026-12-25"], "2026-12-25"),
        poll("old", ["2026-11-01"]),
        poll("recent", ["2026-12-01"]),
      ]),
    ).toEqual({ upcoming: ["near", "far"], past: ["recent", "old"] });
  });
});
