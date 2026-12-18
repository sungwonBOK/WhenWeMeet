import type {
  CreatePollInput,
  SlotChoice,
  StoredParticipant,
  StoredPoll,
} from "@/types/poll";

export type SlotError =
  | "slot_not_found"
  | "slot_taken"
  | "name_required"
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
  const name = choice.name?.trim() ?? "";

  if (choice.mode === "new") {
    if (!name) return { ok: false, error: "name_required" };

    const participant: StoredParticipant = {
      id: makeId("slot"),
      name,
      source: "self_created",
      claimStatus: "claimed",
      claimTokenHash: tokenHash,
      slotOrder: poll.participants.length + 1,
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

  return {
    ok: true,
    participantId: slot.id,
    poll: {
      ...poll,
      participants: poll.participants.map((item) =>
        item.id === slot.id
          ? {
              ...item,
              name: choice.mode === "empty" ? name : item.name,
              claimStatus: "claimed",
              claimTokenHash: tokenHash,
              claimedAt,
            }
          : item,
      ),
    },
  };
}
