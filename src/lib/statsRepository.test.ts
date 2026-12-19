import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getUsageStats } from "@/lib/statsRepository";
import { createLocalDatabase } from "@/testing/localDatabase";

let db: PGlite;

vi.mock("@/lib/database", () => ({
  query: async (text: string, values: unknown[]) =>
    (await db.query(text, values)).rows,
}));

const NOW = new Date("2026-12-20T03:00:00Z");

beforeAll(async () => {
  db = await createLocalDatabase();
}, 60_000);

describe("사용 통계", () => {
  it("약속이 없어도 0으로 보여 준다", async () => {
    const stats = await getUsageStats(NOW);
    expect(stats).toMatchObject({ polls: 0, hosts: 0, responses: 0 });
    expect(stats.daily).toHaveLength(14);
  });

  it("합계와 한국 날짜별 추이를 센다", async () => {
    await db.exec(`
      insert into event_polls (id, host_user_id, title, expected_count, status, created_at) values
        ('p1', 'host-a', '가', 3, 'confirmed', '2026-12-19T14:59:00Z'),
        ('p2', 'host-a', '나', 3, 'voting', '2026-12-19T15:00:00Z'),
        ('p3', 'host-b', '다', 3, 'voting', '2026-11-01T00:00:00Z');
      insert into participant_slots (id, poll_id, display_name, source, submitted_at) values
        ('s1', 'p1', '민수', 'host_entered', '2026-12-19T15:30:00Z'),
        ('s2', 'p1', '지영', 'host_entered', '2026-12-19T16:00:00Z'),
        ('s3', 'p2', '철수', 'host_entered', null),
        ('s4', 'p3', '영희', 'host_entered', '2026-11-01T01:00:00Z');
    `);

    const stats = await getUsageStats(NOW);
    expect(stats).toMatchObject({
      polls: 3,
      hosts: 2,
      confirmedPolls: 1,
      answeredPolls: 2,
      responses: 3,
    });
    expect(stats.daily.slice(0, 3)).toEqual([
      { date: "2026-12-20", polls: 1, responses: 2 },
      { date: "2026-12-19", polls: 1, responses: 0 },
      { date: "2026-12-18", polls: 0, responses: 0 },
    ]);
  });
});
