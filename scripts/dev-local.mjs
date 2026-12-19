// 실제 DB와 카카오 없이 앱 전체를 돌려 보는 개발용 실행기.
// 데이터는 메모리에만 있고 끄면 사라진다. 로그인 버튼을 누르면 시험 모임장으로 들어간다.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { createLocalDatabase } from "../src/testing/localDatabase.ts";

const DB_PORT = 54329;
const KAKAO_PORT = 54330;
const WEB_PORT = process.env.PORT ?? "3100";
const kakaoUrl = `http://127.0.0.1:${KAKAO_PORT}`;

await new PGLiteSocketServer({
  db: await createLocalDatabase(),
  host: "127.0.0.1",
  port: DB_PORT,
  maxConnections: 20,
}).start();

const kakao = createServer((request, response) => {
  const url = new URL(request.url, kakaoUrl);
  const send = (body) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };

  if (url.pathname === "/oauth/authorize") {
    const target = new URL(url.searchParams.get("redirect_uri"));
    target.searchParams.set("code", "local-code");
    target.searchParams.set("state", url.searchParams.get("state"));
    response.writeHead(302, { Location: target.href });
    return response.end();
  }
  if (url.pathname === "/oauth/token") return send({ access_token: "local" });
  if (url.pathname === "/v2/user/me") return send({ id: 1 });

  response.writeHead(404);
  return response.end();
});

kakao.listen(KAKAO_PORT, "127.0.0.1", () => {
  const web = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "-p", WEB_PORT],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/postgres?sslmode=disable`,
        SESSION_SECRET: "local-only-session-secret-0123456789abcdef",
        STATS_PASSWORD: "local-stats-password",
        KAKAO_REST_API_KEY: "local",
        KAKAO_AUTH_BASE: kakaoUrl,
        KAKAO_API_BASE: kakaoUrl,
      },
    },
  );
  web.on("exit", (code) => process.exit(code ?? 0));
});
