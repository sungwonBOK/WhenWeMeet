import { formatKoreanDate, formatKstRange } from "@/lib/dates";
import type { Participant } from "@/types/poll";

export function splitMissing(missing: Participant[]): {
  names: string[];
  unnamedCount: number;
} {
  const isUnnamed = (item: Participant) =>
    item.source === "empty_slot" && item.claimStatus === "unclaimed";

  return {
    names: missing.filter((item) => !isUnnamed(item)).map((item) => item.name),
    unnamedCount: missing.filter(isUnnamed).length,
  };
}

export function describeMissing(missing: Participant[]): string {
  const { names, unnamedCount } = splitMissing(missing);

  if (names.length === 0) return `${unnamedCount}명`;
  if (unnamedCount === 0) return names.join(", ");
  return `${names.join(", ")} 외 ${unnamedCount}명`;
}

export function buildReminderMessage(input: {
  title: string;
  missing: Participant[];
  url: string;
  hasTime?: boolean;
}): string {
  if (input.missing.length === 0) return "";

  return [
    `[${input.title}] 가능한 ${input.hasTime === false ? "날짜" : "시간"} 투표`,
    `아직 응답 안 한 분: ${describeMissing(input.missing)}`,
    `30초면 끝나요: ${input.url}`,
  ].join("\n");
}

export function buildConfirmNotice(input: {
  title: string;
  startsAt: string;
  endsAt: string;
  hasTime: boolean;
  location?: string;
  attendeeNames: string[];
  /** 애매로 답한 사람. */
  maybeNames: string[];
  missing: Participant[];
  url: string;
}): string {
  const when = input.hasTime
    ? formatKstRange(input.startsAt, input.endsAt)
    : formatKoreanDate(input.startsAt.slice(0, 10));

  return [
    `[${input.title} 확정]`,
    `날짜: ${when}`,
    `장소: ${input.location?.trim() || "미정"}`,
    `참석: ${input.attendeeNames.join(", ") || "참석자 확인 중"}`,
    ...(input.maybeNames.length > 0
      ? [`미정: ${input.maybeNames.join(", ")}`]
      : []),
    ...(input.missing.length > 0
      ? [`미응답: ${describeMissing(input.missing)}`]
      : []),
    `일정 확인: ${input.url}`,
  ].join("\n");
}
