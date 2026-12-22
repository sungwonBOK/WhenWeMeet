import { describe, expect, it } from "vitest";
import {
  claimSlotInPoll,
  confirmPollInPoll,
  createPollFromInput,
  findParticipantIdByTokenHash,
  leaveSlotInPoll,
  releaseSlotInPoll,
  submitAvailabilityInPoll,
  toPublicPoll,
} from "@/lib/slots";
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
    expect(result.ok && result.poll.participants[2]).toMatchObject({
      name: "현우",
      source: "self_created",
    });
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

  it("이미 있는 이름으로는 새로 들어올 수 없다", () => {
    const poll = makePoll();
    const error = { ok: false, error: "name_taken" };

    expect(claimSlotInPoll(poll, { mode: "new", name: "민수" }, "h", NOW)).toEqual(
      error,
    );
    expect(
      claimSlotInPoll(
        poll,
        { mode: "empty", slotId: poll.participants[2].id, name: " 지영 " },
        "h",
        NOW,
      ),
    ).toEqual(error);
  });

  it("너무 긴 이름은 20자로 자른다", () => {
    const result = claimSlotInPoll(
      makePoll(),
      { mode: "new", name: "가".repeat(50) },
      "h",
      NOW,
    );
    expect(result.ok && result.poll.participants[4].name).toBe("가".repeat(20));
  });

  it("응답을 못 받아 다시 보내도 같은 기기는 이미 고른 자리를 돌려받는다", () => {
    const poll = makePoll();
    const slotId = poll.participants[0].id;
    const first = claimSlotInPoll(poll, { mode: "existing", slotId }, "h", NOW);
    if (!first.ok) throw new Error("선택 실패");

    expect(
      claimSlotInPoll(first.poll, { mode: "existing", slotId }, "h", NOW),
    ).toEqual({ ok: true, poll: first.poll, participantId: slotId });
  });

  it("없는 자리는 고를 수 없다", () => {
    expect(
      claimSlotInPoll(makePoll(), { mode: "existing", slotId: "x" }, "h", NOW),
    ).toEqual({ ok: false, error: "slot_not_found" });
  });
});

function claimedPoll(): { poll: StoredPoll; slotId: string } {
  const poll = makePoll();
  const slotId = poll.participants[0].id;
  const result = claimSlotInPoll(poll, { mode: "existing", slotId }, "hash-a", NOW);
  if (!result.ok) throw new Error("선택 실패");
  return { poll: result.poll, slotId };
}

describe("submitAvailabilityInPoll", () => {
  it("범위 안의 가능·애매 칸만 저장하고 제출 시각을 남긴다", () => {
    const { poll, slotId } = claimedPoll();
    const result = submitAvailabilityInPoll(
      poll,
      "hash-a",
      [
        { date: "2026-12-19", hour: 18, status: "available" },
        { date: "2026-12-19", hour: 19, status: "maybe" },
        { date: "2026-12-19", hour: 20, status: "unavailable" },
        { date: "2026-12-25", hour: 18, status: "available" },
        { date: "2026-12-19", hour: 22, status: "available" },
      ],
      NOW,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.poll.availability).toEqual([
      { participantId: slotId, date: "2026-12-19", hour: 18, status: "available" },
      { participantId: slotId, date: "2026-12-19", hour: 19, status: "maybe" },
    ]);
    expect(result.poll.participants[0].submittedAt).toBe(NOW.toISOString());
  });

  it("다시 제출하면 이전 응답을 통째로 바꾼다", () => {
    const { poll } = claimedPoll();
    const first = submitAvailabilityInPoll(
      poll,
      "hash-a",
      [{ date: "2026-12-19", hour: 18, status: "available" }],
      NOW,
    );
    if (!first.ok) throw new Error("제출 실패");
    const second = submitAvailabilityInPoll(
      first.poll,
      "hash-a",
      [{ date: "2026-12-20", hour: 20, status: "maybe" }],
      NOW,
    );

    expect(second.ok && second.poll.availability).toHaveLength(1);
    expect(second.ok && second.poll.availability[0].date).toBe("2026-12-20");
  });

  it("아무것도 안 칠하고 제출해도 응답한 것으로 친다", () => {
    const { poll } = claimedPoll();
    const result = submitAvailabilityInPoll(poll, "hash-a", [], NOW);

    expect(result.ok && result.poll.availability).toEqual([]);
    expect(result.ok && result.poll.participants[0].submittedAt).toBeTruthy();
  });

  it("토큰이 맞지 않으면 거부한다", () => {
    const { poll } = claimedPoll();
    expect(submitAvailabilityInPoll(poll, "hash-x", [], NOW)).toEqual({
      ok: false,
      error: "forbidden",
    });
  });
});

