import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { buildKakaoLoginUrl } from "@/lib/kakao";
import { toSafePath } from "@/lib/safePath";
import { cookieOptions, getRequestOrigin } from "@/lib/serverAuth";

const LOGIN_WINDOW_SECONDS = 10 * 60;

export async function GET(request: Request) {
  const next = toSafePath(new URL(request.url).searchParams.get("next") ?? "/");
  const state = randomBytes(24).toString("base64url");
  const redirectUri = `${getRequestOrigin(request)}/api/auth/kakao/callback`;
  const response = NextResponse.redirect(buildKakaoLoginUrl(redirectUri, state));

  // 돌아왔을 때 이 브라우저가 시작한 로그인이 맞는지 확인하는 값.
  response.cookies.set(
    "wwm_login",
    JSON.stringify({ state, next }),
    cookieOptions(request, LOGIN_WINDOW_SECONDS),
  );
  return response;
}
