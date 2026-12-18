import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as callback } from "@/app/api/auth/kakao/callback/route";
import { GET as login } from "@/app/api/auth/kakao/login/route";
import { GET as me } from "@/app/api/auth/me/route";

const ORIGIN = "https://meet.example";
const fetchMock = vi.fn();

function request(path: string, cookie = ""): Request {
  return new Request(`${ORIGIN}${path}`, {
    headers: { host: "meet.example", "x-forwarded-proto": "https", cookie },
  });
}

/** Set-Cookie에서 "이름=값"만 꺼낸다. */
function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

async function startLogin(next: string) {
  const response = await login(request(`/api/auth/kakao/login?next=${next}`));
  const target = new URL(response.headers.get("location") ?? "");
  return {
    target,
    state: target.searchParams.get("state") ?? "",
    cookie: cookiesOf(response),
    raw: response.headers.getSetCookie().join("\n"),
  };
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "s".repeat(40));
  vi.stubEnv("KAKAO_REST_API_KEY", "rest-key");
  vi.stubEnv("KAKAO_CLIENT_SECRET", "client-secret");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("카카오 로그인", () => {
  it("카카오 로그인 화면으로 보낸다", async () => {
    const { target, state, raw } = await startLogin("/polls/new");

    expect(target.origin + target.pathname).toBe(
      "https://kauth.kakao.com/oauth/authorize",
    );
    expect(target.searchParams.get("client_id")).toBe("rest-key");
    expect(target.searchParams.get("response_type")).toBe("code");
    expect(target.searchParams.get("redirect_uri")).toBe(
      `${ORIGIN}/api/auth/kakao/callback`,
    );
    expect(state.length).toBeGreaterThanOrEqual(32);
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/Secure/i);
    expect(raw).toMatch(/SameSite=Lax/i);
  });

  it("돌아오면 로그인하고 보던 화면으로 보낸다", async () => {
    const { state, cookie } = await startLogin("/polls/new");
    fetchMock
      .mockResolvedValueOnce(Response.json({ access_token: "kakao-token" }))
      .mockResolvedValueOnce(Response.json({ id: 123 }));

    const response = await callback(
      request(`/api/auth/kakao/callback?code=abc&state=${state}`, cookie),
    );

    expect(response.headers.get("location")).toBe(`${ORIGIN}/polls/new`);
    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
    expect(String(tokenUrl)).toBe("https://kauth.kakao.com/oauth/token");
    expect(Object.fromEntries(tokenInit.body)).toMatchObject({
      grant_type: "authorization_code",
      code: "abc",
      client_secret: "client-secret",
      redirect_uri: `${ORIGIN}/api/auth/kakao/callback`,
    });

    const session = await me(request("/api/auth/me", cookiesOf(response)));
    expect(await session.json()).toEqual({ userId: "kakao:123" });
  });

  it("시작하지 않은 로그인이나 위조된 state는 거부하고 카카오를 부르지 않는다", async () => {
    const { cookie, state } = await startLogin("/");

    for (const [query, sent] of [
      ["code=abc&state=forged", cookie],
      [`code=abc&state=${state}`, ""],
      ["code=abc", cookie],
    ]) {
      const response = await callback(
        request(`/api/auth/kakao/callback?${query}`, sent),
      );
      expect(response.headers.get("location")).toContain("/auth/error");
      expect(cookiesOf(response)).not.toContain("wwm_session=ey");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("취소하거나 카카오가 실패하면 돌아갈 화면을 들고 오류 화면으로 간다", async () => {
    const first = await startLogin("/polls/new");
    const cancelled = await callback(
      request(
        `/api/auth/kakao/callback?error=access_denied&state=${first.state}`,
        first.cookie,
      ),
    );
    expect(cancelled.headers.get("location")).toBe(
      `${ORIGIN}/auth/error?next=%2Fpolls%2Fnew`,
    );

    const second = await startLogin("/");
    fetchMock.mockResolvedValueOnce(new Response("bad", { status: 400 }));
    const failed = await callback(
      request(`/api/auth/kakao/callback?code=x&state=${second.state}`, second.cookie),
    );
    expect(failed.headers.get("location")).toContain("/auth/error");
  });

  it("다른 사이트로 돌려보내지 않는다", async () => {
    const { state, cookie } = await startLogin(
      encodeURIComponent("//evil.example/a"),
    );
    fetchMock
      .mockResolvedValueOnce(Response.json({ access_token: "t" }))
      .mockResolvedValueOnce(Response.json({ id: 1 }));
    const response = await callback(
      request(`/api/auth/kakao/callback?code=abc&state=${state}`, cookie),
    );
    expect(response.headers.get("location")).toBe(`${ORIGIN}/`);
  });

  it("로그인하지 않았으면 사용자가 없다", async () => {
    expect(await (await me(request("/api/auth/me"))).json()).toEqual({
      userId: null,
    });
  });
});
