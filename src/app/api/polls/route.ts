import { NextResponse } from "next/server";
import {
  clearPolls,
  createPoll,
  listPolls,
} from "@/lib/pollRepository";
import type { CreatePollInput } from "@/types/domain";

export async function GET() {
  const polls = await listPolls();
  return NextResponse.json({ polls });
}

export async function POST(request: Request) {
  const input = (await request.json()) as CreatePollInput;
  const poll = await createPoll(input);
  return NextResponse.json({ poll }, { status: 201 });
}

export async function DELETE() {
  await clearPolls();
  return NextResponse.json({ ok: true });
}

