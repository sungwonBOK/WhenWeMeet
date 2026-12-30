"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { AvailabilityGrid } from "@/components/AvailabilityGrid";
import { CreatePollPrompt } from "@/components/CreatePollPrompt";
import { ShareLink } from "@/components/ShareLink";
import { SiteHeader } from "@/components/SiteHeader";
import { StatusScreen } from "@/components/StatusScreen";
import {
  fromPaintMap,
  getPollHours,
  toPaintMap,
  type PaintMap,
} from "@/lib/availability";
import { MAX_NAME_LENGTH } from "@/lib/constants";
import { formatKoreanDate, formatKstRange } from "@/lib/dates";
import {
  claimSlot,
  leaveSlot,
  PollRequestError,
  submitAvailability,
} from "@/lib/pollStore";
import { loadValue, storeValue } from "@/lib/sessionDraft";
import { usePollView } from "@/lib/usePollView";
import type { SlotChoice } from "@/types/poll";

const CLAIM_ERROR_TEXT: Record<string, string> = {
  slot_taken: "방금 다른 분이 이 이름을 골랐습니다. 다시 확인해 주세요.",
  name_required: "이름을 입력해 주세요.",
  name_taken:
    "이미 있는 이름입니다. 위 목록에서 고르거나, 다른 사람이면 '민수B'처럼 구분해 주세요.",
};

const OTHER = "other";

