import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

/** 마이그레이션을 전부 적용한 메모리 Postgres. 실제 DB에는 닿지 않는다. */
export async function createLocalDatabase(): Promise<PGlite> {
  const db = new PGlite();
  const folder = join(process.cwd(), "db", "migrations");

  for (const file of readdirSync(folder).sort()) {
    await db.exec(readFileSync(join(folder, file), "utf8"));
  }
  return db;
}
