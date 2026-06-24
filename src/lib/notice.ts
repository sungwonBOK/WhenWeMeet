import type { EventOption, Participant } from "@/types/domain";
import { formatKoreanDateTime } from "@/lib/time";

interface NoticeInput {
  title: string;
  option: EventOption;
  location?: string;
  attendees: Participant[];
  note?: string;
  url: string;
}

export function buildKakaoNotice({
  title,
  option,
  location,
  attendees,
  note,
  url,
}: NoticeInput): string {
  const attendeeNames =
    attendees.length > 0
      ? attendees.map((attendee) => attendee.name).join(", ")
      : "참석자 확인 중";

  const lines = [
    `[${title} 확정]`,
    `날짜: ${formatKoreanDateTime(option.startsAt)}`,
    `장소: ${location?.trim() || "장소 미정"}`,
    `참석: ${attendeeNames}`,
  ];

  if (note?.trim()) {
    lines.push(`참고: ${note.trim()}`);
  }

  lines.push(`일정 확인: ${url}`);

  return lines.join("\n");
}

