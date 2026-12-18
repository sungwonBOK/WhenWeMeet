import { describe, expect, it } from "vitest";
import { listAttendees, recommendBlocks, summarizeCells } from "@/lib/blocks";
import type {
  EventPoll,
  PaintedStatus,
  TimeRange,
  VoteStatus,
} from "@/types/poll";

type Answers = Record<string, VoteStatus>;

/** people의 값이 null이면 미응답, {}이면 제출했지만 전부 불가. */
export function makePoll(
  people: Record<string, Answers | null>,
  options: { dates?: string[]; timeRange?: TimeRange | null } = {},
): EventPoll {
  const names = Object.keys(people);

  return {
    id: "poll",
    title: "송년회",
    expectedCount: names.length,
    status: "voting",
    dates: options.dates ?? ["2026-12-19"],
    timeRange:
      options.timeRange === null
        ? undefined
        : (options.timeRange ?? { startHour: 18, endHour: 22 }),
    participants: names.map((name, index) => ({
      id: name,
      name,
      source: "host_entered",
      claimStatus: "claimed",
      slotOrder: index + 1,
      submittedAt: people[name] ? "2026-12-17T00:00:00Z" : undefined,
    })),
    availability: names.flatMap((name) =>
      Object.entries(people[name] ?? {})
        .filter(([, status]) => status !== "unavailable")
        .map(([key, status]) => {
          const [date, hour] = key.split("|");
          return {
            participantId: name,
            date,
            hour: Number(hour),
            status: status as PaintedStatus,
          };
        }),
    ),
  };
}

export function at(
  hours: number[],
  status: VoteStatus = "available",
  date = "2026-12-19",
): Answers {
  return Object.fromEntries(hours.map((hour) => [`${date}|${hour}`, status]));
}

const names = (list: Array<{ name: string }>) => list.map((item) => item.name);

describe("recommendBlocks", () => {
  it("전원 가능한 시간이 1순위이고 인접한 시간은 한 구간으로 합쳐진다", () => {
    const { blocks } = recommendBlocks(
      makePoll({
        민수: at([18, 19, 20, 21]),
        지영: at([19, 20, 21]),
        현우: at([19, 20]),
      }),
    );

    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toMatchObject({
      date: "2026-12-19",
      startHour: 19,
      endHour: 21,
      score: 3,
    });
    expect(blocks[0].unavailable).toEqual([]);
  });

  it("가능 8·불가 2인 시간이 가능 4·애매 5·불가 1인 시간보다 위에 온다", () => {
    const people: Record<string, Answers> = {};
    for (let i = 1; i <= 4; i += 1) people[`p${i}`] = at([18, 19]);
    for (let i = 5; i <= 8; i += 1) {
      people[`p${i}`] = { ...at([18], "maybe"), ...at([19]) };
    }
    people.p9 = at([18], "maybe");
    people.p10 = {};

    const { blocks } = recommendBlocks(
      makePoll(people, { timeRange: { startHour: 18, endHour: 20 } }),
    );

    expect(blocks[0]).toMatchObject({ startHour: 19, score: 8 });
    expect(names(blocks[0].unavailable)).toEqual(["p9", "p10"]);
    expect(blocks[1]).toMatchObject({ startHour: 18, score: 6.5 });
    expect(blocks[1].maybe).toHaveLength(5);
  });

  it("점수가 같으면 불가 인원이 적은 구간이 위에 온다", () => {
    const result = recommendBlocks(
      makePoll(
        {
          민수: { ...at([18]), ...at([19], "maybe") },
          지영: at([19], "maybe"),
        },
        { timeRange: { startHour: 18, endHour: 20 } },
      ),
    );

    expect(result.blocks[0]).toMatchObject({ startHour: 19, score: 1 });
    expect(result.blocks[1]).toMatchObject({ startHour: 18, score: 1 });
    expect(result.requiresHostChoice).toBe(false);
  });

  it("최소 길이를 주면 창 안에 한 칸이라도 불가인 사람은 불가로 센다", () => {
    const { blocks } = recommendBlocks(
      makePoll({
        민수: at([18, 19, 20, 21]),
        지영: at([18, 20, 21]),
      }),
      2,
    );

    expect(blocks[0]).toMatchObject({ startHour: 20, endHour: 22, score: 2 });
    expect(blocks.every((block) => block.endHour - block.startHour >= 2)).toBe(
      true,
    );
  });

  it("범위보다 긴 최소 길이를 주면 추천이 없다", () => {
    const { blocks } = recommendBlocks(makePoll({ 민수: at([18, 19, 20, 21]) }), 5);
    expect(blocks).toEqual([]);
  });

  it("날짜가 다르면 합치지 않고, 완전 동률이면 모임장이 고른다", () => {
    const dates = ["2026-12-19", "2026-12-27"];
    const both = { ...at([0], "available", dates[0]), ...at([0], "available", dates[1]) };
    const result = recommendBlocks(
      makePoll({ 민수: both, 지영: both }, { dates, timeRange: null }),
    );

    expect(result.blocks).toHaveLength(2);
    expect(result.blocks.map((block) => block.date)).toEqual(dates);
    expect(result.requiresHostChoice).toBe(true);
  });

  it("미응답자는 점수에서 빼고 따로 알려준다", () => {
    const result = recommendBlocks(makePoll({ 민수: at([19]), 지영: null }));

    expect(names(result.respondents)).toEqual(["민수"]);
    expect(names(result.missing)).toEqual(["지영"]);
    expect(result.blocks[0]).toMatchObject({ startHour: 19, score: 1 });
    expect(result.blocks[0].unavailable).toEqual([]);
  });

  it("전부 불가인 사람이 있어도 추천은 나온다", () => {
    const { blocks } = recommendBlocks(makePoll({ 민수: at([19]), 지영: {} }));

    expect(blocks).toHaveLength(1);
    expect(names(blocks[0].unavailable)).toEqual(["지영"]);
  });

  it("응답자가 없으면 추천도 없다", () => {
    const result = recommendBlocks(makePoll({ 민수: null, 지영: null }));

    expect(result.blocks).toEqual([]);
    expect(result.requiresHostChoice).toBe(false);
    expect(result.missing).toHaveLength(2);
  });
});

