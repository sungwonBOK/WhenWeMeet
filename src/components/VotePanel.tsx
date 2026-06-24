"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  claimParticipant,
  findParticipantByUser,
  getParticipantVoteMap,
  getPoll,
  releaseParticipant,
  submitVotes,
} from "@/lib/pollStore";
import {
  getCurrentUser,
  signInWithKakao,
  type CurrentUser,
} from "@/lib/authStore";
import { formatKoreanDateTime } from "@/lib/time";
import type { EventPoll, Participant, VoteStatus } from "@/types/domain";

interface VotePanelProps {
  pollId: string;
}

const VOTE_LABELS: Array<{ label: string; status: VoteStatus; className: string }> =
  [
    { label: "가능", status: "available", className: "available" },
    { label: "애매", status: "maybe", className: "maybe" },
    { label: "불가", status: "unavailable", className: "unavailable" },
  ];

export function VotePanel({ pollId }: VotePanelProps) {
  const [poll, setPoll] = useState<EventPoll>();
  const [isLoading, setIsLoading] = useState(true);
  const [name, setName] = useState("");
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [copyLabel, setCopyLabel] = useState("링크 복사");
  const [isSaving, setIsSaving] = useState(false);
  const [votes, setVotes] = useState<Record<string, VoteStatus>>({});
  const [currentUser, setCurrentUser] = useState<CurrentUser>();
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const userId = currentUser?.id;

  useEffect(() => {
    async function loadUser() {
      setCurrentUser(await getCurrentUser());
      setIsAuthLoading(false);
    }

    void loadUser();
  }, []);

  useEffect(() => {
    async function loadPoll() {
      setIsLoading(true);
      const savedPoll = await getPoll(pollId);
      setPoll(savedPoll);
      setIsLoading(false);

      if (!savedPoll) return;
      if (!userId) return;

      const participant = findParticipantByUser(savedPoll, userId);
      if (participant) {
        setSelectedSlotId(participant.id);
        setName(participant.name);
        setVotes(getParticipantVoteMap(savedPoll, participant.id));
      }
    }

    void loadPoll();
  }, [pollId, userId]);

  const myParticipant = useMemo(() => {
    if (!userId) return undefined;
    if (!poll) return undefined;
    return findParticipantByUser(poll, userId);
  }, [poll, userId]);

  const unclaimedSlots = useMemo(() => {
    return (poll?.participants || []).filter(
      (participant) => participant.claimStatus === "unclaimed",
    );
  }, [poll]);

  if (isLoading) {
    return (
      <main className="shell">
        <section className="panel">
          <h1>약속을 불러오는 중입니다</h1>
          <p className="muted">잠시만 기다려 주세요.</p>
        </section>
      </main>
    );
  }

  if (!poll) {
    return (
      <main className="shell">
        <section className="panel">
          <h1>약속을 찾을 수 없습니다</h1>
          <Link className="button" href="/">
            홈으로
          </Link>
        </section>
      </main>
    );
  }

  function sync(nextPoll: EventPoll) {
    setPoll(nextPoll);
  }

  async function handleClaim(mode: "existing" | "empty" | "new", slot?: Participant) {
    if (!poll) return;
    if (!userId) {
      await signInWithKakao(`/polls/${poll.id}`);
      return;
    }

    const trimmedName = name.trim();

    if ((mode === "empty" || mode === "new") && !trimmedName) {
      return;
    }

    const nextPoll = await claimParticipant(poll.id, {
      mode,
      slotId: slot?.id,
      name: trimmedName || slot?.name || "이름 없음",
      userId,
    });
    const participant = findParticipantByUser(nextPoll, userId);

    sync(nextPoll);
    if (participant) {
      setSelectedSlotId(participant.id);
      setName(participant.name);
      setVotes(getParticipantVoteMap(nextPoll, participant.id));
    }
  }

  async function handleRelease() {
    if (!userId) return;
    if (!poll || !myParticipant) return;
    const nextPoll = await releaseParticipant(poll.id, myParticipant.id, userId);
    sync(nextPoll);
    setSelectedSlotId("");
    setVotes({});
  }

  function handleVote(optionId: string, status: VoteStatus) {
    setVotes((current) => ({
      ...current,
      [optionId]: status,
    }));
  }

  async function handleSubmit() {
    if (!userId) return;
    if (!poll || !myParticipant) return;
    setIsSaving(true);

    try {
      sync(await submitVotes(poll.id, myParticipant.id, userId, votes));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCopyShareLink() {
    if (!poll) return;

    setCopyLabel("복사 중");

    try {
      await navigator.clipboard.writeText(`${window.location.origin}/polls/${poll.id}`);
      setCopyLabel("복사됨");
    } catch {
      setCopyLabel("복사 실패");
    }

    window.setTimeout(() => setCopyLabel("링크 복사"), 1400);
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <strong>{poll.title}</strong>
          <span>투표</span>
        </div>
        <Link className="button secondary" href={`/polls/${poll.id}/results`}>
          결과
        </Link>
      </header>

      <section className="main-grid">
        <div className="panel">
          <h1>내 자리 선택</h1>
          <div className="form-grid">
            <div className="share-box">
              <div>
                <strong>공유 링크</strong>
                <span>카톡방에 이 링크를 보내면 됩니다.</span>
              </div>
              <button
                className="button secondary compact"
                type="button"
                onClick={handleCopyShareLink}
              >
                {copyLabel}
              </button>
            </div>

            {!isAuthLoading && !currentUser ? (
              <div className="claimed-banner">
                <strong>카카오 로그인이 필요합니다</strong>
                <span>슬롯 선택과 투표 저장은 로그인 후 가능합니다.</span>
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => signInWithKakao(`/polls/${poll.id}`)}
                >
                  카카오로 로그인
                </button>
              </div>
            ) : null}

            <div className="field">
              <label htmlFor="name">내 이름</label>
              <input
                id="name"
                placeholder="빈 자리 또는 새 참여자 이름"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>

            {myParticipant ? (
              <div className="claimed-banner">
                <strong>{myParticipant.name}</strong>
                <span>로 참여 중입니다.</span>
                <button className="button secondary" type="button" onClick={handleRelease}>
                  내 자리 해제
                </button>
              </div>
            ) : null}

            <div className="slot-grid">
              {unclaimedSlots.map((slot) => (
                <button
                  className="slot-button"
                  key={slot.id}
                  type="button"
                  onClick={() =>
                    handleClaim(slot.source === "empty_slot" ? "empty" : "existing", slot)
                  }
                >
                  <strong>{slot.name}</strong>
                  <span>
                    {slot.source === "empty_slot" ? "빈 자리" : "미선택"}
                  </span>
                </button>
              ))}
            </div>

            <button
              className="button secondary"
              type="button"
              onClick={() => handleClaim("new")}
            >
              새 참여자로 들어가기
            </button>
          </div>
        </div>

        <div className="panel">
          <div className="section-title">
            <h1>가능한 시간</h1>
            <span className="muted">카카오 데모 로그인</span>
          </div>

          <div className="option-list">
            {poll.options.map((option) => (
              <div className="vote-option" key={option.id}>
                <div>
                  <strong>{option.label}</strong>
                  <span>{formatKoreanDateTime(option.startsAt)}</span>
                </div>
                <div className="status-grid">
                  {VOTE_LABELS.map((vote) => (
                    <button
                      className={`status-button ${vote.className} ${
                        votes[option.id] === vote.status ? "selected" : ""
                      }`}
                      disabled={!myParticipant}
                      key={vote.status}
                      type="button"
                      onClick={() => handleVote(option.id, vote.status)}
                    >
                      {vote.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <button
            className="button full"
            disabled={!myParticipant || isSaving}
            type="button"
            onClick={handleSubmit}
          >
            {isSaving ? "저장 중" : "투표 저장"}
          </button>
        </div>
      </section>
    </main>
  );
}
