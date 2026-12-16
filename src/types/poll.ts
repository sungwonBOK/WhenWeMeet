export type PollStatus = "voting" | "confirmed" | "cancelled";
export type VoteStatus = "available" | "maybe" | "unavailable";
/** 저장되는 상태. "불가"는 저장하지 않는다(칸이 없으면 불가). */
export type PaintedStatus = Exclude<VoteStatus, "unavailable">;
export type ParticipantSource = "host_entered" | "empty_slot" | "self_created";
export type ParticipantClaimStatus = "unclaimed" | "claimed";
export type EventType =
  | "friend"
  | "team"
  | "club"
  | "couple"
  | "family"
  | "other";

/** endHour는 포함하지 않는다. 18~23시는 { startHour: 18, endHour: 23 }. */
export interface TimeRange {
  startHour: number;
  endHour: number;
}

export interface Participant {
  id: string;
  name: string;
  source: ParticipantSource;
  claimStatus: ParticipantClaimStatus;
  slotOrder: number;
  claimedAt?: string;
  releasedAt?: string;
  /** 없으면 미응답. */
  submittedAt?: string;
}

export interface AvailabilityCell {
  participantId: string;
  /** "YYYY-MM-DD" */
  date: string;
  hour: number;
  status: PaintedStatus;
}

export type CellInput = Omit<AvailabilityCell, "participantId" | "status"> & {
  status: VoteStatus;
};

/** 브라우저로 내려가는 약속. 비밀 값이 없다. */
export interface EventPoll {
  id: string;
  title: string;
  eventType?: EventType;
  expectedCount: number;
  status: PollStatus;
  /** 오름차순, 중복 없음. 연속일 필요 없음. */
  dates: string[];
  /** 없으면 "날짜만 조율". */
  timeRange?: TimeRange;
  participants: Participant[];
  availability: AvailabilityCell[];
  /** "2026-12-19T19:30:00+09:00" 형식의 한국 시간. */
  confirmedStartsAt?: string;
  confirmedEndsAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StoredParticipant extends Participant {
  claimTokenHash?: string;
}

/** 서버에서만 다루는 약속. 절대 그대로 응답에 싣지 않는다. */
export interface StoredPoll extends Omit<EventPoll, "participants"> {
  participants: StoredParticipant[];
  hostUserId: string;
  version: number;
}

export interface CreatePollInput {
  title: string;
  eventType?: EventType;
  expectedCount: number;
  participantNames: string[];
  dates: string[];
  timeRange?: TimeRange;
}

export interface SlotChoice {
  mode: "existing" | "empty" | "new";
  slotId?: string;
  name?: string;
}

export interface PollViewer {
  isHost: boolean;
  participantId?: string;
}
