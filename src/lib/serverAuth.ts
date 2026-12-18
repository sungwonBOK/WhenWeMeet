import type { NextResponse } from "next/server";
import { requiredEnv } from "@/lib/env";
import { hashParticipantToken } from "@/lib/participantToken";
import {
  createSessionToken,
  readSessionToken,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/session";

const SESSION_COOKIE = "wwm_session";

export function readCookie(request: Request, name: string): string | undefined {
  const pair = (request.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((item) => item.startsWith(`${name}=`));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : undefined;
}

/** 브라우저가 보고 있는 주소. 배포 환경의 프록시 뒤에서도 맞아야 한다. */
export function getRequestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const protocol =
    request.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1);
  return `${protocol}://${host}`;
}

export function cookieOptions(request: Request, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: getRequestOrigin(request).startsWith("https:"),
    path: "/",
    maxAge,
  };
}

export function setSession(
  response: NextResponse,
  request: Request,
  userId: string,
): void {
  response.cookies.set(
    SESSION_COOKIE,
    createSessionToken(userId, requiredEnv("SESSION_SECRET")),
    cookieOptions(request, SESSION_MAX_AGE_SECONDS),
  );
}

export function clearSession(response: NextResponse, request: Request): void {
  response.cookies.set(SESSION_COOKIE, "", cookieOptions(request, 0));
}

export function getRequestUserId(request: Request): string | undefined {
  const token = readCookie(request, SESSION_COOKIE);
  return token
    ? readSessionToken(token, requiredEnv("SESSION_SECRET"))
    : undefined;
}

export function getRequestTokenHash(request: Request): string | undefined {
  return hashParticipantToken(request.headers.get("x-participant-token"));
}
