"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { buildKakaoNotice } from "@/lib/notice";
import { confirmPollOption, getPoll } from "@/lib/pollStore";
import { recommendOptions } from "@/lib/recommendation";
import { formatKoreanDateTime } from "@/lib/time";
import type { EventPoll } from "@/types/domain";

interface ResultsPanelProps {
  pollId: string;
}

export function ResultsPanel({ pollId }: ResultsPanelProps) {
  const [poll, setPoll] = useState<EventPoll>();
  const [isLoading, setIsLoading] = useState(true);
  const [baseUrl, setBaseUrl] = useState("");
  const [copyLabel, setCopyLabel] = useState("복사");

  useEffect(() => {
    setBaseUrl(window.location.origin);

    async function loadPoll() {
      setIsLoading(true);
      setPoll(await getPoll(pollId));
      setIsLoading(false);
    }

    void loadPoll();
  }, [pollId]);

  const recommendation = useMemo(() => {
    if (!poll) return undefined;
    return recommendOptions(poll.options, poll.participants, poll.votes);
  }, [poll]);

  if (isLoading) {
    return (
      <main className="shell">
        <section className="panel">
          <h1>결과를 불러오는 중입니다</h1>
          <p className="muted">잠시만 기다려 주세요.</p>
        </section>
      </main>
    );
  }

  if (!poll || !recommendation) {
    return (
      <main className="shell">
        <section className="panel">
          <h1>결과를 찾을 수 없습니다</h1>
          <Link className="button" href="/">
            홈으로
          </Link>
        </section>
      </main>
    );
  }

  const top = recommendation.topOptions[0];
  const confirmedOption =
    poll.options.find((option) => option.id === poll.confirmedOptionId) || top?.option;
  const claimedCount = poll.participants.filter(
    (participant) => participant.claimStatus === "claimed",
  ).length;
  const overCount = Math.max(poll.participants.length - poll.expectedCount, 0);
  const attendees = top
    ? poll.participants.filter((participant) =>
        poll.votes.some(
          (vote) =>
            vote.optionId === confirmedOption?.id &&
            vote.participantId === participant.id &&
            vote.status === "available",
        ),
      )
    : [];
  const notice =
    confirmedOption &&
    buildKakaoNotice({
      title: poll.title,
      option: confirmedOption,
      location: "장소 미정",
      attendees,
      url: `${baseUrl}/polls/${poll.id}`,
    });

  async function handleConfirm(optionId: string) {
    if (!poll) return;

    const nextPoll = await confirmPollOption(poll.id, optionId);
    setPoll(nextPoll);
  }

  async function handleCopy() {
    if (!notice) return;

    setCopyLabel("복사 중");

    try {
      await navigator.clipboard.writeText(notice);
      setCopyLabel("복사됨");
    } catch {
      setCopyLabel("복사 실패");
    }

    window.setTimeout(() => setCopyLabel("복사"), 1400);
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <strong>{poll.title}</strong>
          <span>{poll.status === "confirmed" ? "확정됨" : "결과"}</span>
        </div>
        <Link className="button secondary" href={`/polls/${poll.id}`}>
          투표
        </Link>
      </header>

      <section className="main-grid">
        <div className="panel">
          <div className="section-title">
            <h1>투표 결과</h1>
            <span className="muted">
              기준 {poll.expectedCount}명 · 참여 {claimedCount}명
              {overCount > 0 ? ` · 초과 ${overCount}명` : ""}
            </span>
          </div>

          <div className="option-list">
            {recommendation.rankedOptions.map((result) => (
              <div className="option-row" key={result.option.id}>
                <div>
                  <strong>{result.option.label}</strong>
                  <span>{formatKoreanDateTime(result.option.startsAt)}</span>
                  <span>
                    가능 {result.availableCount} · 애매 {result.maybeCount} ·
                    불가 {result.unavailableCount} · 미응답{" "}
                    {result.missingCount}
                  </span>
                  {poll.confirmedOptionId === result.option.id ? (
                    <span className="confirmed-label">확정된 후보</span>
                  ) : null}
                </div>
                <div className="result-actions">
                  <div className="score">{result.score}</div>
                  <button
                    className="button secondary compact"
                    disabled={poll.confirmedOptionId === result.option.id}
                    type="button"
                    onClick={() => handleConfirm(result.option.id)}
                  >
                    {poll.confirmedOptionId === result.option.id ? "확정됨" : "확정"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <aside className="stack">
          <section className="panel">
            <h2>참여자 슬롯</h2>
            <div className="participant-list">
              {poll.participants.map((participant) => (
                <div className="participant-row" key={participant.id}>
                  <span>{participant.name}</span>
                  <strong>
                    {participant.claimStatus === "claimed" ? "선택됨" : "미선택"}
                  </strong>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="section-title">
              <h2>공지문</h2>
              <button
                className="button secondary"
                disabled={!notice}
                type="button"
                onClick={handleCopy}
              >
                {copyLabel}
              </button>
            </div>
            <pre className="notice">{notice || "투표가 더 필요합니다."}</pre>
          </section>
        </aside>
      </section>
    </main>
  );
}
