import { describe, expect, it } from "vitest";
import { buildExternalUrl, getInstallPath } from "@/lib/installPath";

const UA = {
  kakaoAndroid:
    "Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36;KAKAOTALK 2511500",
  kakaoIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 11.5.0",
  safari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1",
  chromeAndroid:
    "Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36",
};

describe("getInstallPath", () => {
  it("카카오톡 안에서는 먼저 바깥 브라우저로 나가야 한다", () => {
    expect(getInstallPath(UA.kakaoAndroid, false)).toBe("kakao");
    expect(getInstallPath(UA.kakaoIphone, false)).toBe("kakao");
  });

  it("휴대폰 종류에 맞는 방법을 고른다", () => {
    expect(getInstallPath(UA.safari, false)).toBe("ios");
    expect(getInstallPath(UA.chromeAndroid, false)).toBe("android");
  });

  it("이미 설치했거나 PC면 안내하지 않는다", () => {
    expect(getInstallPath(UA.safari, true)).toBe("none");
    expect(getInstallPath(UA.windows, false)).toBe("none");
  });
});

describe("buildExternalUrl", () => {
  it("카카오톡에서 기본 브라우저로 여는 주소를 만든다", () => {
    expect(buildExternalUrl("https://meet.example/?a=1")).toBe(
      "kakaotalk://web/openExternal?url=https%3A%2F%2Fmeet.example%2F%3Fa%3D1",
    );
  });
});
