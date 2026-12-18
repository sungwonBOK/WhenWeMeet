import { describe, expect, it } from "vitest";
import { toSafePath } from "@/lib/safePath";

describe("toSafePath", () => {
  it("앱 안의 경로는 그대로 둔다", () => {
    expect(toSafePath("/polls/a/results?x=1")).toBe("/polls/a/results?x=1");
  });

  it("다른 사이트로 가는 경로는 홈으로 바꾼다", () => {
    for (const path of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "javascript:alert(1)",
      "",
    ]) {
      expect(toSafePath(path)).toBe("/");
    }
  });
});
