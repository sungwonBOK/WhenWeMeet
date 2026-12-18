import type { Metadata } from "next";
import { VotePanel } from "@/components/VotePanel";
import { buildPollMetadata } from "@/lib/pollMetadata";

type PollPageProps = { params: Promise<{ pollId: string }> };

export async function generateMetadata({
  params,
}: PollPageProps): Promise<Metadata> {
  const { pollId } = await params;
  return buildPollMetadata(
    pollId,
    "되는 시간을 칠해 주세요. 로그인 없이 30초면 끝나요.",
  );
}

export default async function PollPage({ params }: PollPageProps) {
  const { pollId } = await params;

  return <VotePanel pollId={pollId} />;
}
