const BASE = "https://app.invalid";

/** 다른 사이트로 튕기지 않도록 우리 앱 안의 경로만 허용한다. */
export function toSafePath(path: string): string {
  try {
    const url = new URL(path, BASE);
    if (!path.startsWith("/") || url.origin !== BASE) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}
