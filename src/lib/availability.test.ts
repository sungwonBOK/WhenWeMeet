import { describe, expect, it } from "vitest";
import {
  cellKey,
  fromPaintMap,
  getPollHours,
  paintCells,
  toPaintMap,
} from "@/lib/availability";

describe("getPollHours", () => {
  it("시간 범위를 1시간 칸 목록으로 편다", () => {
    expect(getPollHours({ timeRange: { startHour: 18, endHour: 21 } })).toEqual(
      [18, 19, 20],
    );
  });

  it("날짜만 조율이면 칸이 하나다", () => {
    expect(getPollHours({})).toEqual([0]);
  });
});

describe("paintCells", () => {
  const a = cellKey("2026-12-19", 18);
  const b = cellKey("2026-12-19", 19);

  it("붓의 상태로 칠하고 덮어쓴다", () => {
    const first = paintCells({}, [a, b], "available");
    expect(first).toEqual({ [a]: "available", [b]: "available" });
    expect(paintCells(first, [b], "maybe")).toEqual({
      [a]: "available",
      [b]: "maybe",
    });
  });

  it("불가 붓은 칸을 지운다", () => {
    expect(paintCells({ [a]: "available" }, [a], "unavailable")).toEqual({});
  });

  it("원본을 바꾸지 않는다", () => {
    const original = { [a]: "available" as const };
    paintCells(original, [a], "unavailable");
    expect(original).toEqual({ [a]: "available" });
  });
});

describe("칠한 내용과 저장 형식 사이의 변환", () => {
  it("한 참여자의 응답만 꺼낸다", () => {
    const map = toPaintMap(
      {
        availability: [
          { participantId: "p1", date: "2026-12-19", hour: 18, status: "available" },
          { participantId: "p2", date: "2026-12-19", hour: 18, status: "maybe" },
        ],
      },
      "p1",
    );
    expect(map).toEqual({ "2026-12-19|18": "available" });
  });

  it("칠한 내용을 제출 형식으로 바꾼다", () => {
    expect(fromPaintMap({ "2026-12-19|18": "maybe" })).toEqual([
      { date: "2026-12-19", hour: 18, status: "maybe" },
    ]);
  });
});
