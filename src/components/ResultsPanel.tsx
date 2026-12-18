"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { EditableMessage } from "@/components/EditableMessage";
import { HeatmapGrid } from "@/components/HeatmapGrid";
import { StatusScreen } from "@/components/StatusScreen";
import { signInWithKakao } from "@/lib/authStore";
import { getPollHours } from "@/lib/availability";
import {
  listAttendees,
  recommendBlocks,
  summarizeCells,
  type RecommendedBlock,
} from "@/lib/blocks";
import { toConfirmRange, type ConfirmDraft } from "@/lib/confirmRange";
import { formatKoreanDate, formatKstDateTime, formatKstTime } from "@/lib/dates";
import {
  buildConfirmNotice,
  buildReminderMessage,
  describeMissing,
} from "@/lib/messages";
import { confirmPoll, releaseSlot } from "@/lib/pollStore";
import {
  formatBlockTag,
  formatBlockTitle,
  formatExpectedAttendance,
} from "@/lib/resultText";
import { usePollView } from "@/lib/usePollView";
import type { Participant } from "@/types/poll";

const toClock = (hour: number) => `${String(hour % 24).padStart(2, "0")}:00`;

/** 30분 간격의 시각 목록. 좁은 화면에서도 잘리지 않게 직접 고르게 한다. */
const CLOCK_OPTIONS = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
);

