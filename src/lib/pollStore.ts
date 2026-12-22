"use client";

import {
  ensureParticipantToken,
  loadParticipantToken,
} from "@/lib/participantTokenStore";
import type {
  CellInput,
  CreatePollInput,
  EventPoll,
  PollViewer,
  SlotChoice,
} from "@/types/poll";

export interface PollView {
  poll: EventPoll;
  viewer: PollViewer;
}

export class PollRequestError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly details: string[] = [],
  ) {
    super(code);
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; pollId?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const participantToken = options.pollId
    ? loadParticipantToken(options.pollId)
    : undefined;
  if (participantToken) headers["X-Participant-Token"] = participantToken;

  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    details?: string[];
  };

  if (!response.ok) {
    throw new PollRequestError(
      payload.error ?? "request_failed",
      response.status,
      payload.details,
    );
  }

  return payload as T;
}

function patch(pollId: string, body: unknown) {
  return request<PollView>(`/api/polls/${pollId}`, {
    method: "PATCH",
    body,
    pollId,
  });
}

export async function listMyPolls(): Promise<EventPoll[]> {
  return (await request<{ polls: EventPoll[] }>("/api/polls")).polls;
}

export async function getPoll(pollId: string): Promise<PollView | undefined> {
  try {
    return await request<PollView>(`/api/polls/${pollId}`, { pollId });
  } catch (error) {
    if (error instanceof PollRequestError && error.status === 404) {
      return undefined;
    }
    throw error;
  }
}

export async function createPoll(input: CreatePollInput): Promise<EventPoll> {
  const payload = await request<{ poll: EventPoll }>("/api/polls", {
    method: "POST",
    body: input,
  });
  return payload.poll;
}

export async function deletePoll(pollId: string): Promise<void> {
  try {
    await request(`/api/polls/${pollId}`, { method: "DELETE" });
  } catch (error) {
    // 다른 기기에서 이미 지운 약속이면 지워진 것으로 본다.
    if (!(error instanceof PollRequestError && error.status === 404)) throw error;
  }
}

export function claimSlot(
  pollId: string,
  choice: SlotChoice,
): Promise<PollView> {
  ensureParticipantToken(pollId);
  return patch(pollId, { action: "claim", choice });
}

export function submitAvailability(
  pollId: string,
  cells: CellInput[],
): Promise<PollView> {
  return patch(pollId, { action: "submit", cells });
}

/** 이 기기가 고른 이름을 내려놓는다. */
export function leaveSlot(pollId: string): Promise<PollView> {
  return patch(pollId, { action: "leave" });
}

export function releaseSlot(
  pollId: string,
  participantId: string,
): Promise<PollView> {
  return patch(pollId, { action: "release", participantId });
}

export function confirmPoll(
  pollId: string,
  startsAt: string,
  endsAt: string,
): Promise<PollView> {
  return patch(pollId, { action: "confirm", startsAt, endsAt });
}
