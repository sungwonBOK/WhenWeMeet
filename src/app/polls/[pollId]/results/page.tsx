import type { Metadata } from "next";
import { ResultsPanel } from "@/components/ResultsPanel";
import { buildPollMetadata } from "@/lib/pollMetadata";

type ResultsPageProps = { params: Promise<{ pollId: string }> };

export async function generateMetadata({
  params,
}: ResultsPageProps): Promise<Metadata> {
  const { pollId } = await params;
  return buildPollMetadata(
    pollId,
    "모두가 되는 시간을 확인하세요.",
  );
}

export default async function ResultsPage({ params }: ResultsPageProps) {
  const { pollId } = await params;

  return <ResultsPanel pollId={pollId} />;
}
