export type InstallPath = "kakao" | "inapp" | "ios" | "android" | "none";

/** 이 기기에서 홈 화면에 설치하려면 무엇을 안내해야 하는지 고른다. */
export function getInstallPath(
  userAgent: string,
  isInstalled: boolean,
): InstallPath {
  if (isInstalled) return "none";
  if (/KAKAOTALK/i.test(userAgent)) return "kakao";
  // 다른 앱 안에 열린 화면에서는 홈 화면에 추가할 수 없다.
  if (/NAVER\(|GSA\/|Instagram|FBAN|FBAV|Line\//.test(userAgent)) return "inapp";
  if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
  if (/Android/.test(userAgent)) return "android";
  return "none";
}

export interface MenuGuide {
  /** share: 공유, more: 가로 점 세 개, dots: 세로 점 세 개, lines: 줄 세 개 */
  icon: "share" | "more" | "dots" | "lines";
  spot: "bottom" | "bottom-right" | "top-right";
}

/** 가장 먼저 눌러야 하는 브라우저 버튼의 모양과 (기본 설정에서의) 위치. */
export function getMenuGuide(userAgent: string): MenuGuide {
  if (/iPhone|iPad|iPod/.test(userAgent)) {
    if (/CriOS|iPad/.test(userAgent)) return { icon: "share", spot: "top-right" };

    // iOS 26부터 공유 버튼이 점 세 개 안으로 들어갔다. 이 버전부터 OS 번호는
    // 18에 멈춰 있으므로 Safari 버전으로 구분한다.
    const version = Number(/Version\/(\d+)/.exec(userAgent)?.[1] ?? 0);
    return version >= 26
      ? { icon: "more", spot: "bottom-right" }
      : { icon: "share", spot: "bottom" };
  }

  return /SamsungBrowser/.test(userAgent)
    ? { icon: "lines", spot: "bottom-right" }
    : { icon: "dots", spot: "top-right" };
}

/** 안드로이드에서 다른 앱 안의 화면을 Chrome으로 여는 주소. */
export function buildChromeUrl(url: string): string {
  const { host, pathname } = new URL(url);
  return `intent://${host}${pathname}#Intent;scheme=https;package=com.android.chrome;end`;
}

/**
 * 아이폰에서 다른 앱 안의 화면을 Safari나 Chrome으로 여는 주소.
 * Safari용은 애플이 공식으로 보장하지 않고(iOS 17부터 알려짐), Chrome은 깔려
 * 있어야 열린다. 안 될 때 쓸 주소 복사를 항상 함께 보여 준다.
 */
export function buildIosBrowserUrls(url: string): {
  safari: string;
  chrome: string;
} {
  const { host, pathname } = new URL(url);
  return {
    safari: `x-safari-https://${host}${pathname}`,
    chrome: `googlechromes://${host}${pathname}`,
  };
}

/** 카카오톡 안의 화면을 휴대폰 기본 브라우저로 여는 주소. */
export function buildExternalUrl(url: string): string {
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
}