describe("releaseSlotInPoll", () => {
  it("자리를 풀면 응답과 토큰이 사라지고 다시 고를 수 있다", () => {
    const { poll, slotId } = claimedPoll();
    const submitted = submitAvailabilityInPoll(
      poll,
      "hash-a",
      [{ date: "2026-12-19", hour: 18, status: "available" }],
      NOW,
    );
    if (!submitted.ok) throw new Error("제출 실패");

    const released = releaseSlotInPoll(submitted.poll, slotId, NOW);
    const slot = released.participants[0];
    expect(slot.claimStatus).toBe("unclaimed");
    expect(slot.claimTokenHash).toBeUndefined();
    expect(slot.submittedAt).toBeUndefined();
    expect(released.availability).toEqual([]);

    expect(submitAvailabilityInPoll(released, "hash-a", [], NOW)).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(
      claimSlotInPoll(released, { mode: "existing", slotId }, "hash-b", NOW).ok,
    ).toBe(true);
  });
});

describe("leaveSlotInPoll", () => {
  it("내 자리만 비우고 응답을 지운다", () => {
    const { poll, slotId } = claimedPoll();
    const submitted = submitAvailabilityInPoll(
      poll,
      "hash-a",
      [{ date: "2026-12-19", hour: 18, status: "available" }],
      NOW,
    );
    if (!submitted.ok) throw new Error("제출 실패");

    const left = leaveSlotInPoll(submitted.poll, "hash-a", NOW);
    if (!left.ok) throw new Error("비우기 실패");

    expect(left.participantId).toBe(slotId);
    expect(left.poll.participants[0]).toMatchObject({
      name: "민수",
      claimStatus: "unclaimed",
    });
    expect(left.poll.availability).toEqual([]);
  });

  it("자리가 없는 기기는 아무것도 비울 수 없다", () => {
    const { poll } = claimedPoll();
    expect(leaveSlotInPoll(poll, "hash-x", NOW)).toEqual({
      ok: false,
      error: "forbidden",
    });
  });

  it("빈 자리에 적은 이름은 지우고 빈 자리로 되돌린다", () => {
    const poll = makePoll();
    const claimed = claimSlotInPoll(
      poll,
      { mode: "empty", slotId: poll.participants[3].id, name: "현우" },
      "hash-a",
      NOW,
    );
    if (!claimed.ok) throw new Error("선택 실패");

    const left = leaveSlotInPoll(claimed.poll, "hash-a", NOW);

    expect(left.ok && left.poll.participants[3]).toMatchObject({
      name: "빈 자리 2",
      source: "empty_slot",
    });
  });

  it("인원 밖으로 새로 들어온 자리는 없앤다", () => {
    const claimed = claimSlotInPoll(
      makePoll(),
      { mode: "new", name: "수빈" },
      "hash-a",
      NOW,
    );
    if (!claimed.ok) throw new Error("선택 실패");

    const left = leaveSlotInPoll(claimed.poll, "hash-a", NOW);

    expect(left.ok && left.poll.participants.map((p) => p.name)).not.toContain(
      "수빈",
    );
  });

  it("모임장이 비운 뒤 다시 고른 이름은 남겨 둔다", () => {
    const first = claimSlotInPoll(
      makePoll(),
      { mode: "new", name: "수빈" },
      "hash-a",
      NOW,
    );
    if (!first.ok) throw new Error("선택 실패");
    const slotId = first.participantId;
    const again = claimSlotInPoll(
      releaseSlotInPoll(first.poll, slotId, NOW),
      { mode: "existing", slotId },
      "hash-b",
      NOW,
    );
    if (!again.ok) throw new Error("다시 선택 실패");

    const left = leaveSlotInPoll(again.poll, "hash-b", NOW);

    expect(left.ok && left.poll.participants.map((p) => p.name)).toContain(
      "수빈",
    );
  });
});

describe("confirmPollInPoll", () => {
  it("확정 시각을 남기고 상태를 바꾼다", () => {
    const confirmed = confirmPollInPoll(
      makePoll(),
      "2026-12-19T19:30:00+09:00",
      "2026-12-19T21:00:00+09:00",
    );
    expect(confirmed.status).toBe("confirmed");
    expect(confirmed.confirmedStartsAt).toBe("2026-12-19T19:30:00+09:00");
    expect(confirmed.confirmedEndsAt).toBe("2026-12-19T21:00:00+09:00");
  });
});

describe("브라우저로 내보내는 약속", () => {
  it("모임장 식별자와 토큰 해시를 담지 않는다", () => {
    const { poll } = claimedPoll();
    const text = JSON.stringify(toPublicPoll(poll));

    expect(text).not.toContain("host-1");
    expect(text).not.toContain("hash-a");
    expect(text).not.toContain("version");
    expect(text).toContain("민수");
  });

  it("토큰 해시로 내 자리를 찾는다", () => {
    const { poll, slotId } = claimedPoll();
    expect(findParticipantIdByTokenHash(poll, "hash-a")).toBe(slotId);
    expect(findParticipantIdByTokenHash(poll, "hash-x")).toBeUndefined();
    expect(findParticipantIdByTokenHash(poll, undefined)).toBeUndefined();
  });
});
