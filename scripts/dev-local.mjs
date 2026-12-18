// 실제 Supabase와 카카오 없이 앱 전체를 돌려 보는 개발용 실행기.
// 데이터는 메모리에만 있고 끄면 사라진다. 로그인 버튼을 누르면 시험 모임장으로 들어간다.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import {
  callLocalRpc,
  createLocalDatabase,
  TEST_APP_SECRET,
} from "../src/testing/localDatabase.ts";

const API_PORT = 54321;
const WEB_PORT = process.env.PORT ?? "3100";
const user = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  user_metadata: { name: "시험 모임장" },
  app_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

function createSession() {
  const expiresAt = Math.floor(Date.now() / 1000) + 86_400;
  return {
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
      sub: user.id,
      exp: expiresAt,
    })}.local`,
    token_type: "bearer",
    expires_in: 86_400,
    expires_at: expiresAt,
    refresh_token: "local-refresh",
    user,
  };
}

const db = await createLocalDatabase();

createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${API_PORT}`);
  const send = (status, body) => {
    response.writeHead(status, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers":
        request.headers["access-control-request-headers"] ?? "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    });
    response.end(JSON.stringify(body));
  };

  if (request.method === "OPTIONS") return send(200, {});

  if (url.pathname === "/auth/v1/authorize") {
    const target = new URL(url.searchParams.get("redirect_to"));
    target.searchParams.set("code", "local-code");
    response.writeHead(302, { Location: target.href });
    return response.end();
  }
  if (url.pathname === "/auth/v1/token") return send(200, createSession());
  if (url.pathname === "/auth/v1/logout") return send(200, {});
  if (url.pathname === "/auth/v1/user") {
    return request.headers.authorization?.endsWith(".local")
      ? send(200, user)
      : send(401, { message: "invalid token" });
  }
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    let body = "";
    for await (const chunk of request) body += chunk;
    const name = url.pathname.split("/").pop();
    if (!/^app_[a-z_]+$/.test(name)) return send(404, { message: "not found" });

    const { data, error } = await callLocalRpc(db, name, JSON.parse(body));
    return error ? send(400, error) : send(200, data);
  }

  return send(404, { message: "not found" });
}).listen(API_PORT, "127.0.0.1", () => {
  const web = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "-p", WEB_PORT],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${API_PORT}`,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-key",
        SUPABASE_APP_SECRET: TEST_APP_SECRET,
      },
    },
  );
  web.on("exit", (code) => process.exit(code ?? 0));
});