export function ResultsPanel({ pollId }: { pollId: string }) {
  const { view, setView, state, reload } = usePollView(pollId);
  const [minHours, setMinHours] = useState(1);
  const [draft, setDraft] = useState<ConfirmDraft>();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const confirmRef = useRef<HTMLElement>(null);
  const poll = view?.poll;
  const recommendation = useMemo(
    () => (poll ? recommendBlocks(poll, minHours) : undefined),
    [poll, minHours],
  );
  const summary = useMemo(() => (poll ? summarizeCells(poll) : {}), [poll]);

  if (!poll || !recommendation || state !== "ready") {
    return (
      <StatusScreen
        state={state === "ready" ? "missing" : state}
        onRetry={reload}
      />
    );
  }

  const { isHost, participantId } = view.viewer;
  const { blocks, respondents, missing, requiresHostChoice } = recommendation;
  const hasTime = Boolean(poll.timeRange);
  const hours = getPollHours(poll);
  const url = `${window.location.origin}/polls/${poll.id}`;
  const { confirmedStartsAt, confirmedEndsAt } = poll;
  const isConfirmed =
    poll.status === "confirmed" && confirmedStartsAt && confirmedEndsAt;

  function openConfirm(block?: RecommendedBlock) {
    if (!poll) return;
    setError(undefined);
    setDraft(
      block
        ? {
            date: block.date,
            start: toClock(block.startHour),
            end: toClock(block.endHour),
          }
        : {
            date: poll.dates[0],
            start: toClock(hours[0]),
            end: toClock(hours[hours.length - 1] + 1),
          },
    );
    window.setTimeout(
      () => confirmRef.current?.scrollIntoView({ block: "center" }),
      0,
    );
  }

  async function run(action: () => Promise<typeof view>) {
    setError(undefined);
    setIsBusy(true);
    try {
      setView(await action());
      return true;
    } catch {
      setError("처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      return false;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleConfirm() {
    const range = draft && toConfirmRange(draft, hasTime);
    if (!range) {
      setError("시작과 종료 시각을 확인해 주세요.");
      return;
    }
    if (await run(() => confirmPoll(pollId, range.startsAt, range.endsAt))) {
      setDraft(undefined);
      window.scrollTo({ top: 0 });
    }
  }

  async function handleRelease(participant: Participant) {
    const ok = window.confirm(
      `${participant.name}님의 자리를 비울까요? 지금까지의 응답은 지워지고, 이름을 다시 고를 수 있게 됩니다.`,
    );
    if (ok) await run(() => releaseSlot(pollId, participant.id));
  }

  return (
    <main className="shell">
      <header className="topbar">
        <h1>{poll.title}</h1>
        <Link className="button secondary" href={`/polls/${poll.id}`}>
          {participantId ? "내 응답 수정" : "응답하기"}
        </Link>
      </header>

      <div className="stack">
        {isConfirmed ? (
          <section className="panel highlight">
            <h2>일정이 확정되었습니다</h2>
            <p className="big">
              {hasTime
                ? `${formatKstDateTime(confirmedStartsAt)}~${formatKstTime(confirmedEndsAt)}`
                : formatKoreanDate(confirmedStartsAt.slice(0, 10))}
            </p>
            {isHost ? (
              <EditableMessage
                copyLabel="공지문 복사"
                id="notice"
                initialText={buildConfirmNotice({
                  title: poll.title,
                  startsAt: confirmedStartsAt,
                  endsAt: confirmedEndsAt,
                  hasTime,
                  attendeeNames: listAttendees(
                    poll,
                    confirmedStartsAt,
                    confirmedEndsAt,
                  ).available.map((item) => item.name),
                  url,
                })}
                label="단톡방에 올릴 공지문 (장소를 적어서 보내세요)"
              />
            ) : null}
          </section>
        ) : null}

        <section className="panel">
          <div className="section-title">
            <h2>추천 {hasTime ? "시간" : "날짜"}</h2>
            <span className="muted">
              {poll.participants.length}명 중 {respondents.length}명 응답
            </span>
          </div>

          {hasTime && respondents.length > 0 && hours.length > 1 ? (
            <label className="inline-select">
              모임 길이
              <select
                value={minHours}
                onChange={(event) => setMinHours(Number(event.target.value))}
              >
                {[1, 2, 3, 4, 5, 6]
                  .filter((value) => value <= hours.length)
                  .map((value) => (
                    <option key={value} value={value}>
                      {value === 1 ? "상관없음" : `${value}시간 이상`}
                    </option>
                  ))}
              </select>
            </label>
          ) : null}

          {respondents.length === 0 ? (
            <p className="muted">
              아직 답한 사람이 없습니다. 답이 들어오면 가장 많이 모일 수 있는{" "}
              {hasTime ? "시간을" : "날짜를"} 여기에 보여 줍니다.
            </p>
          ) : blocks.length === 0 ? (
            <p className="muted">
              {minHours > 1
                ? "이만큼 길게 모일 수 있는 시간이 없습니다. 모임 길이를 줄여 보세요."
                : "답한 사람 모두 되는 시간이 없다고 했습니다."}
            </p>
          ) : null}

          {requiresHostChoice ? (
            <p className="hint">조건이 똑같은 후보가 여럿입니다. 모임장이 골라 주세요.</p>
          ) : null}

          <ol className="block-list">
            {blocks.slice(0, 3).map((block, index) => (
              <li
                className={`block-card ${index === 0 ? "best" : ""}`}
                key={`${block.date}-${block.startHour}`}
              >
                <strong>{formatBlockTitle(block, hasTime)}</strong>
                <span
                  className={`block-tag ${block.unavailable.length ? "partial" : ""}`}
                >
                  {missing.length > 0 && block.unavailable.length === 0
                    ? "답한 사람 전원 가능"
                    : formatBlockTag(block)}
                  {block.maybe.length
                    ? ` · 애매 ${block.maybe.map((item) => item.name).join(", ")}`
                    : ""}
                </span>
                <span className="muted">
                  답한 {respondents.length}명 중 {formatExpectedAttendance(block)}{" "}
                  참석 예상
                  {missing.length ? ` · 미응답 ${missing.length}명` : ""}
                </span>
                {isHost ? (
                  <button
                    className={`button ${index === 0 && !isConfirmed ? "" : "secondary"}`}
                    disabled={isBusy}
                    type="button"
                    onClick={() => openConfirm(block)}
                  >
                    {hasTime ? "이 시간으로" : "이 날짜로"}{" "}
                    {isConfirmed ? "바꾸기" : "정하기"}
                  </button>
                ) : null}
              </li>
            ))}
          </ol>

          {isHost && !draft ? (
            <button
              className="link-button"
              type="button"
              onClick={() => openConfirm()}
            >
              다른 {hasTime ? "시간으로" : "날짜로"} 직접 정하기
            </button>
          ) : null}
        </section>

        {isHost && draft ? (
          <section className="panel highlight" ref={confirmRef}>
            <h2>이대로 확정할까요?</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="confirm-date">날짜</label>
                <select
                  id="confirm-date"
                  value={draft.date}
                  onChange={(event) =>
                    setDraft({ ...draft, date: event.target.value })
                  }
                >
                  {poll.dates.map((date) => (
                    <option key={date} value={date}>
                      {formatKoreanDate(date)}
                    </option>
                  ))}
                </select>
              </div>
              {hasTime ? (
                <div className="time-range">
                  <select
                    aria-label="시작 시각"
                    value={draft.start}
                    onChange={(event) =>
                      setDraft({ ...draft, start: event.target.value })
                    }
                  >
                    {CLOCK_OPTIONS.map((clock) => (
                      <option key={clock}>{clock}</option>
                    ))}
                  </select>
                  <span>부터</span>
                  <select
                    aria-label="종료 시각"
                    value={draft.end}
                    onChange={(event) =>
                      setDraft({ ...draft, end: event.target.value })
                    }
                  >
                    {CLOCK_OPTIONS.map((clock) => (
                      <option key={clock}>{clock}</option>
                    ))}
                  </select>
                  <span>까지</span>
                </div>
              ) : null}
              {missing.length > 0 ? (
                <p className="hint">
                  아직 {missing.length}명이 답하지 않았습니다. 확정한 뒤에도 다시
                  바꿀 수 있습니다.
                </p>
              ) : null}
              {error ? (
                <p className="error-box" role="alert">
                  {error}
                </p>
              ) : null}
              <button
                className="button full"
                disabled={isBusy}
                type="button"
                onClick={handleConfirm}
              >
                {isBusy ? "확정하는 중" : "확정하기"}
              </button>
              <button
                className="button secondary full"
                disabled={isBusy}
                type="button"
                onClick={() => setDraft(undefined)}
              >
                취소
              </button>
            </div>
          </section>
        ) : null}

        {missing.length > 0 && !isConfirmed ? (
          <section className="panel">
            <h2>아직 답하지 않은 사람</h2>
            <p>{describeMissing(missing)}</p>
            {isHost ? (
              <EditableMessage
                copyLabel="독촉 메시지 복사"
                id="reminder"
                initialText={buildReminderMessage({
                  title: poll.title,
                  missing,
                  url,
                })}
                label="단톡방에 올릴 문구 (고쳐서 보낼 수 있습니다)"
              />
            ) : null}
          </section>
        ) : null}

        {respondents.length > 0 ? (
          <section className="panel">
            <h2>한눈에 보기</h2>
            <p className="muted">색이 진할수록 많이 모일 수 있습니다.</p>
            <HeatmapGrid
              dates={poll.dates}
              hours={hours}
              showHours={hasTime}
              summary={summary}
            />
          </section>
        ) : null}

        <section className="panel">
          <h2>참여자</h2>
          <ul className="participant-list">
            {poll.participants.map((participant) => (
              <li key={participant.id}>
                <span>
                  {participant.name}
                  {participant.id === participantId ? " (나)" : ""}
                </span>
                <span className="muted">
                  {participant.submittedAt
                    ? "응답함"
                    : participant.claimStatus === "claimed"
                      ? "칠하는 중"
                      : "미응답"}
                </span>
                {isHost && participant.claimStatus === "claimed" ? (
                  <button
                    aria-label={`${participant.name} 자리 비우기`}
                    className="link-button"
                    disabled={isBusy}
                    type="button"
                    onClick={() => handleRelease(participant)}
                  >
                    자리 비우기
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          {isHost ? (
            <p className="hint">
              이름을 잘못 골랐거나 휴대폰을 바꾼 사람이 있으면 자리를 비워 주세요.
            </p>
          ) : null}
          {error && !draft ? (
            <p className="error-box" role="alert">
              {error}
            </p>
          ) : null}
        </section>

        {!isHost ? (
          <p className="login-line">
            이 약속을 만드셨나요?{" "}
            <button
              className="link-button"
              type="button"
              onClick={() =>
                signInWithKakao(`/polls/${poll.id}/results`).catch(() =>
                  setError("로그인을 시작하지 못했습니다."),
                )
              }
            >
              카카오 로그인
            </button>
          </p>
        ) : null}
      </div>
    </main>
  );
}
