const DAY_MS = 86_400_000;
const KST_OFFSET_MS = 9 * 3_600_000;
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// 날짜는 "YYYY-MM-DD" 문자열로만 다루고, 실행 환경의 시간대에
// 영향받지 않도록 전부 UTC 연산으로 계산한다.

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fromUtc(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function isValidDate(date: string): boolean {
  if (!DATE_PATTERN.test(date)) return false;
  const parsed = toUtc(date);
  return !Number.isNaN(parsed.getTime()) && fromUtc(parsed) === date;
}

export function todayInKst(now: Date = new Date()): string {
  return fromUtc(new Date(now.getTime() + KST_OFFSET_MS));
}

export function addDays(date: string, days: number): string {
  return fromUtc(new Date(toUtc(date).getTime() + days * DAY_MS));
}

export function addMonths(date: string, months: number): string {
  const value = toUtc(date);
  value.setUTCMonth(value.getUTCMonth() + months);
  return fromUtc(value);
}

export function isNextDay(earlier: string, later: string): boolean {
  return addDays(earlier, 1) === later;
}

export function weekdayOf(date: string): string {
  return WEEKDAYS[toUtc(date).getUTCDay()];
}

export function formatKoreanDate(date: string): string {
  const value = toUtc(date);
  return `${value.getUTCMonth() + 1}월 ${value.getUTCDate()}일 (${weekdayOf(date)})`;
}

export function formatShortDate(date: string): string {
  const value = toUtc(date);
  return `${value.getUTCMonth() + 1}/${value.getUTCDate()} (${weekdayOf(date)})`;
}

export function toKstIso(date: string, hour: number, minute = 0): string {
  if (hour >= 24) return toKstIso(addDays(date, 1), hour - 24, minute);
  return `${date}T${pad(hour)}:${pad(minute)}:00+09:00`;
}

function toKstParts(iso: string): { date: string; time: string } {
  const shifted = new Date(new Date(iso).getTime() + KST_OFFSET_MS);
  return {
    date: fromUtc(shifted),
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
  };
}

export function formatKstTime(iso: string): string {
  return toKstParts(iso).time;
}

export function formatKstDateTime(iso: string): string {
  const { date, time } = toKstParts(iso);
  return `${formatKoreanDate(date)} ${time}`;
}

export function formatKstRange(startsAt: string, endsAt: string): string {
  const start = toKstParts(startsAt);
  const end = toKstParts(endsAt);
  let endText = end.time;

  if (end.date > start.date) {
    endText = end.time === "00:00" ? "24:00" : `다음 날 ${end.time}`;
  }
  return `${formatKstDateTime(startsAt)}~${endText}`;
}
