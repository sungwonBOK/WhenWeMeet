import { describe, expect, it } from "vitest";
import { cleanName, cleanText } from "@/lib/names";

describe("cleanText", () => {
  it("DB가 받지 못하는 제어 문자를 없앤다", () => {
    expect(cleanText(" 송\u0000년회\n", 40)).toBe("송년회");
  });

  it("이모지를 반으로 자르지 않는다", () => {
    expect(cleanText("가나😀다", 3)).toBe("가나😀");
  });
});

describe("cleanName", () => {
  it("붙여 넣은 목록의 번호, 글머리표, @를 뗀다", () => {
    expect(cleanName("1. 하은")).toBe("하은");
    expect(cleanName("2) 도윤")).toBe("도윤");
    expect(cleanName("- @준호")).toBe("준호");
    expect(cleanName("민수2")).toBe("민수2");
  });
});
