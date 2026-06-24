import type {
  CreatePollInput,
  EventOption,
  EventPoll,
  Participant,
  ParticipantChoice,
  Vote,
  VoteStatus,
} from "@/types/domain";
import {
  claimParticipantInPoll,
  confirmPollOptionInPoll,
  createPollFromInput,
  releaseParticipantInPoll,
  submitVotesInPoll,
} from "@/lib/pollLogic";
import {
  createSupabaseServerClient,
  getSupabaseAppSecret,
} from "@/lib/supabaseServer";

function toOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function normalizeOption(value: Record<string, unknown>): EventOption {
  return {
    id: String(value.id),
    label: String(value.label),
    startsAt: String(value.startsAt),
    endsAt: toOptionalString(value.endsAt),
  };
}

function normalizeParticipant(value: Record<string, unknown>): Participant {
  const slotOrder =
    typeof value.slotOrder === "number" ? value.slotOrder : undefined;

  return {
    id: String(value.id),
    name: String(value.name),
    userId: toOptionalString(value.userId),
    source: value.source as Participant["source"],
    claimStatus: value.claimStatus as Participant["claimStatus"],
    slotOrder,
    claimedAt: toOptionalString(value.claimedAt),
    releasedAt: toOptionalString(value.releasedAt),
  };
}

function normalizeVote(value: Record<string, unknown>): Vote {
  return {
    optionId: String(value.optionId),
    participantId: String(value.participantId),
    voterUserId: String(value.voterUserId),
    status: value.status as VoteStatus,
  };
}

function normalizePoll(value: unknown): EventPoll | undefined {
  if (!value || typeof value !== "object") return undefined;

  const raw = value as Record<string, unknown>;
  const options = Array.isArray(raw.options) ? raw.options : [];
  const participants = Array.isArray(raw.participants) ? raw.participants : [];
  const votes = Array.isArray(raw.votes) ? raw.votes : [];

  return {
    id: String(raw.id),
    title: String(raw.title),
    description: toOptionalString(raw.description),
    eventType: raw.eventType as EventPoll["eventType"],
    expectedCount: Number(raw.expectedCount),
    resultsVisibility: "public_to_participants",
    status: raw.status as EventPoll["status"],
    options: options.map((item) => normalizeOption(item as Record<string, unknown>)),
    participants: participants.map((item) =>
      normalizeParticipant(item as Record<string, unknown>),
    ),
    votes: votes.map((item) => normalizeVote(item as Record<string, unknown>)),
    confirmedOptionId: toOptionalString(raw.confirmedOptionId),
    createdAt: toOptionalString(raw.createdAt),
    updatedAt: toOptionalString(raw.updatedAt),
  };
}

async function callRpc<T>(
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase.rpc(name, {
    p_app_secret: getSupabaseAppSecret(),
    ...args,
  });

  if (error) {
    throw new Error(`${name} failed: ${error.message}`);
  }

  return data as T;
}

async function savePoll(poll: EventPoll): Promise<EventPoll> {
  const nextPoll = {
    ...poll,
    updatedAt: new Date().toISOString(),
  };
  const saved = await callRpc<unknown>("app_save_poll", {
    p_poll: nextPoll,
  });
  const normalized = normalizePoll(saved);

  if (!normalized) {
    throw new Error("Supabase returned an invalid poll payload");
  }

  return normalized;
}

export async function listPolls(): Promise<EventPoll[]> {
  const data = await callRpc<unknown[]>("app_list_polls", {});
  return Array.isArray(data)
    ? data.map((item) => normalizePoll(item)).filter((item): item is EventPoll => Boolean(item))
    : [];
}

export async function clearPolls(): Promise<void> {
  await callRpc<void>("app_clear_polls", {});
}

export async function getPoll(pollId: string): Promise<EventPoll | undefined> {
  const data = await callRpc<unknown>("app_get_poll", {
    p_poll_id: pollId,
  });
  return normalizePoll(data);
}

export async function createPoll(input: CreatePollInput): Promise<EventPoll> {
  return savePoll(createPollFromInput(input));
}

export async function claimParticipant(
  pollId: string,
  choice: ParticipantChoice,
): Promise<EventPoll | undefined> {
  const poll = await getPoll(pollId);
  if (!poll) return undefined;

  return savePoll(claimParticipantInPoll(poll, choice));
}

export async function releaseParticipant(
  pollId: string,
  participantId: string,
  userId: string,
): Promise<EventPoll | undefined> {
  const poll = await getPoll(pollId);
  if (!poll) return undefined;

  return savePoll(releaseParticipantInPoll(poll, participantId, userId));
}

export async function submitVotes(
  pollId: string,
  participantId: string,
  userId: string,
  statuses: Record<string, VoteStatus>,
): Promise<EventPoll | undefined> {
  const poll = await getPoll(pollId);
  if (!poll) return undefined;

  return savePoll(submitVotesInPoll(poll, participantId, userId, statuses));
}

export async function confirmPollOption(
  pollId: string,
  optionId: string,
): Promise<EventPoll | undefined> {
  const poll = await getPoll(pollId);
  if (!poll) return undefined;

  return savePoll(confirmPollOptionInPoll(poll, optionId));
}

