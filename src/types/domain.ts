export type PollStatus = "voting" | "confirmed" | "cancelled";

export type VoteStatus = "available" | "maybe" | "unavailable";

export type ParticipantSource = "host_entered" | "empty_slot" | "self_created";

export type ParticipantClaimStatus = "unclaimed" | "claimed";

export type EventType =
  | "friend"
  | "team"
  | "club"
  | "couple"
  | "family"
  | "other";

export interface EventOption {
  id: string;
  label: string;
  startsAt: string;
  endsAt?: string;
}

export interface Participant {
  id: string;
  name: string;
  userId?: string;
  source: ParticipantSource;
  claimStatus: ParticipantClaimStatus;
  slotOrder?: number;
  claimedAt?: string;
  releasedAt?: string;
}

export interface Vote {
  optionId: string;
  participantId: string;
  voterUserId: string;
  status: VoteStatus;
}

export interface EventPoll {
  id: string;
  title: string;
  description?: string;
  eventType?: EventType;
  expectedCount: number;
  resultsVisibility: "public_to_participants";
  status: PollStatus;
  options: EventOption[];
  participants: Participant[];
  votes: Vote[];
  confirmedOptionId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreatePollInput {
  title: string;
  eventType?: EventType;
  expectedCount: number;
  participantNames: string[];
  options: Array<{
    label: string;
    startsAt: string;
    endsAt?: string;
  }>;
}

export interface ParticipantChoice {
  mode: "existing" | "empty" | "new";
  slotId?: string;
  name: string;
  userId: string;
}

export interface OptionResult {
  option: EventOption;
  availableCount: number;
  maybeCount: number;
  unavailableCount: number;
  missingCount: number;
  score: number;
}

export interface RecommendationResult {
  topOptions: OptionResult[];
  rankedOptions: OptionResult[];
  requiresHostChoice: boolean;
}
