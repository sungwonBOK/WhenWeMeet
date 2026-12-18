import { requiredEnv } from "@/lib/env";

// 로컬 체험(npm run dev:local)에서만 가짜 카카오 주소로 바꿔 쓴다.
const authBase = () => process.env.KAKAO_AUTH_BASE || "https://kauth.kakao.com";
const apiBase = () => process.env.KAKAO_API_BASE || "https://kapi.kakao.com";

export function buildKakaoLoginUrl(redirectUri: string, state: string): URL {
  const url = new URL("/oauth/authorize", authBase());
  url.search = new URLSearchParams({
    client_id: requiredEnv("KAKAO_REST_API_KEY"),
    redirect_uri: redirectUri,
    response_type: "code",
    state,
  }).toString();
  return url;
}

/** 로그인 코드를 카카오 회원번호로 바꾼다. 이름이나 이메일은 받지 않는다. */
export async function fetchKakaoUserId(
  code: string,
  redirectUri: string,
): Promise<string> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: requiredEnv("KAKAO_REST_API_KEY"),
    redirect_uri: redirectUri,
    code,
  });
  const clientSecret = process.env.KAKAO_CLIENT_SECRET;
  if (clientSecret) body.set("client_secret", clientSecret);

  const tokenResponse = await fetch(`${authBase()}/oauth/token`, {
    method: "POST",
    body,
  });
  if (!tokenResponse.ok) {
    throw new Error(`Kakao token request failed: ${tokenResponse.status}`);
  }
  const { access_token: accessToken } = (await tokenResponse.json()) as {
    access_token?: string;
  };

  const userResponse = await fetch(`${apiBase()}/v2/user/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!userResponse.ok) {
    throw new Error(`Kakao user request failed: ${userResponse.status}`);
  }
  const { id } = (await userResponse.json()) as { id?: number };
  if (!id) throw new Error("Kakao returned no user id");

  return String(id);
}
