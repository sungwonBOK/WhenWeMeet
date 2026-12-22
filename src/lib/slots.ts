import { cellKey, getPollHours } from "@/lib/availability";
import { cleanName } from "@/lib/names";
import type {
  AvailabilityCell,
  CellInput,
  CreatePollInput,
  EventPoll,
  SlotChoice,
  StoredParticipant,
  StoredPoll,
} from "@/types/poll";

export type SlotError =
  | "slot_not_found"
  | "slot_taken"
  | "name_required"
  | "name_taken"
  | "forbidden";

export type SlotResult =
  | { ok: true; poll: StoredPoll; participantId: string }
  | { ok: false; error: SlotError };

function makeId(prefix: string, length = 12): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, length)}`;
}

export function createPollFromInput(
  input: CreatePollInput,
  hostUserId: string,
  now: Date = new Date(),
): StoredPoll {
  const createdAt = now.toISOString();
  const named: StoredParticipant[] = input.participantNames.map(
    (name, index) => ({
      id: makeId("slot"),
      name,
      source: "host_entered",
      claimStatus: "unclaimed",
      slotOrder: index + 1,
    }),
  );
  const emptyCount = Math.max(input.expectedCount - named.length, 0);
  const empty: StoredParticipant[] = Array.from(
    { length: emptyCount },
    (_, index) => ({
      id: makeId("slot"),
      name: `빈 자리 ${index + 1}`,
      source: "empty_slot",
      claimStatus: "unclaimed",
      slotOrder: named.length + index + 1,
    }),
  );

  return {
    id: makeId("poll", 16),
    hostUserId,
    version: 0,
    title: input.title,
    eventType: input.eventType,
    expectedCount: input.expectedCount,
    status: "voting",
    dates: input.dates,
    timeRange: input.timeRange,
    participants: [...named, ...empty],
    availability: [],
    createdAt,
    updatedAt: createdAt,
  };
}

export function claimSlotInPoll(
  poll: StoredPoll,
  choice: SlotChoice,
  tokenHash: string,
  now: Date = new Date(),
): SlotResult {
  const claimedAt = now.toISOString();
  // 같은 기기가 다시 보낸 요청이면 이미 가진 자리를 돌려준다.
  const ownedId = findParticipantIdByTokenHash(poll, tokenHash);
  if (ownedId) return { ok: true, poll, participantId: ownedId };

  const name = cleanName(choice.name ?? "");
  const isNameTaken = poll.participants.some((item) => item.name === name);

  if (choice.mode === "new") {
    if (!name) return { ok: false, error: "name_required" };
    if (isNameTaken) return { ok: false, error: "name_taken" };

    const participant: StoredParticipant = {
      id: makeId("slot"),
      name,
      source: "self_created",
      claimStatus: "claimed",
      claimTokenHash: tokenHash,
      // 중간 자리가 빠졌어도 번호가 겹치지 않게 마지막 번호 뒤에 붙인다.
      slotOrder: Math.max(0, ...poll.participants.map((p) => p.slotOrder)) + 1,
      claimedAt,
    };

    return {
      ok: true,
      participantId: participant.id,
      poll: { ...poll, participants: [...poll.participants, participant] },
    };
  }

  const slot = poll.participants.find((item) => item.id === choice.slotId);
  if (!slot) return { ok: false, error: "slot_not_found" };
  if (slot.claimStatus === "claimed") return { ok: false, error: "slot_taken" };
  if (choice.mode === "empty" && !name) {
    return { ok: false, error: "name_required" };
  }
  if (choice.mode === "empty" && isNameTaken) {
    return { ok: false, error: "name_taken" };
  }

  return {
    ok: true,
    participantId: slot.id,
    poll: {
      ...poll,
      participants: poll.participants.map((item) =>
        item.id === slot.id
          ? {
              ...item,
              // 이름이 생긴 빈 자리는 더 이상 빈 자리가 아니다.
              ...(choice.mode === "empty"
                ? { name, source: "self_created" as const }
                : {}),
              claimStatus: "claimed",
              claimTokenHash: tokenHash,
              claimedAt,
            }
          : item,
      ),
    },
  };
}

export function findParticipantIdByTokenHash(
  poll: StoredPoll,
  tokenHash: string | undefined,
): string | undefined {
  if (!tokenHash) return undefined;

  return poll.participants.find(
    (item) =>
      item.claimStatus === "claimed" && item.claimTokenHash === tokenHash,
  )?.id;
}

export function submitAvailabilityInPoll(
  poll: StoredPoll,
  tokenHash: string,
  cells: CellInput[],
  now: Date = new Date(),
): SlotResult {
  const participantId = findParticipantIdByTokenHash(poll, tokenHash);
  if (!participantId) return { ok: false, error: "forbidden" };

  const dates = new Set(poll.dates);
  const hours = new Set(getPollHours(poll));
  const accepted = new Map<string, AvailabilityCell>();

  for (const cell of cells) {
    if (!dates.has(cell.date) || !hours.has(cell.hour)) continue;
    if (cell.status !== "available" && cell.status !== "maybe") continue;

    accepted.set(cellKey(cell.date, cell.hour), {
      participantId,
      date: cell.date,
      hour: cell.hour,
      status: cell.status,
    });
  }

  return {
    ok: true,
    participantId,
    poll: {
      ...poll,
      participants: poll.participants.map((item) =>
        item.id === participantId
          ? { ...item, submittedAt: now.toISOString() }
          : item,
      ),
      availability: [
        ...poll.availability.filter(
          (cell) => cell.participantId !== participantId,
        ),
        ...accepted.values(),
      ],
    },
  };
}

export function releaseSlotInPoll(
  poll: StoredPoll,
  participantId: string,
  now: Date = new Date(),
): StoredPoll {
  return {
    ...poll,
    participants: poll.participants.map((item) =>
      item.id === participantId
        ? {
            ...item,
            claimStatus: "unclaimed",
            claimTokenHash: undefined,
            submittedAt: undefined,
            releasedAt: now.toISOString(),
          }
        : item,
    ),
    availability: poll.availability.filter(
      (cell) => cell.participantId !== participantId,
    ),
  };
}

/**
 * 참여자가 잘못 고른 이름을 스스로 내려놓는다. 자기 토큰의 자리만 비울 수 있고,
 * 이번에 직접 적어 넣은 이름은 함께 지운다.
 */
export function leaveSlotInPoll(
  poll: StoredPoll,
  tokenHash: string,
  now: Date = new Date(),
): SlotResult {
  const participantId = findParticipantIdByTokenHash(poll, tokenHash);
  const slot = poll.participants.find((item) => item.id === participantId);
  if (!slot) return { ok: false, error: "forbidden" };

  const released = releaseSlotInPoll(poll, slot.id, now);
  // releasedAt이 있으면 모임장이 한 번 비운 이름이라 이번에 적은 것이 아니다.
  if (slot.source !== "self_created" || slot.releasedAt) {
    return { ok: true, participantId: slot.id, poll: released };
  }

  // 인원 밖으로 새로 들어온 자리는 없애고, 빈 자리는 빈 자리로 되돌린다.
  const namedCount = poll.participants.filter(
    (item) => item.source === "host_entered",
  ).length;
  const participants =
    slot.slotOrder > poll.expectedCount
      ? released.participants.filter((item) => item.id !== slot.id)
      : released.participants.map((item) =>
          item.id === slot.id
            ? {
                ...item,
                name: `빈 자리 ${slot.slotOrder - namedCount}`,
                source: "empty_slot" as const,
              }
            : item,
        );

  return {
    ok: true,
    participantId: slot.id,
    poll: { ...released, participants },
  };
}

export function confirmPollInPoll(
  poll: StoredPoll,
  startsAt: string,
  endsAt: string,
): StoredPoll {
  return {
    ...poll,
    status: "confirmed",
    confirmedStartsAt: startsAt,
    confirmedEndsAt: endsAt,
  };
}

export function toPublicPoll(poll: StoredPoll): EventPoll {
  const { hostUserId: _hostUserId, version: _version, ...rest } = poll;

  return {
    ...rest,
    participants: poll.participants.map(
      ({ claimTokenHash: _claimTokenHash, ...participant }) => participant,
    ),
  };
}
