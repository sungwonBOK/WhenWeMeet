import { describe, expect, it } from "vitest";
import {
  buildChromeUrl,
  buildExternalUrl,
  buildIosBrowserUrls,
  getInstallPath,
  getMenuGuide,
} from "@/lib/installPath";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; SM-S921N)";
const UA = {
  kakaoAndroid: `${ANDROID} Chrome/140.0 Mobile Safari/537.36;KAKAOTALK 2511500`,
  kakaoIphone: `${IPHONE} Mobile/15E148 KAKAOTALK 11.5.0`,
  naverIphone: `${IPHONE} Mobile/15E148 NAVER(inapp; search; 2000; 12.1.0)`,
  instagram: `${ANDROID} Chrome/140.0 Mobile Safari/537.36 Instagram 390.0`,
  googleIphone: `${IPHONE} GSA/380.0 Mobile/15E148 Safari/604.1`,
  safari18: `${IPHONE} Version/18.6 Mobile/15E148 Safari/604.1`,
  safari26: `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`,
  chromeIphone: `${IPHONE} CriOS/140.0 Mobile/15E148 Safari/604.1`,
  chromeAndroid: `${ANDROID} Chrome/140.0 Mobile Safari/537.36`,
  samsung: `${ANDROID} SamsungBrowser/28.0 Chrome/130.0 Mobile Safari/537.36`,
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36",
};

describe("getInstallPath", () => {
  it("카카오톡 안에서는 먼저 바깥 브라우저로 나가야 한다", () => {
    expect(getInstallPath(UA.kakaoAndroid, false)).toBe("kakao");
    expect(getInstallPath(UA.kakaoIphone, false)).toBe("kakao");
  });

  it("설치할 수 없는 다른 앱 안인지 알아낸다", () => {
    expect(getInstallPath(UA.naverIphone, false)).toBe("inapp");
    expect(getInstallPath(UA.instagram, false)).toBe("inapp");
    expect(getInstallPath(UA.googleIphone, false)).toBe("inapp");
  });

  it("휴대폰 종류에 맞는 방법을 고른다", () => {
    expect(getInstallPath(UA.safari18, false)).toBe("ios");
    expect(getInstallPath(UA.chromeAndroid, false)).toBe("android");
    expect(getInstallPath(UA.samsung, false)).toBe("android");
  });

  it("이미 설치했거나 PC면 안내하지 않는다", () => {
    expect(getInstallPath(UA.safari18, true)).toBe("none");
    expect(getInstallPath(UA.windows, false)).toBe("none");
  });
});

describe("getMenuGuide", () => {
  it("먼저 누를 버튼의 모양과 위치를 브라우저마다 다르게 알려 준다", () => {
    expect(getMenuGuide(UA.safari18)).toEqual({ icon: "share", spot: "bottom" });
    expect(getMenuGuide(UA.safari26)).toEqual({
      icon: "more",
      spot: "bottom-right",
    });
    expect(getMenuGuide(UA.chromeIphone)).toEqual({
      icon: "share",
      spot: "top-right",
    });
    expect(getMenuGuide(UA.chromeAndroid)).toEqual({
      icon: "dots",
      spot: "top-right",
    });
    expect(getMenuGuide(UA.samsung)).toEqual({
      icon: "lines",
      spot: "bottom-right",
    });
  });
});

describe("buildChromeUrl", () => {
  it("안드로이드의 다른 앱 안에서 Chrome으로 여는 주소를 만든다", () => {
    expect(buildChromeUrl("https://meet.example/install")).toBe(
      "intent://meet.example/install#Intent;scheme=https;package=com.android.chrome;end",
    );
  });
});

describe("buildIosBrowserUrls", () => {
  it("아이폰의 다른 앱 안에서 Safari와 Chrome으로 여는 주소를 만든다", () => {
    expect(buildIosBrowserUrls("https://meet.example/install")).toEqual({
      safari: "x-safari-https://meet.example/install",
      chrome: "googlechromes://meet.example/install",
    });
  });
});

describe("buildExternalUrl", () => {
  it("카카오톡에서 기본 브라우저로 여는 주소를 만든다", () => {
    expect(buildExternalUrl("https://meet.example/?a=1")).toBe(
      "kakaotalk://web/openExternal?url=https%3A%2F%2Fmeet.example%2F%3Fa%3D1",
    );
  });
});
