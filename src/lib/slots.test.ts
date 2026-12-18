import { describe, expect, it } from "vitest";
import { claimSlotInPoll, createPollFromInput } from "@/lib/slots";
import type { CreatePollInput, StoredPoll } from "@/types/poll";

const NOW = new Date("2026-12-17T03:00:00Z");
const input: CreatePollInput = {
  title: "송년회",
  expectedCount: 4,
  participantNames: ["민수", "지영"],
  dates: ["2026-12-19", "2026-12-20"],
  timeRange: { startHour: 18, endHour: 21 },
};

export function makePoll(): StoredPoll {
  return createPollFromInput(input, "host-1", NOW);
}

describe("createPollFromInput", () => {
  it("이름 있는 자리와 빈 자리를 만든다", () => {
    const poll = makePoll();
    expect(poll.hostUserId).toBe("host-1");
    expect(poll.status).toBe("voting");
    expect(poll.dates).toEqual(["2026-12-19", "2026-12-20"]);
    expect(poll.participants.map((p) => p.source)).toEqual([
      "host_entered",
      "host_entered",
      "empty_slot",
      "empty_slot",
    ]);
    expect(poll.participants.map((p) => p.name)).toEqual([
      "민수",
      "지영",
      "빈 자리 1",
      "빈 자리 2",
    ]);
    expect(poll.participants.every((p) => p.claimStatus === "unclaimed")).toBe(
      true,
    );
    expect(poll.availability).toEqual([]);
  });
});

describe("claimSlotInPoll", () => {
  it("이름 있는 자리를 고르면 그 기기에 묶인다", () => {
    const poll = makePoll();
    const slotId = poll.participants[0].id;
    const result = claimSlotInPoll(
      poll,
      { mode: "existing", slotId },
      "hash-a",
      NOW,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.participantId).toBe(slotId);
    const slot = result.poll.participants[0];
    expect(slot.claimStatus).toBe("claimed");
    expect(slot.claimTokenHash).toBe("hash-a");
    expect(slot.name).toBe("민수");
  });

  it("이미 선택된 자리는 다른 기기가 고를 수 없다", () => {
    const poll = makePoll();
    const slotId = poll.participants[0].id;
    const first = claimSlotInPoll(poll, { mode: "existing", slotId }, "hash-a", NOW);
    if (!first.ok) throw new Error("첫 선택이 실패함");

    expect(
      claimSlotInPoll(first.poll, { mode: "existing", slotId }, "hash-b", NOW),
    ).toEqual({ ok: false, error: "slot_taken" });
  });

  it("빈 자리는 이름을 넣어야 고를 수 있다", () => {
    const poll = makePoll();
    const slotId = poll.participants[2].id;

    expect(
      claimSlotInPoll(poll, { mode: "empty", slotId, name: " " }, "hash-a", NOW),
    ).toEqual({ ok: false, error: "name_required" });

    const result = claimSlotInPoll(
      poll,
      { mode: "empty", slotId, name: " 현우 " },
      "hash-a",
      NOW,
    );
    expect(result.ok && result.poll.participants[2].name).toBe("현우");
  });

  it("새 참여자는 전체 인원을 넘어도 들어온다", () => {
    const result = claimSlotInPoll(
      makePoll(),
      { mode: "new", name: "수빈" },
      "hash-a",
      NOW,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.poll.participants).toHaveLength(5);
    const added = result.poll.participants[4];
    expect(added).toMatchObject({
      name: "수빈",
      source: "self_created",
      claimStatus: "claimed",
      claimTokenHash: "hash-a",
      slotOrder: 5,
    });
    expect(result.participantId).toBe(added.id);
  });

  it("없는 자리는 고를 수 없다", () => {
    expect(
      claimSlotInPoll(makePoll(), { mode: "existing", slotId: "x" }, "h", NOW),
    ).toEqual({ ok: false, error: "slot_not_found" });
  });
});
