"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { goToKakaoLogin, isLoggedIn, signOut } from "@/lib/authStore";
import {
  formatKoreanDate,
  formatKstDateTime,
  formatShortDate,
  todayInKst,
} from "@/lib/dates";
import { groupPolls } from "@/lib/pollList";
import { deletePoll, listMyPolls } from "@/lib/pollStore";
import type { EventPoll } from "@/types/poll";

/** 처음에 보여 주는 약속 수. 나머지는 눌러서 펼친다. */
const VISIBLE_COUNT = 5;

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
  const [showAll, setShowAll] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [deletingId, setDeletingId] = useState<string>();
  const [deleteError, setDeleteError] = useState<string>();

  useEffect(() => {
    async function load() {
      if (!(await isLoggedIn())) return setState("guest");
      setPolls(await listMyPolls());
      setState("ready");
    }

    load().catch(() => setState("failed"));
  }, []);

  async function handleDelete(poll: EventPoll) {
    const ok = window.confirm(
      `'${poll.title}' 약속을 삭제할까요?\n친구들의 응답도 함께 지워지고, 공유한 링크는 더 이상 열리지 않습니다. 되돌릴 수 없습니다.`,
    );
    if (!ok) return;

    setDeleteError(undefined);
    setDeletingId(poll.id);
    try {
      await deletePoll(poll.id);
      setPolls((current) => current?.filter((item) => item.id !== poll.id));
    } catch {
      setDeleteError("삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setDeletingId(undefined);
    }
  }

  function renderList(items: EventPoll[]) {
    return (
      <ul className="option-list">
        {items.map((poll) => (
          <li className="option-row" key={poll.id}>
            <Link href={`/polls/${poll.id}/results`}>
              <strong>{poll.title}</strong>
              <span>{describe(poll)}</span>
            </Link>
            <button
              className="link-button quiet nowrap"
              type="button"
              aria-label={`${poll.title} 삭제`}
              disabled={deletingId !== undefined}
              onClick={() => handleDelete(poll)}
            >
              {deletingId === poll.id ? "삭제 중" : "삭제"}
            </button>
          </li>
        ))}
      </ul>
    );
  }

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

  const { upcoming, past } = groupPolls(polls ?? [], todayInKst());
  const hiddenCount = upcoming.length - VISIBLE_COUNT;

  return (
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
      {deleteError ? (
        <p className="error-box" role="alert">
          {deleteError}
        </p>
      ) : null}
      {upcoming.length > 0
        ? renderList(showAll ? upcoming : upcoming.slice(0, VISIBLE_COUNT))
        : null}
      {upcoming.length === 0 && past.length > 0 ? (
        <p className="muted">다가오는 약속이 없습니다.</p>
      ) : null}
      {hiddenCount > 0 ? (
        <button
          className="link-button"
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll ? "접기" : `${hiddenCount}개 더 보기`}
        </button>
      ) : null}
      {past.length > 0 ? (
        <button
          className="link-button quiet"
          type="button"
          aria-expanded={showPast}
          onClick={() => setShowPast(!showPast)}
        >
          {showPast ? "지난 약속 접기" : `지난 약속 ${past.length}개 보기`}
        </button>
      ) : null}
      {showPast && past.length > 0 ? renderList(past) : null}
    </section>
  );
}
