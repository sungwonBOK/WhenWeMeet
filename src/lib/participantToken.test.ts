import { describe, expect, it } from "vitest";
import {
  generateParticipantToken,
  hashParticipantToken,
} from "@/lib/participantToken";

describe("participantToken", () => {
  it("매번 다른, 충분히 긴 토큰을 만든다", () => {
    const a = generateParticipantToken();
    const b = generateParticipantToken();

    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(32);
  });

  it("같은 토큰은 같은 해시가 되고 해시에 원문이 들어가지 않는다", () => {
    const token = generateParticipantToken();
    const hash = hashParticipantToken(token);

    expect(hashParticipantToken(token)).toBe(hash);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
  });
});
