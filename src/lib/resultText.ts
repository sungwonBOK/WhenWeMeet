import type { RecommendedBlock } from "@/lib/blocks";
import { formatKoreanDate } from "@/lib/dates";

const MAX_NAMES_IN_TAG = 3;

export function formatBlockTitle(
  block: RecommendedBlock,
  hasTime: boolean,
): string {
  const date = formatKoreanDate(block.date);
  return hasTime ? `${date} ${block.startHour}~${block.endHour}시` : date;
}

export function formatBlockTag(
  block: RecommendedBlock,
  hasMissing = false,
): string {
  const names = block.unavailable.map((item) => item.name);

  if (names.length === 0 && block.maybe.length > 0) return "불가 없음";
  if (names.length === 0) return hasMissing ? "답한 사람 전원 가능" : "전원 가능";
  if (names.length === 1) return `${names[0]}만 불가`;
  if (names.length <= MAX_NAMES_IN_TAG) return `${names.join(", ")} 불가`;

  return `${names.slice(0, 2).join(", ")} 외 ${names.length - 2}명 불가`;
}

export function formatExpectedAttendance(block: RecommendedBlock): string {
  if (block.maybe.length === 0) return `${block.available.length}명`;
  if (Number.isInteger(block.score)) return `약 ${block.score}명`;

  return `약 ${Math.floor(block.score)}~${Math.ceil(block.score)}명`;
}
