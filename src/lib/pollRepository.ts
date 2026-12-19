import { createPollFromInput } from "@/lib/slots";
import { query } from "@/lib/database";
import type {
  AvailabilityCell,
  CreatePollInput,
  StoredParticipant,
  StoredPoll,
} from "@/types/poll";

/** 단톡방 전원이 한꺼번에 제출해도 버틸 만큼 넉넉하게 둔다. */
const MAX_SAVE_ATTEMPTS = 20;
const RETRY_DELAY_MS = 40;

export class PollConflictError extends Error {}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function normalizeParticipant(raw: Record<string, unknown>): StoredParticipant {
  return {
    id: String(raw.id),
    name: String(raw.name),
    source: raw.source as StoredParticipant["source"],
    claimStatus: raw.claimStatus as StoredParticipant["claimStatus"],
    claimTokenHash: optionalString(raw.claimTokenHash),
    slotOrder: Number(raw.slotOrder),
    claimedAt: optionalString(raw.claimedAt),
    releasedAt: optionalString(raw.releasedAt),
    submittedAt: optionalString(raw.submittedAt),
  };
}

function normalizeCell(raw: Record<string, unknown>): AvailabilityCell {
  return {
    participantId: String(raw.participantId),
    date: String(raw.date),
    hour: Number(raw.hour),
    status: raw.status as AvailabilityCell["status"],
  };
}

function normalizePoll(value: unknown): StoredPoll | undefined {
  if (!value || typeof value !== "object") return undefined;

  const raw = value as Record<string, unknown>;
  const list = (key: string) =>
    (Array.isArray(raw[key]) ? raw[key] : []) as Array<Record<string, unknown>>;
  const timeRange = raw.timeRange as StoredPoll["timeRange"] | null | undefined;

  return {
    id: String(raw.id),
    hostUserId: String(raw.hostUserId),
    version: Number(raw.version),
    title: String(raw.title),
    eventType: raw.eventType as StoredPoll["eventType"],
    expectedCount: Number(raw.expectedCount),
    status: raw.status as StoredPoll["status"],
    dates: (Array.isArray(raw.dates) ? raw.dates : []).map(String),
    timeRange: timeRange
      ? {
          startHour: Number(timeRange.startHour),
          endHour: Number(timeRange.endHour),
        }
      : undefined,
    participants: list("participants").map(normalizeParticipant),
    availability: list("availability").map(normalizeCell),
    confirmedStartsAt: optionalString(raw.confirmedStartsAt),
    confirmedEndsAt: optionalString(raw.confirmedEndsAt),
    createdAt: optionalString(raw.createdAt),
    updatedAt: optionalString(raw.updatedAt),
  };
}

async function savePoll(
  poll: StoredPoll,
  expectedVersion: number | null,
): Promise<StoredPoll> {
  try {
    const [row] = await query<{ data: unknown }>(
      "select app_save_poll($1::jsonb, $2::integer) as data",
      [JSON.stringify(poll), expectedVersion],
    );
    const saved = normalizePoll(row?.data);
    if (!saved) throw new Error("Database returned an invalid poll payload");
    return saved;
  } catch (error) {
    if (error instanceof Error && error.message.includes("version_conflict")) {
      throw new PollConflictError(error.message);
    }
    throw error;
  }
}

export async function getStoredPoll(
  pollId: string,
): Promise<StoredPoll | undefined> {
  const [row] = await query<{ data: unknown }>(
    "select app_get_poll($1) as data",
    [pollId],
  );
  return normalizePoll(row?.data);
}

export async function listPollsByHost(
  hostUserId: string,
): Promise<StoredPoll[]> {
  const [row] = await query<{ data: unknown }>(
    "select app_list_polls_by_host($1) as data",
    [hostUserId],
  );

  return (Array.isArray(row?.data) ? row.data : [])
    .map(normalizePoll)
    .filter((poll): poll is StoredPoll => Boolean(poll));
}

export async function createPoll(
  input: CreatePollInput,
  hostUserId: string,
): Promise<StoredPoll> {
  return savePoll(createPollFromInput(input, hostUserId), null);
}

/** 모임장 본인의 약속만 지운다. 참여자와 응답도 함께 지워진다. */
export async function deletePoll(
  pollId: string,
  hostUserId: string,
): Promise<boolean> {
  const rows = await query(
    "delete from event_polls where id = $1 and host_user_id = $2 returning id",
    [pollId, hostUserId],
  );
  return rows.length > 0;
}

/**
 * 약속을 읽고, update로 바꾸고, 읽은 버전 그대로일 때만 저장한다.
 * 그 사이 다른 저장이 끼어들었으면 처음부터 다시 한다.
 * update가 undefined를 돌려주면 저장하지 않고 읽은 약속을 그대로 돌려준다.
 */
export async function updatePoll(
  pollId: string,
  update: (poll: StoredPoll) => StoredPoll | undefined,
): Promise<StoredPoll | undefined> {
  for (let attempt = 1; ; attempt += 1) {
    const poll = await getStoredPoll(pollId);
    if (!poll) return undefined;

    const next = update(poll);
    if (!next) return poll;

    try {
      return await savePoll(next, poll.version);
    } catch (error) {
      const canRetry =
        error instanceof PollConflictError && attempt < MAX_SAVE_ATTEMPTS;
      if (!canRetry) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, Math.random() * RETRY_DELAY_MS * Math.min(attempt, 5)),
      );
    }
  }
}
