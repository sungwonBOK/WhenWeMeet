import { NextResponse } from "next/server";
import {
  generateParticipantToken,
  hashParticipantToken,
} from "@/lib/participantToken";
import {
  PollConflictError,
  getStoredPoll,
  updatePoll,
} from "@/lib/pollRepository";
import { getRequestTokenHash, getRequestUserId } from "@/lib/serverAuth";
import {
  claimSlotInPoll,
  confirmPollInPoll,
  findParticipantIdByTokenHash,
  releaseSlotInPoll,
  submitAvailabilityInPoll,
  toPublicPoll,
  type SlotError,
} from "@/lib/slots";
import type { CellInput, SlotChoice, StoredPoll } from "@/types/poll";

type RouteContext = { params: Promise<{ pollId: string }> };

type PatchBody =
  | { action: "claim"; choice: SlotChoice }
  | { action: "submit"; cells: CellInput[] }
  | { action: "release"; participantId: string }
  | { action: "confirm"; startsAt: string; endsAt: string };

const CHOICE_MODES = ["existing", "empty", "new"];
const KST_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+09:00$/;

const ERROR_STATUS: Record<SlotError, number> = {
  slot_not_found: 404,
  slot_taken: 409,
  name_required: 400,
  name_taken: 409,
  forbidden: 403,
};

function isValidConfirmation(startsAt: string, endsAt: string): boolean {
  return (
    KST_ISO.test(startsAt) &&
    KST_ISO.test(endsAt) &&
    Date.parse(startsAt) < Date.parse(endsAt)
  );
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function respond(
  poll: StoredPoll,
  userId: string | undefined,
  tokenHash: string | undefined,
  extra: Record<string, unknown> = {},
) {
  return NextResponse.json({
    poll: toPublicPoll(poll),
    viewer: {
      isHost: Boolean(userId) && poll.hostUserId === userId,
      participantId: findParticipantIdByTokenHash(poll, tokenHash),
    },
    ...extra,
  });
}

export async function GET(request: Request, context: RouteContext) {
  const { pollId } = await context.params;
  const poll = await getStoredPoll(pollId);
  if (!poll) return fail("poll_not_found", 404);

  return respond(
    poll,
    await getRequestUserId(request),
    getRequestTokenHash(request),
  );
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    return await handlePatch(request, context);
  } catch (error) {
    if (error instanceof PollConflictError) return fail("busy", 503);
    throw error;
  }
}

async function handlePatch(request: Request, context: RouteContext) {
  const { pollId } = await context.params;
  const body = (await request.json().catch(() => null)) as PatchBody | null;
  if (!body) return fail("invalid_body", 400);

  const userId = await getRequestUserId(request);
  let tokenHash = getRequestTokenHash(request);
  const outcome: { error?: SlotError } = {};
  const extra: Record<string, unknown> = {};
  let poll: StoredPoll | undefined;

  if (body.action === "claim") {
    const choice = body.choice;
    if (
      !choice ||
      !CHOICE_MODES.includes(choice.mode) ||
      (choice.name !== undefined && typeof choice.name !== "string")
    ) {
      return fail("invalid_body", 400);
    }

    const token = generateParticipantToken();
    const newHash = hashParticipantToken(token);

    poll = await updatePoll(pollId, (current) => {
      const result = claimSlotInPoll(current, choice, newHash);
      if (!result.ok) {
        outcome.error = result.error;
        return undefined;
      }
      outcome.error = undefined;
      return result.poll;
    });
    tokenHash = newHash;
    extra.participantToken = token;
  } else if (body.action === "submit") {
    const submitHash = tokenHash;
    if (!submitHash) return fail("forbidden", 403);
    if (
      !Array.isArray(body.cells) ||
      !body.cells.every((cell) => cell && typeof cell === "object")
    ) {
      return fail("invalid_body", 400);
    }

    poll = await updatePoll(pollId, (current) => {
      const result = submitAvailabilityInPoll(current, submitHash, body.cells);
      if (!result.ok) {
        outcome.error = result.error;
        return undefined;
      }
      outcome.error = undefined;
      return result.poll;
    });
  } else if (body.action === "release" || body.action === "confirm") {
    if (
      body.action === "confirm" &&
      !isValidConfirmation(body.startsAt, body.endsAt)
    ) {
      return fail("invalid_body", 400);
    }

    poll = await updatePoll(pollId, (current) => {
      if (!userId || current.hostUserId !== userId) {
        outcome.error = "forbidden";
        return undefined;
      }
      outcome.error = undefined;
      return body.action === "release"
        ? releaseSlotInPoll(current, body.participantId)
        : confirmPollInPoll(current, body.startsAt, body.endsAt);
    });
  } else {
    return fail("unknown_action", 400);
  }

  if (!poll) return fail("poll_not_found", 404);
  if (outcome.error) return fail(outcome.error, ERROR_STATUS[outcome.error]);

  return respond(poll, userId, tokenHash, extra);
}
