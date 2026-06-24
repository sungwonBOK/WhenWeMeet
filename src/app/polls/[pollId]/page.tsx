import { VotePanel } from "@/components/VotePanel";

type PollPageProps = {
  params: { pollId: string } | Promise<{ pollId: string }>;
};

export default async function PollPage({ params }: PollPageProps) {
  const { pollId } = await params;

  return <VotePanel pollId={pollId} />;
}
