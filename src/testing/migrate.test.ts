import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, expect, it } from "vitest";

const run = promisify(execFile);
const PORT = 54391;
const db = new PGlite();
const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: PORT });

beforeAll(() => server.start(), 60_000);
afterAll(async () => {
  await server.stop();
  await db.close();
});

function migrate() {
  return run(process.execPath, ["scripts/migrate.mjs"], {
    env: {
      ...process.env,
      DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres?sslmode=disable`,
    },
  });
}

it("빈 DB에 한 번만 적용하고, 다시 실행해도 안전하다", async () => {
  expect((await migrate()).stdout).toContain("적용함: 001_availability_grid.sql");
  expect((await migrate()).stdout).toContain("이미 최신 상태입니다.");

  const { rows } = await db.query<{ data: unknown }>(
    "select app_list_polls_by_host('nobody') as data",
  );
  expect(rows[0].data).toEqual([]);
}, 60_000);
