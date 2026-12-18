import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  createPoll,
  getStoredPoll,
  listPollsByHost,
  updatePoll,
} from "@/lib/supabasePollRepository";
import {
  claimSlotInPoll,
  confirmPollInPoll,
  releaseSlotInPoll,
  submitAvailabilityInPoll,
} from "@/lib/slots";
import {
  callLocalRpc,
  createLocalDatabase,
  TEST_APP_SECRET,
} from "@/testing/localDatabase";
import type { CreatePollInput, StoredPoll } from "@/types/poll";

let db: PGlite;

vi.mock("@/lib/supabaseServer", () => ({
  getSupabaseAppSecret: () => TEST_APP_SECRET,
  createSupabaseServerClient: () => ({
    rpc: (name: string, args: Record<string, unknown>) =>
      callLocalRpc(db, name, args),
  }),
}));

const input: CreatePollInput = {
  title: "송년회",
  expectedCount: 15,
  participantNames: ["민수", "지영"],
  dates: ["2026-12-19", "2026-12-27"],
  timeRange: { startHour: 18, endHour: 23 },
};

function claim(poll: StoredPoll, index: number, hash: string): StoredPoll {
  const result = claimSlotInPoll(
    poll,
    { mode: "empty", slotId: poll.participants[index].id, name: `사람${index}` },
    hash,
  );
  if (!result.ok) throw new Error(result.error);
  return result.poll;
}

beforeAll(async () => {
  db = await createLocalDatabase();
}, 60_000);

describe("약속 저장소", () => {
  it("저장한 약속을 그대로 읽는다", async () => {
    const created = await createPoll(input, "host-a");
    const loaded = await getStoredPoll(created.id);

    expect(loaded).toEqual(created);
    expect(loaded).toMatchObject({
      hostUserId: "host-a",
      version: 1,
      dates: input.dates,
      timeRange: input.timeRange,
      status: "voting",
    });
    expect(loaded?.participants).toHaveLength(15);
  });

  it("날짜만 조율하는 약속은 시간 범위가 없다", async () => {
    const created = await createPoll({ ...input, timeRange: undefined }, "host-a");
    expect((await getStoredPoll(created.id))?.timeRange).toBeUndefined();
  });

  it("없는 약속은 undefined다", async () => {
    expect(await getStoredPoll("none")).toBeUndefined();
    expect(await updatePoll("none", (poll) => poll)).toBeUndefined();
  });

  it("모임장 본인의 약속만 목록에 나온다", async () => {
    const mine = await createPoll(input, "host-list");
    await createPoll(input, "host-other");
    expect((await listPollsByHost("host-list")).map((poll) => poll.id)).toEqual([
      mine.id,
    ]);
  });

  it("15명이 동시에 선택하고 제출해도 아무 응답도 사라지지 않는다", async () => {
    const { id } = await createPoll(input, "host-a");
    const people = Array.from({ length: 15 }, (_, index) => index);

    await Promise.all(
      people.map((i) => updatePoll(id, (poll) => claim(poll, i, `hash-${i}`))),
    );
    await Promise.all(
      people.map((i) =>
        updatePoll(id, (poll) => {
          const result = submitAvailabilityInPoll(poll, `hash-${i}`, [
            { date: "2026-12-19", hour: 18, status: i % 2 ? "maybe" : "available" },
          ]);
          if (!result.ok) throw new Error(result.error);
          return result.poll;
        }),
      ),
    );

    const loaded = await getStoredPoll(id);
    expect(loaded?.availability).toHaveLength(15);
    expect(loaded?.participants.every((item) => item.submittedAt)).toBe(true);
  }, 30_000);

  it("자리 해제와 확정이 저장된다", async () => {
    const { id, participants } = await createPoll(input, "host-a");
    await updatePoll(id, (poll) => claim(poll, 0, "hash"));
    await updatePoll(id, (poll) => releaseSlotInPoll(poll, participants[0].id));
    const confirmed = await updatePoll(id, (poll) =>
      confirmPollInPoll(
        poll,
        "2026-12-19T19:30:00+09:00",
        "2026-12-19T21:00:00+09:00",
      ),
    );

    expect(confirmed?.participants[0].claimStatus).toBe("unclaimed");
    expect(confirmed?.participants[0].claimTokenHash).toBeUndefined();
    expect(confirmed?.status).toBe("confirmed");
    expect(confirmed?.confirmedStartsAt).toBe("2026-12-19T19:30:00+09:00");
  });

  it("update가 undefined를 돌려주면 저장하지 않는다", async () => {
    const { id } = await createPoll(input, "host-a");
    expect((await updatePoll(id, () => undefined))?.version).toBe(1);
  });
});

describe("DB 함수 접근", () => {
  it("비밀 값이 틀리면 거부한다", async () => {
    const { error } = await callLocalRpc(db, "app_get_poll", {
      p_app_secret: "wrong",
      p_poll_id: "x",
    });
    expect(error?.message).toContain("Invalid app secret");
  });

  it("버전이 다르면 저장하지 않고, 자동 재시도를 부르지 않는 코드를 쓴다", async () => {
    const poll = await createPoll(input, "host-a");
    const { error } = await callLocalRpc(db, "app_save_poll", {
      p_app_secret: TEST_APP_SECRET,
      p_poll: poll,
      p_expected_version: 99,
    });
    expect(error?.message).toContain("version_conflict");
    // 40001은 일부 PostgREST 버전이 끝없이 재시도한다.
    expect(error?.code).toBe("P0001");
  });

  it("익명 역할은 비밀 값 없이 약속을 꺼낼 수 없다", async () => {
    const { rows } = await db.query<{ allowed: boolean }>(
      "select has_function_privilege('anon', 'app_poll_to_json(text)', 'execute') as allowed",
    );
    expect(rows[0].allowed).toBe(false);
  });
});
