import type { EventPoll } from "@/types/poll";

function confirmedDate(poll: EventPoll): string | undefined {
  return poll.status === "confirmed"
    ? poll.confirmedStartsAt?.slice(0, 10)
    : undefined;
}

/** 확정된 날, 아직이면 마지막 후보 날짜. */
function lastDate(poll: EventPoll): string {
  return confirmedDate(poll) ?? poll.dates.at(-1) ?? "";
}

/** 확정된 날, 아직이면 오늘 이후의 첫 후보 날짜. */
function nextDate(poll: EventPoll, today: string): string {
  return (
    confirmedDate(poll) ?? poll.dates.find((date) => date >= today) ?? ""
  );
}

/** 다가오는 약속은 가까운 날짜부터, 지난 약속은 최근 것부터 늘어놓는다. */
export function groupPolls(
  polls: EventPoll[],
  today: string,
): { upcoming: EventPoll[]; past: EventPoll[] } {
  return {
    upcoming: polls
      .filter((poll) => lastDate(poll) >= today)
      .sort((a, b) => nextDate(a, today).localeCompare(nextDate(b, today))),
    past: polls
      .filter((poll) => lastDate(poll) < today)
      .sort((a, b) => lastDate(b).localeCompare(lastDate(a))),
  };
}
