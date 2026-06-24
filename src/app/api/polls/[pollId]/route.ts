import { NextResponse } from "next/server";
import {
  claimParticipant,
  confirmPollOption,
  getPoll,
  releaseParticipant,
  submitVotes,
} from "@/lib/pollRepository";
import type { ParticipantChoice, VoteStatus } from "@/types/domain";

type RouteContext = {
  params: { pollId: string } | Promise<{ pollId: string }>;
};

type PatchBody =
  | {
      action: "claim";
      choice: ParticipantChoice;
    }
  | {
      action: "release";
      participantId: string;
      userId: string;
    }
  | {
      action: "vote";
      participantId: string;
      userId: string;
      statuses: Record<string, VoteStatus>;
    }
  | {
      action: "confirm";
      optionId: string;
    };

export async function GET(_request: Request, context: RouteContext) {
  const { pollId } = await context.params;
  const poll = await getPoll(pollId);

  if (!poll) {
    return NextResponse.json({ error: "Poll not found" }, { status: 404 });
  }

  return NextResponse.json({ poll });
}

export async function PATCH(request: Request, context: RouteContext) {
  const { pollId } = await context.params;
  const body = (await request.json()) as PatchBody;
  let poll;

  if (body.action === "claim") {
    poll = await claimParticipant(pollId, body.choice);
  } else if (body.action === "release") {
    poll = await releaseParticipant(pollId, body.participantId, body.userId);
  } else if (body.action === "vote") {
    poll = await submitVotes(pollId, body.participantId, body.userId, body.statuses);
  } else if (body.action === "confirm") {
    poll = await confirmPollOption(pollId, body.optionId);
  }

  if (!poll) {
    return NextResponse.json({ error: "Poll not found" }, { status: 404 });
  }

  return NextResponse.json({ poll });
}

