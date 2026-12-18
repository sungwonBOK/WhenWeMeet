import { Pool } from "pg";
import { requiredEnv } from "@/lib/env";

// 개발 서버가 코드를 다시 불러와도 연결을 새로 쌓지 않는다.
const shared = globalThis as typeof globalThis & { wwmPool?: Pool };

function getPool(): Pool {
  if (!shared.wwmPool) {
    shared.wwmPool = new Pool({
      connectionString: requiredEnv("DATABASE_URL"),
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
    // 쉬던 연결이 서버 쪽에서 끊겨도 앱이 죽지 않게 한다. 다음 요청이 새로 연결한다.
    shared.wwmPool.on("error", (error) => {
      console.error("idle database connection closed:", error.message);
    });
  }
  return shared.wwmPool;
}

export async function query<Row>(
  text: string,
  values: unknown[],
): Promise<Row[]> {
  const result = await getPool().query(text, values);
  return result.rows as Row[];
}
