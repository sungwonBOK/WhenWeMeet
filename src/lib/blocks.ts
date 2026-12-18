import { cellKey, getPollHours } from "@/lib/availability";
import { MAYBE_WEIGHT } from "@/lib/constants";
import type { EventPoll, Participant, VoteStatus } from "@/types/poll";

export interface RecommendedBlock {
  date: string;
  startHour: number;
  /** 포함하지 않는다. */
  endHour: number;
  score: number;
  available: Participant[];
  maybe: Participant[];
  unavailable: Participant[];
}

export interface RecommendationResult {
  /** 순위대로 정렬됨. */
  blocks: RecommendedBlock[];
  respondents: Participant[];
  missing: Participant[];
  requiresHostChoice: boolean;
}

const SEVERITY: Record<VoteStatus, number> = {
  available: 0,
  maybe: 1,
  unavailable: 2,
};

type StatusLookup = (
  participantId: string,
  date: string,
  hour: number,
) => VoteStatus;

function buildStatusLookup(poll: EventPoll): StatusLookup {
  const painted = new Map<string, VoteStatus>();

  for (const cell of poll.availability) {
    painted.set(
      `${cell.participantId}|${cellKey(cell.date, cell.hour)}`,
      cell.status,
    );
  }

  return (participantId, date, hour) =>
    painted.get(`${participantId}|${cellKey(date, hour)}`) ?? "unavailable";
}

function worstStatus(
  statusOf: StatusLookup,
  participantId: string,
  date: string,
  hours: number[],
): VoteStatus {
  let worst: VoteStatus = "available";

  for (const hour of hours) {
    const status = statusOf(participantId, date, hour);
    if (SEVERITY[status] > SEVERITY[worst]) worst = status;
  }

  return hours.length === 0 ? "unavailable" : worst;
}

function groupByStatus(
  respondents: Participant[],
  statuses: VoteStatus[],
): Pick<RecommendedBlock, "available" | "maybe" | "unavailable" | "score"> {
  const available = respondents.filter((_, i) => statuses[i] === "available");
  const maybe = respondents.filter((_, i) => statuses[i] === "maybe");
  const unavailable = respondents.filter(
    (_, i) => statuses[i] === "unavailable",
  );

  return {
    available,
    maybe,
    unavailable,
    score: available.length + maybe.length * MAYBE_WEIGHT,
  };
}

function compareRank(a: RecommendedBlock, b: RecommendedBlock): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.unavailable.length !== b.unavailable.length) {
    return a.unavailable.length - b.unavailable.length;
  }
  return b.endHour - b.startHour - (a.endHour - a.startHour);
}

function compareBlocks(a: RecommendedBlock, b: RecommendedBlock): number {
  return (
    compareRank(a, b) ||
    a.date.localeCompare(b.date) ||
    a.startHour - b.startHour
  );
}

export function recommendBlocks(
  poll: EventPoll,
  minHours = 1,
): RecommendationResult {
  const respondents = poll.participants.filter((item) => item.submittedAt);
  const missing = poll.participants.filter((item) => !item.submittedAt);
  const hours = getPollHours(poll);
  const length = poll.timeRange ? Math.max(1, Math.floor(minHours)) : 1;
  const statusOf = buildStatusLookup(poll);
  const blocks: RecommendedBlock[] = [];

  if (respondents.length > 0) {
    for (const date of poll.dates) {
      let previous: { block: RecommendedBlock; signature: string } | undefined;

      for (let start = 0; start + length <= hours.length; start += 1) {
        const windowHours = hours.slice(start, start + length);
        const statuses = respondents.map((item) =>
          worstStatus(statusOf, item.id, date, windowHours),
        );
        const signature = statuses.join(",");
        const endHour = windowHours[windowHours.length - 1] + 1;

        if (previous && previous.signature === signature) {
          previous.block.endHour = endHour;
          continue;
        }

        const block: RecommendedBlock = {
          date,
          startHour: windowHours[0],
          endHour,
          ...groupByStatus(respondents, statuses),
        };
        previous = { block, signature };
        blocks.push(block);
      }
    }
  }

  const ranked = blocks.filter((block) => block.score > 0).sort(compareBlocks);
  const [first, second] = ranked;

  return {
    blocks: ranked,
    respondents,
    missing,
    requiresHostChoice: Boolean(
      first && second && compareRank(first, second) === 0,
    ),
  };
}

export interface CellSummary
  extends Pick<RecommendedBlock, "available" | "maybe" | "unavailable"> {
  /** 응답자 대비 점수. 0~1 */
  ratio: number;
}

export function summarizeCells(poll: EventPoll): Record<string, CellSummary> {
  const respondents = poll.participants.filter((item) => item.submittedAt);
  const statusOf = buildStatusLookup(poll);
  const summary: Record<string, CellSummary> = {};

  for (const date of poll.dates) {
    for (const hour of getPollHours(poll)) {
      const statuses = respondents.map((item) => statusOf(item.id, date, hour));
      const { score, ...groups } = groupByStatus(respondents, statuses);
      summary[cellKey(date, hour)] = {
        ...groups,
        ratio: respondents.length === 0 ? 0 : score / respondents.length,
      };
    }
  }

  return summary;
}

/** startsAt, endsAt은 "YYYY-MM-DDTHH:mm:00+09:00" 형식의 한국 시간이다. */
export function listAttendees(
  poll: EventPoll,
  startsAt: string,
  endsAt: string,
): Pick<RecommendedBlock, "available" | "maybe" | "unavailable"> & {
  /** 참여자에게 물어보지 않은 시간이 섞여 있으면 false. */
  isFullyAsked: boolean;
} {
  const respondents = poll.participants.filter((item) => item.submittedAt);
  const statusOf = buildStatusLookup(poll);
  const date = startsAt.slice(0, 10);
  let hours = getPollHours(poll);
  let isFullyAsked = true;

  if (poll.timeRange) {
    const startHour = Number(startsAt.slice(11, 13));
    const endsNextDay = endsAt.slice(0, 10) > date;
    const endHour = endsNextDay
      ? 24
      : Number(endsAt.slice(11, 13)) + (endsAt.slice(14, 16) === "00" ? 0 : 1);
    isFullyAsked =
      startHour >= poll.timeRange.startHour &&
      endHour <= poll.timeRange.endHour &&
      !(endsNextDay && endsAt.slice(11, 16) !== "00:00");
    hours = hours.filter((hour) => hour >= startHour && hour < endHour);
  }

  const statuses = respondents.map((item) =>
    worstStatus(statusOf, item.id, date, hours),
  );
  const { score: _score, ...groups } = groupByStatus(respondents, statuses);

  return { ...groups, isFullyAsked };
}
