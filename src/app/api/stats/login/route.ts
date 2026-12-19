import { NextResponse } from "next/server";
import { requiredEnv } from "@/lib/env";
import { cookieOptions, getRequestOrigin } from "@/lib/serverAuth";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/session";
import {
  createStatsToken,
  getStatsPassword,
  isStatsPassword,
  STATS_COOKIE,
} from "@/lib/statsAuth";

export async function POST(request: Request) {
  const origin = getRequestOrigin(request);
  const form = await request.formData().catch(() => null);
  const input = form?.get("password");
  const password = getStatsPassword();
  const secret = requiredEnv("SESSION_SECRET");

  if (
    !password ||
    typeof input !== "string" ||
    !isStatsPassword(input, password, secret)
  ) {
    return NextResponse.redirect(new URL("/stats?error=1", origin), 303);
  }

  const response = NextResponse.redirect(new URL("/stats", origin), 303);
  response.cookies.set(
    STATS_COOKIE,
    createStatsToken(password, secret),
    cookieOptions(request, SESSION_MAX_AGE_SECONDS),
  );
  return response;
}
