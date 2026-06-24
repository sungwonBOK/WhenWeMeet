"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { clearPolls, listPolls } from "@/lib/pollStore";
import { recommendOptions } from "@/lib/recommendation";
import { formatKoreanDateTime } from "@/lib/time";
import type { EventPoll } from "@/types/domain";

export function PollDashboard() {
  const [polls, setPolls] = useState<EventPoll[]>([]);

  async function refreshPolls() {
    setPolls(await listPolls());
  }

  useEffect(() => {
    void refreshPolls();
  }, []);

  async function handleReset() {
    await clearPolls();
    await refreshPolls();
  }

  if (polls.length === 0) {
    return (
      <section className="panel">
        <div className="section-title">
          <h2>진행 중인 약속</h2>
        </div>
        <p className="muted">아직 만든 약속이 없습니다.</p>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="section-title">
        <h2>진행 중인 약속</h2>
        <button className="button secondary compact" type="button" onClick={handleReset}>
          데모 초기화
        </button>
      </div>
      <div className="option-list">
        {polls.map((poll) => {
          const recommendation = recommendOptions(
            poll.options,
            poll.participants,
            poll.votes,
          );
          const top = recommendation.topOptions[0];

          return (
            <Link className="option-row" href={`/polls/${poll.id}/results`} key={poll.id}>
              <div>
                <strong>{poll.title}</strong>
                <span>
                  {top
                    ? `${top.option.label} · ${formatKoreanDateTime(
                        top.option.startsAt,
                      )}`
                    : "아직 추천 후보 없음"}
                </span>
                <span>
                  {poll.status === "confirmed" ? "확정됨" : "투표 중"} · 기준{" "}
                  {poll.expectedCount}명 · 현재 슬롯 {poll.participants.length}개
                </span>
              </div>
              <div className="score">{top?.score ?? 0}</div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
