import type { Metadata } from "next";
import { getStoredPoll } from "@/lib/pollRepository";

/** 카카오톡 링크 미리보기에 약속 이름이 보이게 한다. */
export async function buildPollMetadata(
  pollId: string,
  description: string,
): Promise<Metadata> {
  const poll = await getStoredPoll(pollId).catch(() => undefined);
  const title = poll ? `${poll.title} - 언제 만날래?` : "언제 만날래?";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: "언제 만날래?",
      // 여기서 openGraph를 새로 쓰면 기본 그림이 빠지므로 다시 지정한다.
      images: [{ url: "/opengraph-image.png", width: 1200, height: 630 }],
    },
    // 참여자 이름이 있는 화면이므로 검색에 걸리지 않게 한다.
    robots: { index: false },
  };
}
