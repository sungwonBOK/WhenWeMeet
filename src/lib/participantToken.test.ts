import { describe, expect, it } from "vitest";
import { hashParticipantToken } from "@/lib/participantToken";

describe("hashParticipantToken", () => {
  const token = "a".repeat(48);

  it("같은 토큰은 같은 해시가 되고 원문이 들어가지 않는다", () => {
    const hash = hashParticipantToken(token);

    expect(hashParticipantToken(token)).toBe(hash);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
  });

  it("추측하기 쉬운 짧은 토큰은 받지 않는다", () => {
    expect(hashParticipantToken("1234")).toBeUndefined();
    expect(hashParticipantToken(null)).toBeUndefined();
  });
});