describe("summarizeCells", () => {
  it("칸마다 응답자 대비 점수 비율을 돌려준다", () => {
    const summary = summarizeCells(
      makePoll({
        민수: at([18, 19]),
        지영: at([19], "maybe"),
        현우: null,
      }),
    );

    expect(summary["2026-12-19|18"].ratio).toBe(0.5);
    expect(summary["2026-12-19|19"].ratio).toBe(0.75);
    expect(summary["2026-12-19|20"].ratio).toBe(0);
    expect(names(summary["2026-12-19|19"].available)).toEqual(["민수"]);
    expect(names(summary["2026-12-19|19"].maybe)).toEqual(["지영"]);
    expect(names(summary["2026-12-19|20"].unavailable)).toEqual(["민수", "지영"]);
  });

  it("응답자가 없으면 모든 칸이 0이다", () => {
    const summary = summarizeCells(makePoll({ 민수: null }));
    expect(Object.values(summary).every((cell) => cell.ratio === 0)).toBe(true);
    expect(Object.keys(summary)).toHaveLength(4);
  });
});

describe("listAttendees", () => {
  const poll = makePoll({
    민수: at([19, 20, 21]),
    지영: { ...at([19]), ...at([20], "maybe") },
    현우: at([19]),
    수빈: null,
  });

  it("확정 시간에 걸친 모든 칸을 기준으로 가능·애매를 나눈다", () => {
    const result = listAttendees(
      poll,
      "2026-12-19T19:30:00+09:00",
      "2026-12-19T21:00:00+09:00",
    );

    expect(names(result.available)).toEqual(["민수"]);
    expect(names(result.maybe)).toEqual(["지영"]);
  });

  it("끝 시각에 분이 있으면 그 시간 칸까지 본다", () => {
    const result = listAttendees(
      poll,
      "2026-12-19T19:00:00+09:00",
      "2026-12-19T20:30:00+09:00",
    );
    expect(names(result.available)).toEqual(["민수"]);
  });

  it("물어보지 않은 시간이 섞이면 알려준다", () => {
    const ask = (start: string, end: string) =>
      listAttendees(poll, `2026-12-19T${start}:00+09:00`, `${end}:00+09:00`)
        .isFullyAsked;

    expect(ask("18:00", "2026-12-19T22:00")).toBe(true);
    expect(ask("12:00", "2026-12-19T14:00")).toBe(false);
    expect(ask("20:00", "2026-12-20T00:00")).toBe(false);
  });

  it("날짜만 조율이면 그 날짜의 응답을 본다", () => {
    const dateOnly = makePoll(
      { 민수: at([0]), 지영: at([0], "maybe"), 현우: {} },
      { timeRange: null },
    );
    const result = listAttendees(
      dateOnly,
      "2026-12-19T00:00:00+09:00",
      "2026-12-20T00:00:00+09:00",
    );

    expect(names(result.available)).toEqual(["민수"]);
    expect(names(result.maybe)).toEqual(["지영"]);
  });
});
