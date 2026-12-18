import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

export const TEST_APP_SECRET = "local-test-secret";

/** 마이그레이션을 전부 적용한 메모리 Postgres. 실제 Supabase에는 닿지 않는다. */
export async function createLocalDatabase(): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto } });
  const folder = join(process.cwd(), "supabase", "migrations");

  await db.exec(`
    create role anon;
    create role authenticated;
    create schema extensions;
    create extension pgcrypto schema extensions;
  `);
  for (const file of readdirSync(folder).sort()) {
    await db.exec(readFileSync(join(folder, file), "utf8"));
  }
  await db.query(
    "update app_private.settings set value = $1 where key = 'app_secret_sha256'",
    [createHash("sha256").update(TEST_APP_SECRET).digest("hex")],
  );

  return db;
}

/** supabase.rpc()와 같은 모양으로 DB 함수를 부른다. */
export async function callLocalRpc(
  db: PGlite,
  name: string,
  args: Record<string, unknown>,
): Promise<{ data: unknown; error: { message: string; code?: string } | null }> {
  const keys = Object.keys(args);
  const params = keys.map((key, i) => `${key} => $${i + 1}`).join(", ");

  try {
    const result = await db.query<{ data: unknown }>(
      `select ${name}(${params}) as data`,
      keys.map((key) => args[key]),
    );
    return { data: result.rows[0]?.data ?? null, error: null };
  } catch (error) {
    const { message, code } = error as Error & { code?: string };
    return { data: null, error: { message, code } };
  }
}
