"use client";

import type {
  CreatePollInput,
  EventPoll,
  ParticipantChoice,
  VoteStatus,
} from "@/types/domain";
import {
  findParticipantByUser,
  getParticipantVoteMap,
} from "@/lib/pollLogic";

async function requestJson<T>(
  input: RequestInfo,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function listPolls(): Promise<EventPoll[]> {
  const payload = await requestJson<{ polls: EventPoll[] }>("/api/polls");
  return payload.polls;
}

export async function clearPolls(): Promise<void> {
  await fetch("/api/polls", {
    method: "DELETE",
  });
}

export async function getPoll(pollId: string): Promise<EventPoll | undefined> {
  const response = await fetch(`/api/polls/${pollId}`);

  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);

  const payload = (await response.json()) as { poll: EventPoll };
  return payload.poll;
}

export async function createPoll(input: CreatePollInput): Promise<EventPoll> {
  const payload = await requestJson<{ poll: EventPoll }>("/api/polls", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return payload.poll;
}

export async function claimParticipant(
  pollId: string,
  choice: ParticipantChoice,
): Promise<EventPoll> {
  const payload = await requestJson<{ poll: EventPoll }>(`/api/polls/${pollId}`, {
    method: "PATCH",
    body: JSON.stringify({
      action: "claim",
      choice,
    }),
  });
  return payload.poll;
}

export async function releaseParticipant(
  pollId: string,
  participantId: string,
  userId: string,
): Promise<EventPoll> {
  const payload = await requestJson<{ poll: EventPoll }>(`/api/polls/${pollId}`, {
    method: "PATCH",
    body: JSON.stringify({
      action: "release",
      participantId,
      userId,
    }),
  });
  return payload.poll;
}

export async function submitVotes(
  pollId: string,
  participantId: string,
  userId: string,
  statuses: Record<string, VoteStatus>,
): Promise<EventPoll> {
  const payload = await requestJson<{ poll: EventPoll }>(`/api/polls/${pollId}`, {
    method: "PATCH",
    body: JSON.stringify({
      action: "vote",
      participantId,
      userId,
      statuses,
    }),
  });
  return payload.poll;
}

export async function confirmPollOption(
  pollId: string,
  optionId: string,
): Promise<EventPoll> {
  const payload = await requestJson<{ poll: EventPoll }>(`/api/polls/${pollId}`, {
    method: "PATCH",
    body: JSON.stringify({
      action: "confirm",
      optionId,
    }),
  });
  return payload.poll;
}

export { findParticipantByUser, getParticipantVoteMap };
