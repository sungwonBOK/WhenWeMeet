import { addDays, toKstIso } from "@/lib/dates";

/** 이 시각까지만 다음 날 새벽에 끝나는 모임으로 본다. 그 뒤는 입력 실수다. */
const LATEST_NEXT_DAY_END = "06:00";

export interface ConfirmDraft {
  date: string;
  /** "HH:mm" */
  start: string;
  end: string;
}

export function toConfirmRange(
  draft: ConfirmDraft,
  hasTime: boolean,
): { startsAt: string; endsAt: string } | undefined {
  const { date, start, end } = draft;

  if (!hasTime) {
    return { startsAt: toKstIso(date, 0), endsAt: toKstIso(date, 24) };
  }
  if (!start || !end) return undefined;

  const isNextDay = end <= start;
  if (isNextDay && end > LATEST_NEXT_DAY_END) return undefined;

  const endDate = isNextDay ? addDays(date, 1) : date;
  return {
    startsAt: `${date}T${start}:00+09:00`,
    endsAt: `${endDate}T${end}:00+09:00`,
  };
}
