import { MAX_MONTHS_AHEAD, MAX_POLL_DATES } from "@/lib/constants";
import { addMonths, isValidDate } from "@/lib/dates";
import { cleanName, cleanText } from "@/lib/names";
import type { CreatePollInput, TimeRange } from "@/types/poll";

const MAX_EXPECTED_COUNT = 100;
export const MAX_TITLE_LENGTH = 40;

export type PollInputError =
  | "title_required"
  | "expected_count_invalid"
  | "dates_required"
  | "too_many_dates"
  | "date_invalid"
  | "date_out_of_range"
  | "time_range_invalid";

export const POLL_INPUT_ERROR_TEXT: Record<PollInputError, string> = {
  title_required: "약속 이름을 입력해 주세요.",
  expected_count_invalid: `전체 인원은 1~${MAX_EXPECTED_COUNT}명이어야 합니다.`,
  dates_required: "날짜를 하나 이상 골라 주세요.",
  too_many_dates: `날짜는 최대 ${MAX_POLL_DATES}개까지 고를 수 있습니다.`,
  date_invalid: "올바르지 않은 날짜가 있습니다.",
  date_out_of_range: `날짜는 오늘부터 ${MAX_MONTHS_AHEAD}개월 이내여야 합니다.`,
  time_range_invalid: "시작 시간이 종료 시간보다 빨라야 합니다.",
};

export type PollInputValidation =
  | { ok: true; value: CreatePollInput }
  | { ok: false; errors: PollInputError[] };

const NAME_WORD = /^[가-힣]{2,4}[A-Za-z0-9]?$/;
const TITLE_WORD =
  /^(선배|후배|언니|오빠|누나|동생|친구|선생|교수|팀장|대리|과장|부장)님?$/;

/**
 * 띄어쓰기로 늘어놓은 한글 이름("민수 지영")만 나눈다.
 * "김 민수", "John Smith", "민수 선배"처럼 한 사람일 수 있는 것은 그대로 둔다.
 */
export function splitSpacedNames(piece: string): string[] {
  const words = piece.split(/\s+/).map(cleanName).filter(Boolean);
  const isList =
    words.length > 1 &&
    words.every((word) => NAME_WORD.test(word) && !TITLE_WORD.test(word));
  return isList ? words : [piece];
}

export function parseParticipantNames(text: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];

  for (const piece of text.split(/[\n,]/).flatMap(splitSpacedNames)) {
    const name = cleanName(piece);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }

  return names;
}

export function validateCreatePollInput(
  raw: unknown,
  today: string,
): PollInputValidation {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<
    Record<keyof CreatePollInput, unknown>
  >;
  const errors: PollInputError[] = [];

  const title =
    typeof input.title === "string"
      ? cleanText(input.title, MAX_TITLE_LENGTH)
      : "";
  if (!title) errors.push("title_required");

  const names = parseParticipantNames(
    Array.isArray(input.participantNames)
      ? input.participantNames
          .filter((name): name is string => typeof name === "string")
          .join("\n")
      : "",
  );

  const expectedCount = Number(input.expectedCount);
  if (
    !Number.isInteger(expectedCount) ||
    expectedCount < 1 ||
    expectedCount > MAX_EXPECTED_COUNT ||
    names.length > MAX_EXPECTED_COUNT
  ) {
    errors.push("expected_count_invalid");
  }

  const dates = [
    ...new Set(
      Array.isArray(input.dates)
        ? input.dates.filter((date): date is string => typeof date === "string")
        : [],
    ),
  ].sort();
  const maxDate = addMonths(today, MAX_MONTHS_AHEAD);

  if (dates.length === 0) errors.push("dates_required");
  if (dates.length > MAX_POLL_DATES) errors.push("too_many_dates");
  if (dates.some((date) => !isValidDate(date))) {
    errors.push("date_invalid");
  } else if (dates.some((date) => date < today || date > maxDate)) {
    errors.push("date_out_of_range");
  }

  let timeRange: TimeRange | undefined;
  if (input.timeRange != null) {
    const { startHour, endHour } = input.timeRange as Partial<TimeRange>;
    if (
      !Number.isInteger(startHour) ||
      !Number.isInteger(endHour) ||
      (startHour as number) < 0 ||
      (endHour as number) > 24 ||
      (startHour as number) >= (endHour as number)
    ) {
      errors.push("time_range_invalid");
    } else {
      timeRange = {
        startHour: startHour as number,
        endHour: endHour as number,
      };
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      title,
      eventType: input.eventType as CreatePollInput["eventType"],
      expectedCount: Math.max(expectedCount, names.length),
      participantNames: names,
      dates,
      timeRange,
    },
  };
}
