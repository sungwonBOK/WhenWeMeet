import { NextResponse } from "next/server";
import { todayInKst } from "@/lib/dates";
import { validateCreatePollInput } from "@/lib/pollInput";
import { createPoll, listPollsByHost } from "@/lib/pollRepository";
import { getRequestUserId } from "@/lib/serverAuth";
import { toPublicPoll } from "@/lib/slots";

export async function GET(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) return NextResponse.json({ polls: [] });

  const polls = await listPollsByHost(userId);
  return NextResponse.json({ polls: polls.map(toPublicPoll) });
}

export async function POST(request: Request) {
  const userId = await getRequestUserId(request);
  if (!userId) {
    return NextResponse.json({ error: "login_required" }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const validation = validateCreatePollInput(body, todayInKst());
  if (!validation.ok) {
    return NextResponse.json(
      { error: "invalid_input", details: validation.errors },
      { status: 400 },
    );
  }

  const poll = await createPoll(validation.value, userId);
  return NextResponse.json({ poll: toPublicPoll(poll) }, { status: 201 });
}
