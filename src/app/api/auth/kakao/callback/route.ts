import { NextResponse } from "next/server";
import { fetchKakaoUserId } from "@/lib/kakao";
import { toSafePath } from "@/lib/safePath";
import {
  cookieOptions,
  getRequestOrigin,
  readCookie,
  setSession,
} from "@/lib/serverAuth";

function readLoginAttempt(request: Request): { state?: string; next: string } {
  try {
    const saved = JSON.parse(readCookie(request, "wwm_login") ?? "{}") as {
      state?: string;
      next?: string;
    };
    return { state: saved.state, next: toSafePath(saved.next ?? "/") };
  } catch {
    return { next: "/" };
  }
}

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  const params = new URL(request.url).searchParams;
  const attempt = readLoginAttempt(request);
  const code = params.get("code");
  let response: NextResponse;

  try {
    if (!code || !attempt.state || params.get("state") !== attempt.state) {
      throw new Error("login was cancelled or not started here");
    }
    const userId = await fetchKakaoUserId(
      code,
      `${origin}/api/auth/kakao/callback`,
    );
    response = NextResponse.redirect(new URL(attempt.next, origin));
    setSession(response, request, `kakao:${userId}`);
  } catch (error) {
    console.error("kakao login failed:", error);
    const target = new URL("/auth/error", origin);
    target.searchParams.set("next", attempt.next);
    response = NextResponse.redirect(target);
  }

  response.cookies.set("wwm_login", "", cookieOptions(request, 0));
  return response;
}
