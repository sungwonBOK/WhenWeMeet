import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  createPoll,
  deletePoll,
  getStoredPoll,
  listPollsByHost,
  updatePoll,
} from "@/lib/pollRepository";
import {
  claimSlotInPoll,
  confirmPollInPoll,
  releaseSlotInPoll,
  submitAvailabilityInPoll,
} from "@/lib/slots";
import { createLocalDatabase } from "@/testing/localDatabase";
import type { CreatePollInput, StoredPoll } from "@/types/poll";

let db: PGlite;

vi.mock("@/lib/database", () => ({
  query: async (text: string, values: unknown[]) =>
    (await db.query(text, values)).rows,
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

  it("모임장만 약속을 지울 수 있고 응답까지 함께 지워진다", async () => {
    const { id } = await createPoll(input, "host-a");
    await updatePoll(id, (poll) => {
      const result = submitAvailabilityInPoll(claim(poll, 0, "hash"), "hash", [
        { date: "2026-12-19", hour: 18, status: "available" },
      ]);
      if (!result.ok) throw new Error(result.error);
      return result.poll;
    });

    expect(await deletePoll(id, "host-b")).toBe(false);
    expect((await getStoredPoll(id))?.availability).toHaveLength(1);

    expect(await deletePoll(id, "host-a")).toBe(true);
    expect(await getStoredPoll(id)).toBeUndefined();
    for (const table of ["poll_dates", "participant_slots", "availability"]) {
      const { rows } = await db.query(
        `select 1 from ${table} where poll_id = $1`,
        [id],
      );
      expect(rows).toHaveLength(0);
    }
    expect(await deletePoll(id, "host-a")).toBe(false);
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

describe("저장 버전", () => {
  it("읽은 뒤 다른 저장이 끼어들었으면 덮어쓰지 않는다", async () => {
    const poll = await createPoll(input, "host-a");
    await expect(
      db.query("select app_save_poll($1::jsonb, $2)", [JSON.stringify(poll), 99]),
    ).rejects.toThrow("version_conflict");
    expect((await getStoredPoll(poll.id))?.version).toBe(1);
  });
});
