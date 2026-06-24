import type {
  EventOption,
  OptionResult,
  Participant,
  RecommendationResult,
  Vote,
} from "@/types/domain";

const VOTE_SCORE = {
  available: 1,
  maybe: 0.5,
  unavailable: 0,
} as const;

export function summarizeOption(
  option: EventOption,
  participants: Participant[],
  votes: Vote[],
): OptionResult {
  const optionVotes = votes.filter((vote) => vote.optionId === option.id);
  const availableCount = optionVotes.filter(
    (vote) => vote.status === "available",
  ).length;
  const maybeCount = optionVotes.filter((vote) => vote.status === "maybe").length;
  const unavailableCount = optionVotes.filter(
    (vote) => vote.status === "unavailable",
  ).length;
  const missingCount = Math.max(participants.length - optionVotes.length, 0);
  const score = optionVotes.reduce(
    (sum, vote) => sum + VOTE_SCORE[vote.status],
    0,
  );

  return {
    option,
    availableCount,
    maybeCount,
    unavailableCount,
    missingCount,
    score,
  };
}

export function recommendOptions(
  options: EventOption[],
  participants: Participant[],
  votes: Vote[],
): RecommendationResult {
  const rankedOptions = options
    .map((option) => summarizeOption(option, participants, votes))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.availableCount !== a.availableCount) {
        return b.availableCount - a.availableCount;
      }
      return a.unavailableCount - b.unavailableCount;
    });

  const best = rankedOptions[0];

  if (!best) {
    return {
      topOptions: [],
      rankedOptions,
      requiresHostChoice: false,
    };
  }

  const topOptions = rankedOptions.filter(
    (result) =>
      result.score === best.score &&
      result.availableCount === best.availableCount &&
      result.unavailableCount === best.unavailableCount,
  );

  return {
    topOptions,
    rankedOptions,
    requiresHostChoice: topOptions.length > 1,
  };
}

