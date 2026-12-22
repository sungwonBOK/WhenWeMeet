import { NextResponse } from "next/server";
import {
  PollConflictError,
  deletePoll,
  getStoredPoll,
  updatePoll,
} from "@/lib/pollRepository";
import { getRequestTokenHash, getRequestUserId } from "@/lib/serverAuth";
import {
  claimSlotInPoll,
  confirmPollInPoll,
  findParticipantIdByTokenHash,
  leaveSlotInPoll,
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
  | { action: "leave" }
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
) {
  return NextResponse.json({
    poll: toPublicPoll(poll),
    viewer: {
      isHost: Boolean(userId) && poll.hostUserId === userId,
      participantId: findParticipantIdByTokenHash(poll, tokenHash),
    },
  });
}

export async function GET(request: Request, context: RouteContext) {
  const { pollId } = await context.params;
  const poll = await getStoredPoll(pollId);
  if (!poll) return fail("poll_not_found", 404);

  return respond(
    poll,
    getRequestUserId(request),
    getRequestTokenHash(request),
  );
}

export async function DELETE(request: Request, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return fail("login_required", 401);

  const { pollId } = await context.params;
  // 남의 약속인지 없는 약속인지는 구분해 알려 주지 않는다.
  if (!(await deletePoll(pollId, userId))) return fail("poll_not_found", 404);
  return NextResponse.json({ ok: true });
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

  const userId = getRequestUserId(request);
  const tokenHash = getRequestTokenHash(request);
  const outcome: { error?: SlotError } = {};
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

    const claimHash = tokenHash;
    if (!claimHash) return fail("invalid_body", 400);

    poll = await updatePoll(pollId, (current) => {
      const result = claimSlotInPoll(current, choice, claimHash);
      if (!result.ok) {
        outcome.error = result.error;
        return undefined;
      }
      outcome.error = undefined;
      return result.poll;
    });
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
  } else if (body.action === "leave") {
    const leaveHash = tokenHash;
    if (!leaveHash) return fail("forbidden", 403);

    poll = await updatePoll(pollId, (current) => {
      const result = leaveSlotInPoll(current, leaveHash);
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

  return respond(poll, userId, tokenHash);
}
