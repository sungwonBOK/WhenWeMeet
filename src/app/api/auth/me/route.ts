import { NextResponse } from "next/server";
import { clearSession, getRequestUserId } from "@/lib/serverAuth";

export async function GET(request: Request) {
  return NextResponse.json({ userId: getRequestUserId(request) ?? null });
}

/** 로그아웃. */
export async function DELETE(request: Request) {
  const response = NextResponse.json({ ok: true });
  clearSession(response, request);
  return response;
}
