import { addDays, toKstIso } from "@/lib/dates";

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
  if (!start || !end || start === end) return undefined;

  const endDate = end < start ? addDays(date, 1) : date;
  return {
    startsAt: `${date}T${start}:00+09:00`,
    endsAt: `${endDate}T${end}:00+09:00`,
  };
}
