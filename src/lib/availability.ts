import { ALL_DAY_HOUR } from "@/lib/constants";
import type {
  CellInput,
  EventPoll,
  PaintedStatus,
  VoteStatus,
} from "@/types/poll";

export type PaintMap = Record<string, PaintedStatus>;

export function getPollHours(poll: Pick<EventPoll, "timeRange">): number[] {
  if (!poll.timeRange) return [ALL_DAY_HOUR];

  const { startHour, endHour } = poll.timeRange;
  return Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
}

export function cellKey(date: string, hour: number): string {
  return `${date}|${hour}`;
}

export function paintCells(
  map: PaintMap,
  keys: string[],
  brush: VoteStatus,
): PaintMap {
  const next = { ...map };

  for (const key of keys) {
    if (brush === "unavailable") delete next[key];
    else next[key] = brush;
  }

  return next;
}

export function toPaintMap(
  poll: Pick<EventPoll, "availability">,
  participantId: string,
): PaintMap {
  const map: PaintMap = {};

  for (const cell of poll.availability) {
    if (cell.participantId !== participantId) continue;
    map[cellKey(cell.date, cell.hour)] = cell.status;
  }

  return map;
}

export function fromPaintMap(map: PaintMap): CellInput[] {
  return Object.entries(map).map(([key, status]) => {
    const [date, hour] = key.split("|");
    return { date, hour: Number(hour), status };
  });
}