export function VotePanel({ pollId }: { pollId: string }) {
  const { view, setView, state, reload } = usePollView(pollId);
  const [picked, setPicked] = useState<string>();
  const [name, setName] = useState("");
  const [paint, setPaint] = useState<PaintMap>({});
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState<string>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shouldFocusHeading = useRef(false);
  const poll = view?.poll;
  const myId = view?.viewer.participantId;
  const me = poll?.participants.find((item) => item.id === myId);

  const draftKey = `wwm:paint:${pollId}:${myId}`;

  // 칠하던 중에는 새로 불러온 내용으로 덮어쓰지 않는다. 제출하지 않고
  // 나갔다 온 내용이 있으면 이어서 칠하게 한다.
  useEffect(() => {
    if (!poll || !myId || isDirty) return;

    const unsent = loadValue<PaintMap>("session", draftKey);
    setPaint(unsent ?? toPaintMap(poll, myId));
    if (unsent) setIsDirty(true);
  }, [poll, myId, isDirty, draftKey]);

  // 이름을 고르고 나면 새로 나온 표의 제목으로 초점을 옮긴다.
  useEffect(() => {
    if (!myId || !shouldFocusHeading.current) return;
    shouldFocusHeading.current = false;
    headingRef.current?.focus();
  });

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  if (!poll || state !== "ready") {
    return (
      <StatusScreen
        state={state === "ready" ? "missing" : state}
        onRetry={reload}
      />
    );
  }

  const hasTime = Boolean(poll.timeRange);
  const emptySlot = poll.participants.find(
    (item) => item.source === "empty_slot",
  );
  const namedSlots = poll.participants.filter(
    (item) => item.source !== "empty_slot",
  );
  const openSlots = namedSlots.filter((item) => item.claimStatus === "unclaimed");
  const isOther = picked === OTHER || openSlots.length === 0;
  const pickedSlot = openSlots.find((item) => item.id === picked);
  const isHost = view.viewer.isHost;
  const isDone = Boolean(me) && (isSaved || (Boolean(me?.submittedAt) && !isDirty));

  async function handleClaim() {
    const choice: SlotChoice = !isOther
      ? { mode: "existing", slotId: picked }
      : emptySlot
        ? { mode: "empty", slotId: emptySlot.id, name }
        : { mode: "new", name };

    setError(undefined);
    setIsSaving(true);
    try {
      setView(await claimSlot(pollId, choice));
      setPaint({});
      setIsSaved(false);
      shouldFocusHeading.current = true;
    } catch (caught) {
      const code = caught instanceof PollRequestError ? caught.code : "";
      setError(
        CLAIM_ERROR_TEXT[code] ?? "들어가지 못했습니다. 다시 시도해 주세요.",
      );
      if (code === "slot_taken") setPicked(undefined);
      // 응답만 끊기고 자리는 잡혔을 수 있으므로 다시 확인한다.
      if (code !== "name_taken" && code !== "name_required") await reload();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleLeave() {
    const lost = me?.submittedAt
      ? "제출한 응답"
      : Object.keys(paint).length > 0
        ? "칠한 내용"
        : undefined;
    if (lost && !window.confirm(`${lost}이 지워집니다. 이름을 다시 고를까요?`)) {
      return;
    }

    setError(undefined);
    setIsSaving(true);
    try {
      const next = await leaveSlot(pollId);
      storeValue("session", draftKey, undefined);
      setPaint({});
      setIsDirty(false);
      setIsSaved(false);
      setPicked(undefined);
      setName("");
      setView(next);
      window.scrollTo({ top: 0 });
    } catch (caught) {
      // 이미 비워진 자리라면 새로 불러오면 이름 고르기가 나온다.
      if (!(caught instanceof PollRequestError && caught.status === 403)) {
        setError("이름을 바꾸지 못했습니다. 다시 눌러 주세요.");
      }
      await reload();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSubmit() {
    if (
      Object.keys(paint).length === 0 &&
      !window.confirm(
        `칠한 ${hasTime ? "시간이" : "날짜가"} 없습니다. 모두 불가로 제출할까요?`,
      )
    ) {
      return;
    }

    setError(undefined);
    setIsSaving(true);
    try {
      const next = await submitAvailability(pollId, fromPaintMap(paint));
      storeValue("session", draftKey, undefined);
      setIsDirty(false);
      setIsSaved(true);
      setView(next);
    } catch (caught) {
      if (caught instanceof PollRequestError && caught.status === 403) {
        storeValue("session", draftKey, undefined);
        setIsDirty(false);
        setError("이 자리가 비워졌습니다. 이름을 다시 고른 뒤 칠해 주세요.");
        await reload();
      } else {
        setError("저장하지 못했습니다. 칠한 내용은 그대로 있으니 다시 눌러 주세요.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  function confirmLeave(event: MouseEvent) {
    if (
      isDirty &&
      !window.confirm("아직 제출하지 않았습니다. 제출하지 않고 나갈까요?")
    ) {
      event.preventDefault();
    }
  }

  return (
    <main className="shell">
      <SiteHeader onNavigate={confirmLeave} />
      <header className="topbar">
        <h1>{poll.title}</h1>
        <Link
          className="button secondary"
          href={`/polls/${poll.id}/results`}
          onClick={confirmLeave}
        >
          결과 보기
        </Link>
      </header>

      <div className="stack">
        {poll.status === "confirmed" &&
        poll.confirmedStartsAt &&
        poll.confirmedEndsAt ? (
          <section className="panel highlight">
            <h2>일정이 확정되었습니다</h2>
            <p className="big">
              {hasTime
                ? formatKstRange(poll.confirmedStartsAt, poll.confirmedEndsAt)
                : formatKoreanDate(poll.confirmedStartsAt.slice(0, 10))}
            </p>
            {!me?.submittedAt ? (
              <p className="muted">
                아직 답하지 않았다면, 이 {hasTime ? "시간에" : "날짜에"} 올 수
                있는지만 칠해도 됩니다.
              </p>
            ) : null}
          </section>
        ) : null}

        {view.viewer.isHost && poll.status !== "confirmed" ? (
          <ShareLink
            title={poll.title}
            url={`${window.location.origin}/polls/${poll.id}`}
          />
        ) : null}

        {!me ? (
          <section className="panel">
            <h2>누구신가요?</h2>
            <p className="muted">
              {openSlots.length > 0
                ? "내 이름을 고르고 시작하기를 눌러 주세요."
                : "이름을 적고 시작하기를 눌러 주세요."}
            </p>

            <div className="slot-grid">
              {namedSlots.map((slot) => (
                <button
                  aria-pressed={picked === slot.id}
                  className="slot-button"
                  disabled={slot.claimStatus === "claimed"}
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    setPicked(slot.id);
                    setError(undefined);
                  }}
                >
                  {slot.name}
                  {slot.claimStatus === "claimed" ? <small>참여 중</small> : null}
                </button>
              ))}
              {openSlots.length > 0 ? (
                <button
                  aria-pressed={picked === OTHER}
                  className="slot-button"
                  type="button"
                  onClick={() => {
                    setPicked(OTHER);
                    setError(undefined);
                  }}
                >
                  제 이름이 없어요
                </button>
              ) : null}
            </div>

            <form
              className="form-grid"
              onSubmit={(event) => {
                event.preventDefault();
                void handleClaim();
              }}
            >
              {isOther ? (
                <div className="field">
                  <label htmlFor="name">내 이름</label>
                  <input
                    autoComplete="off"
                    autoFocus={picked === OTHER}
                    id="name"
                    maxLength={MAX_NAME_LENGTH}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
              ) : null}
              {error ? (
                <p className="error-box" role="alert">
                  {error}
                </p>
              ) : null}
              <button
                className="button full"
                disabled={isSaving || (isOther ? !name.trim() : !pickedSlot)}
                type="submit"
              >
                {isSaving
                  ? "들어가는 중"
                  : isOther
                    ? "이 이름으로 시작하기"
                    : pickedSlot
                      ? `${pickedSlot.name}님으로 시작하기`
                      : "이름을 골라 주세요"}
              </button>
            </form>
            {openSlots.length < namedSlots.length ? (
              <p className="hint">
                내 이름이 이미 &lsquo;참여 중&rsquo;인가요? 전에 답한 적이 있다면 그때
                쓴 앱이나 브라우저에서 링크를 열어 주세요. 아니면 모임장에게 자리를
                비워 달라고 해 주세요.
              </p>
            ) : null}
          </section>
        ) : (
          <section className="panel">
            <h2 ref={headingRef} tabIndex={-1}>
              {me.submittedAt
                ? `${me.name}님의 응답입니다`
                : `${me.name}님, 되는 ${hasTime ? "시간을" : "날짜를"} 칠해 주세요`}
            </h2>
            <button
              className="link-button quiet not-me"
              disabled={isSaving}
              type="button"
              onClick={handleLeave}
            >
              {me.name}님이 아닌가요? 이름 다시 고르기
            </button>
            <p className="muted">
              {me.submittedAt ? "바뀐 일정이 있으면 다시 칠하고 제출하세요. " : ""}
              {hasTime
                ? "칸을 누르거나 쭉 끌어서 칠합니다. 날짜를 누르면 하루가 한 번에 칠해집니다."
                : "되는 날짜를 누르세요."}
              {hasTime && getPollHours(poll).length > 8
                ? " 화면을 내리려면 왼쪽 시간 글자를 잡고 미세요."
                : ""}
            </p>
            <AvailabilityGrid
              dates={poll.dates}
              disabled={isSaving}
              hours={getPollHours(poll)}
              showHours={hasTime}
              value={paint}
              onChange={(next) => {
                setPaint(next);
                storeValue("session", draftKey, next);
                setIsDirty(true);
                setIsSaved(false);
              }}
            />

            <div className="submit-bar">
              {error ? (
                <p className="error-box" role="alert">
                  {error}
                </p>
              ) : null}
              {isDone ? (
                <>
                  <p className="saved" role="status">
                    {!isSaved
                      ? "제출한 상태입니다."
                      : Object.keys(paint).length > 0
                        ? "제출했습니다. 고맙습니다!"
                        : "모두 불가로 제출했습니다. 고맙습니다!"}
                  </p>
                  <p className="hint">
                    이 휴대폰에서 언제든 고칠 수 있습니다.
                  </p>
                  <div className="button-row">
                    <Link className="button" href={`/polls/${poll.id}/results`}>
                      모두의 결과 보기
                    </Link>
                    {!isHost ? (
                      <Link className="button secondary" href="/polls/new">
                        나도 약속 만들기
                      </Link>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  <p className="hint">
                    칠하지 않은 {hasTime ? "시간은" : "날짜는"} 불가로 처리됩니다.
                  </p>
                  <button
                    className="button full"
                    disabled={isSaving}
                    type="button"
                    onClick={handleSubmit}
                  >
                    {isSaving
                      ? "제출하는 중"
                      : me.submittedAt
                        ? "수정한 내용 제출"
                        : "제출하기"}
                  </button>
                </>
              )}
            </div>
          </section>
        )}
        {isHost ? (
          <p className="login-line">
            <Link className="link-button" href="/" onClick={confirmLeave}>
              내 약속 목록
            </Link>
          </p>
        ) : isDone ? null : poll.status === "confirmed" && !me ? (
          <CreatePollPrompt />
        ) : (
          <p className="login-line">
            <Link
              className="link-button"
              href="/polls/new"
              onClick={confirmLeave}
            >
              나도 약속 만들기
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
