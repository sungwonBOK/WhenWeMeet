import type {
  CreatePollInput,
  EventOption,
  EventPoll,
  Participant,
  ParticipantChoice,
  Vote,
  VoteStatus,
} from "@/types/domain";
import { getOptionEndDate } from "@/lib/time";

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }

  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeNames(value: string[]): string[] {
  return value
    .map((name) => name.trim())
    .filter(Boolean)
    .filter((name, index, names) => names.indexOf(name) === index);
}

export function createPollFromInput(input: CreatePollInput): EventPoll {
  const createdAt = nowIso();
  const names = normalizeNames(input.participantNames);
  const expectedCount = Math.max(input.expectedCount, 1);
  const namedSlots: Participant[] = names.map((name, index) => ({
    id: makeId("slot"),
    name,
    source: "host_entered",
    claimStatus: "unclaimed",
    slotOrder: index + 1,
  }));
  const emptySlotCount = Math.max(expectedCount - namedSlots.length, 0);
  const emptySlots: Participant[] = Array.from(
    { length: emptySlotCount },
    (_, index) => ({
      id: makeId("slot"),
      name: `빈 자리 ${index + 1}`,
      source: "empty_slot",
      claimStatus: "unclaimed",
      slotOrder: namedSlots.length + index + 1,
    }),
  );
  const options: EventOption[] = input.options.map((option, index) => {
    const startsAt = option.startsAt;
    const endsAt = option.endsAt || getOptionEndDate(startsAt).toISOString();

    return {
      id: makeId("option"),
      label: option.label || `후보 ${index + 1}`,
      startsAt,
      endsAt,
    };
  });

  return {
    id: makeId("poll"),
    title: input.title.trim(),
    eventType: input.eventType,
    expectedCount,
    resultsVisibility: "public_to_participants",
    status: "voting",
    options,
    participants: [...namedSlots, ...emptySlots],
    votes: [],
    createdAt,
    updatedAt: createdAt,
  };
}

export function claimParticipantInPoll(
  poll: EventPoll,
  choice: ParticipantChoice,
): EventPoll {
  const timestamp = nowIso();
  const releasedParticipants = poll.participants.map((participant) => {
    if (participant.userId !== choice.userId) return participant;

    return {
      ...participant,
      userId: undefined,
      claimStatus: "unclaimed" as const,
      releasedAt: timestamp,
    };
  });

  if (choice.mode === "new") {
    const participant: Participant = {
      id: makeId("slot"),
      name: choice.name.trim(),
      userId: choice.userId,
      source: "self_created",
      claimStatus: "claimed",
      slotOrder: releasedParticipants.length + 1,
      claimedAt: timestamp,
    };

    return {
      ...poll,
      participants: [...releasedParticipants, participant],
    };
  }

  return {
    ...poll,
    participants: releasedParticipants.map((participant) => {
      if (participant.id !== choice.slotId) return participant;

      return {
        ...participant,
        name:
          choice.mode === "empty" && choice.name.trim()
            ? choice.name.trim()
            : participant.name,
        userId: choice.userId,
        claimStatus: "claimed",
        claimedAt: timestamp,
      };
    }),
  };
}

export function releaseParticipantInPoll(
  poll: EventPoll,
  participantId: string,
  userId: string,
): EventPoll {
  const timestamp = nowIso();

  return {
    ...poll,
    participants: poll.participants.map((participant) => {
      if (participant.id !== participantId || participant.userId !== userId) {
        return participant;
      }

      return {
        ...participant,
        userId: undefined,
        claimStatus: "unclaimed",
        releasedAt: timestamp,
      };
    }),
  };
}

export function submitVotesInPoll(
  poll: EventPoll,
  participantId: string,
  userId: string,
  statuses: Record<string, VoteStatus>,
): EventPoll {
  const participant = poll.participants.find((item) => item.id === participantId);

  if (!participant || participant.userId !== userId) {
    return poll;
  }

  const keptVotes = poll.votes.filter(
    (vote) => vote.participantId !== participantId,
  );
  const nextVotes: Vote[] = poll.options
    .map((option) => {
      const status = statuses[option.id];
      if (!status) return undefined;

      return {
        optionId: option.id,
        participantId,
        voterUserId: userId,
        status,
      };
    })
    .filter((vote): vote is Vote => Boolean(vote));

  return {
    ...poll,
    votes: [...keptVotes, ...nextVotes],
  };
}

export function confirmPollOptionInPoll(
  poll: EventPoll,
  optionId: string,
): EventPoll {
  return {
    ...poll,
    status: "confirmed",
    confirmedOptionId: optionId,
  };
}

export function findParticipantByUser(
  poll: EventPoll,
  userId: string,
): Participant | undefined {
  return poll.participants.find((participant) => participant.userId === userId);
}

export function getParticipantVoteMap(
  poll: EventPoll,
  participantId: string,
): Record<string, VoteStatus> {
  return Object.fromEntries(
    poll.votes
      .filter((vote) => vote.participantId === participantId)
      .map((vote) => [vote.optionId, vote.status]),
  );
}

