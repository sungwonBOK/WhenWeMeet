export type InstallPath = "kakao" | "ios" | "android" | "none";

/** 이 기기에서 홈 화면에 설치하려면 무엇을 안내해야 하는지 고른다. */
export function getInstallPath(
  userAgent: string,
  isInstalled: boolean,
): InstallPath {
  if (isInstalled) return "none";
  if (/KAKAOTALK/i.test(userAgent)) return "kakao";
  if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
  if (/Android/.test(userAgent)) return "android";
  return "none";
}

/** 카카오톡 안의 화면을 휴대폰 기본 브라우저로 여는 주소. */
export function buildExternalUrl(url: string): string {
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
}
