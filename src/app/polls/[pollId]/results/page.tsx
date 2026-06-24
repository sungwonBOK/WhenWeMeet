import { ResultsPanel } from "@/components/ResultsPanel";

type ResultsPageProps = {
  params: { pollId: string } | Promise<{ pollId: string }>;
};

export default async function ResultsPage({ params }: ResultsPageProps) {
  const { pollId } = await params;

  return <ResultsPanel pollId={pollId} />;
}
