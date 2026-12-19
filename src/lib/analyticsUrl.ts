/**
 * 방문 통계에 남길 주소. 약속 링크는 아는 사람만 열 수 있어야 하므로
 * 고유 주소와 ? 뒤의 값을 지운다. undefined면 집계하지 않는다.
 */
export function toAnalyticsUrl(url: string): string | undefined {
  const { origin, pathname } = new URL(url);
  // 운영자가 통계를 보러 온 것은 방문으로 세지 않는다.
  if (pathname === "/stats" || pathname.startsWith("/stats/")) return undefined;

  return (
    origin + pathname.replace(/^\/polls\/(?!new(?:\/|$))[^/]+/, "/polls/[pollId]")
  );
}
