"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { InstallHint } from "@/components/InstallHint";
import { goToKakaoLogin, isLoggedIn, signOut } from "@/lib/authStore";
import { formatKstDateTime, formatKoreanDate, formatShortDate } from "@/lib/dates";
import { listMyPolls } from "@/lib/pollStore";
import type { EventPoll } from "@/types/poll";

function describe(poll: EventPoll): string {
  if (poll.status === "confirmed" && poll.confirmedStartsAt) {
    return `확정: ${
      poll.timeRange
        ? formatKstDateTime(poll.confirmedStartsAt)
        : formatKoreanDate(poll.confirmedStartsAt.slice(0, 10))
    }`;
  }

  const answered = poll.participants.filter((item) => item.submittedAt).length;
  const more = poll.dates.length > 1 ? ` 외 ${poll.dates.length - 1}일` : "";
  return `${formatShortDate(poll.dates[0])}${more} · ${poll.participants.length}명 중 ${answered}명 응답`;
}

export function PollDashboard() {
  const [polls, setPolls] = useState<EventPoll[]>();
  const [state, setState] = useState<"loading" | "guest" | "ready" | "failed">(
    "loading",
  );

  useEffect(() => {
    async function load() {
      if (!(await isLoggedIn())) return setState("guest");
      setPolls(await listMyPolls());
      setState("ready");
    }

    load().catch(() => setState("failed"));
  }, []);

  if (state === "loading") return null;

  if (state === "guest") {
    return (
      <p className="login-line">
        이미 만든 약속이 있나요?{" "}
        <button
          className="link-button"
          type="button"
          onClick={() => goToKakaoLogin("/")}
        >
          카카오 로그인
        </button>
      </p>
    );
  }

  return (
    <>
      <section className="panel">
        <div className="section-title">
          <h2>내 약속</h2>
          <button
            className="link-button"
            type="button"
            onClick={() => signOut().finally(() => window.location.reload())}
          >
            로그아웃
          </button>
        </div>
        {state === "failed" ? (
          <p className="hint error">
            약속 목록을 불러오지 못했습니다. 새로고침해 주세요.
          </p>
        ) : null}
        {polls?.length === 0 ? (
          <p className="muted">아직 만든 약속이 없습니다.</p>
        ) : null}
        <div className="option-list">
          {polls?.map((poll) => (
            <Link
              className="option-row"
              href={`/polls/${poll.id}/results`}
              key={poll.id}
            >
              <strong>{poll.title}</strong>
              <span>{describe(poll)}</span>
            </Link>
          ))}
        </div>
      </section>
      {polls?.length ? <InstallHint /> : null}
    </>
  );
}
