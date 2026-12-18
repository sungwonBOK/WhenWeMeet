// db/migrations의 SQL 중 아직 적용하지 않은 것만 차례로 실행한다.
// 사용법: npm run db:migrate (DATABASE_URL은 .env.local에서 읽는다)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL이 없습니다. .env.local에 Neon 접속 주소를 넣어 주세요.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
const folder = join(import.meta.dirname, "..", "db", "migrations");

try {
  await client.connect();
  await client.query(`create table if not exists schema_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  )`);
  const { rows } = await client.query("select name from schema_migrations");
  const applied = new Set(rows.map((row) => row.name));
  const pending = readdirSync(folder)
    .filter((name) => name.endsWith(".sql") && !applied.has(name))
    .sort();

  for (const name of pending) {
    await client.query("begin");
    await client.query(readFileSync(join(folder, name), "utf8"));
    await client.query("insert into schema_migrations (name) values ($1)", [name]);
    await client.query("commit");
    console.log(`적용함: ${name}`);
  }
  console.log(pending.length ? "완료했습니다." : "이미 최신 상태입니다.");
} catch (error) {
  console.error("적용하지 못했습니다:", error.message);
  process.exitCode = 1;
} finally {
  // 커밋하지 못한 변경은 연결이 끊기면서 취소된다.
  await client.end().catch(() => {});
}
