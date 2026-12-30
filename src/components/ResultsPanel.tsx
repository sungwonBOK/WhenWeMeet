"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CreatePollPrompt } from "@/components/CreatePollPrompt";
import { EditableMessage } from "@/components/EditableMessage";
import { HeatmapGrid, nameList } from "@/components/HeatmapGrid";
import { ShareLink } from "@/components/ShareLink";
import { SiteHeader } from "@/components/SiteHeader";
import { StatusScreen } from "@/components/StatusScreen";
import { goToKakaoLogin } from "@/lib/authStore";
import { getPollHours } from "@/lib/availability";
import {
  listAttendees,
  recommendBlocks,
  summarizeCells,
  type RecommendedBlock,
} from "@/lib/blocks";
import { toConfirmRange, type ConfirmDraft } from "@/lib/confirmRange";
import { formatKoreanDate, formatKstRange } from "@/lib/dates";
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
import { loadValue, storeValue } from "@/lib/sessionDraft";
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
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string>();
  const [showOptions, setShowOptions] = useState(false);
  const [place, setPlace] = useState("");
  const triggerRef = useRef<HTMLElement | null>(null);
  const confirmRef = useRef<HTMLElement>(null);
  const placeKey = `wwm:place:${pollId}`;

  useEffect(() => {
    setPlace(loadValue<string>("local", placeKey) ?? "");
  }, [placeKey]);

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

  // 답을 마쳤거나 일정이 정해져 더 할 일이 없는 참여자에게만 권한다.
  const isDone =
    !isHost &&
    (isConfirmed ||
      poll.participants.some(
        (item) => item.id === participantId && item.submittedAt,
      ));

  const attendees =
    confirmedStartsAt && confirmedEndsAt
      ? listAttendees(poll, confirmedStartsAt, confirmedEndsAt)
      : undefined;
  const range = draft && toConfirmRange(draft, hasTime);
  const preview = range && listAttendees(poll, range.startsAt, range.endsAt);
  const lengthOptions = [1, 2, 3, 4].filter((value) => value <= hours.length);

  function openConfirm(block: RecommendedBlock | undefined = blocks[0]) {
    if (!poll) return;
    triggerRef.current = document.activeElement as HTMLElement | null;
    setError(undefined);
    // 화면을 켜 둔 사이 들어온 응답까지 보고 정하게 한다.
    void reload();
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
      () => {
        confirmRef.current?.scrollIntoView({ block: "center" });
        confirmRef.current?.focus({ preventScroll: true });
      },
      0,
    );
  }

  function closeConfirm() {
    setDraft(undefined);
    setError(undefined);
    triggerRef.current?.focus();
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
    if (!range) return;
    if (await run(() => confirmPoll(pollId, range.startsAt, range.endsAt))) {
      setDraft(undefined);
      setShowOptions(false);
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
      <SiteHeader />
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
                ? formatKstRange(confirmedStartsAt, confirmedEndsAt)
                : formatKoreanDate(confirmedStartsAt.slice(0, 10))}
            </p>
            {isHost && attendees ? (
              <>
                <div className="field">
                  <label htmlFor="place">장소 (선택)</label>
                  <input
                    id="place"
                    maxLength={60}
                    placeholder="예: 강남역 2번 출구"
                    value={place}
                    onChange={(event) => {
                      setPlace(event.target.value);
                      storeValue("local", placeKey, event.target.value);
                    }}
                  />
                </div>
                <EditableMessage
                  autoText={buildConfirmNotice({
                    title: poll.title,
                    startsAt: confirmedStartsAt,
                    endsAt: confirmedEndsAt,
                    hasTime,
                    location: place,
                    attendeeNames: attendees.available.map((item) => item.name),
                    maybeNames: attendees.maybe.map((item) => item.name),
                    missing,
                    url,
                  })}
                  copyLabel="공지문 복사"
                  id="notice"
                  label="단톡방에 올릴 공지문"
                />
              </>
            ) : null}
          </section>
        ) : null}

        {isConfirmed && isHost && !showOptions ? (
          <button
            className="button secondary full"
            type="button"
            onClick={() => setShowOptions(true)}
          >
            일정 바꾸기
          </button>
        ) : null}

        {!isConfirmed || showOptions ? (
          <section className="panel">
            <div className="section-title">
              <h2>추천 {hasTime ? "시간" : "날짜"}</h2>
              <span className="muted">
                {poll.participants.length}명 중 {respondents.length}명 응답
              </span>
            </div>
            <button
              className="link-button refresh"
              disabled={isRefreshing}
              type="button"
              onClick={async () => {
                setIsRefreshing(true);
                await reload();
                setIsRefreshing(false);
              }}
            >
              {isRefreshing ? "불러오는 중" : "새 응답 불러오기"}
            </button>

            {hasTime && respondents.length > 0 && hours.length > 1 ? (
              <div className="length-row" role="group" aria-label="모임 길이">
                <span>몇 시간 모이나요?</span>
                <div>
                  {lengthOptions.map((value) => (
                    <button
                      aria-pressed={minHours === value}
                      key={value}
                      type="button"
                      onClick={() => setMinHours(value)}
                    >
                      {value}시간+
                    </button>
                  ))}
                </div>
              </div>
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
                  : `지금까지 답한 사람은 되는 ${hasTime ? "시간이" : "날짜가"} 없다고 했습니다.`}
              </p>
            ) : null}

            {requiresHostChoice ? (
              <p className="hint">
                조건이 똑같은 후보가 여럿입니다.{" "}
                {isHost ? "하나를 골라 주세요." : "모임장이 고를 예정입니다."}
              </p>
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
                    {formatBlockTag(block, missing.length > 0)}
                    {block.maybe.length
                      ? ` · 애매 ${block.maybe.map((item) => item.name).join(", ")}`
                      : ""}
                  </span>
                  <span className="muted">
                    답한 {respondents.length}명 중 {formatExpectedAttendance(block)}{" "}
                    참석 예상
                    {missing.length ? (
                        <span className="nowrap"> · 미응답 {missing.length}명</span>
                      ) : null}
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
                {hasTime ? "시간" : "날짜"} 직접 정하기
              </button>
            ) : null}
          </section>
        ) : null}

        {isHost && draft ? (
          <section className="panel highlight" ref={confirmRef} tabIndex={-1}>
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
              {preview ? (
                <div className="cell-summary" aria-live="polite">
                  {hasTime ? (
                    <strong>{formatKstRange(range.startsAt, range.endsAt)}</strong>
                  ) : null}
                  <span>가능: {nameList(preview.available)}</span>
                  <span>애매: {nameList(preview.maybe)}</span>
                  <span>불가: {nameList(preview.unavailable)}</span>
                  {!preview.isFullyAsked ? (
                    <span className="block-tag partial">
                      모두에게 물어보지 않은 시간이 섞여 있습니다.
                    </span>
                  ) : null}
                </div>
              ) : (
                <p className="error-box" role="alert">
                  종료 시각은 시작 시각보다 늦어야 합니다.
                </p>
              )}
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
                disabled={isBusy || !range}
                type="button"
                onClick={handleConfirm}
              >
                {isBusy ? "확정하는 중" : "확정하기"}
              </button>
              <button
                className="button secondary full"
                disabled={isBusy}
                type="button"
                onClick={closeConfirm}
              >
                취소
              </button>
            </div>
          </section>
        ) : null}

        {isHost && !isConfirmed && respondents.length === 0 ? (
          <ShareLink title={poll.title} url={url} />
        ) : null}

        {missing.length > 0 && respondents.length > 0 && !isConfirmed ? (
          <section className="panel">
            <h2>아직 답하지 않은 사람</h2>
            <p>{describeMissing(missing)}</p>
            {isHost ? (
              <EditableMessage
                copyLabel="부탁 문구 복사"
                id="reminder"
                autoText={buildReminderMessage({
                  title: poll.title,
                  missing,
                  url,
                  hasTime,
                })}
                label="단톡방에 올릴 문구 (고쳐서 보낼 수 있습니다)"
              />
            ) : null}
          </section>
        ) : null}

        {isDone ? <CreatePollPrompt /> : null}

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
                    className="link-button quiet"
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

        {isHost ? (
          <p className="login-line">
            <Link className="link-button" href="/">
              내 약속 목록
            </Link>
          </p>
        ) : !isDone ? (
          <p className="login-line">
            <Link className="link-button" href="/polls/new">
              나도 약속 만들기
            </Link>
          </p>
        ) : null}
        {!isHost ? (
          <p className="login-line">
            이 약속을 만드셨나요?{" "}
            <button
              className="link-button"
              type="button"
              onClick={() => goToKakaoLogin(`/polls/${poll.id}/results`)}
            >
              카카오 로그인
            </button>
          </p>
        ) : null}
      </div>
    </main>
  );
}
