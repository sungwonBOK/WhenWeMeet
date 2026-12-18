"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AvailabilityGrid } from "@/components/AvailabilityGrid";
import { ShareLink } from "@/components/ShareLink";
import { StatusScreen } from "@/components/StatusScreen";
import {
  fromPaintMap,
  getPollHours,
  toPaintMap,
  type PaintMap,
} from "@/lib/availability";
import { MAX_NAME_LENGTH } from "@/lib/constants";
import { formatKoreanDate, formatKstDateTime } from "@/lib/dates";
import { clearParticipantToken } from "@/lib/participantTokenStore";
import {
  claimSlot,
  PollRequestError,
  submitAvailability,
} from "@/lib/pollStore";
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
  const poll = view?.poll;
  const myId = view?.viewer.participantId;
  const me = poll?.participants.find((item) => item.id === myId);

  // 칠하던 중에는 새로 불러온 내용으로 덮어쓰지 않는다.
  useEffect(() => {
    if (poll && myId && !isDirty) setPaint(toPaintMap(poll, myId));
  }, [poll, myId, isDirty]);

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

  const emptySlot = poll.participants.find(
    (item) => item.source === "empty_slot",
  );
  const namedSlots = poll.participants.filter(
    (item) => item.source !== "empty_slot",
  );
  const openSlots = namedSlots.filter((item) => item.claimStatus === "unclaimed");
  const isOther = picked === OTHER || openSlots.length === 0;
  const pickedSlot = openSlots.find((item) => item.id === picked);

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
      window.scrollTo({ top: 0 });
    } catch (caught) {
      const code = caught instanceof PollRequestError ? caught.code : "";
      setError(
        CLAIM_ERROR_TEXT[code] ?? "들어가지 못했습니다. 다시 시도해 주세요.",
      );
      if (code === "slot_taken") {
        setPicked(undefined);
        await reload();
      }
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSubmit() {
    if (
      Object.keys(paint).length === 0 &&
      !window.confirm("칠한 시간이 없습니다. 모두 불가로 제출할까요?")
    ) {
      return;
    }

    setError(undefined);
    setIsSaving(true);
    try {
      const next = await submitAvailability(pollId, fromPaintMap(paint));
      setIsDirty(false);
      setIsSaved(true);
      setView(next);
    } catch (caught) {
      if (caught instanceof PollRequestError && caught.status === 403) {
        clearParticipantToken(pollId);
        setIsDirty(false);
        setError(
          "모임장이 이 자리를 비웠습니다. 이름을 다시 고른 뒤 칠해 주세요.",
        );
        await reload();
      } else {
        setError("저장하지 못했습니다. 칠한 내용은 그대로 있으니 다시 눌러 주세요.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  const hasTime = Boolean(poll.timeRange);

  return (
    <main className="shell">
      <header className="topbar">
        <h1>{poll.title}</h1>
        <Link className="button secondary" href={`/polls/${poll.id}/results`}>
          결과 보기
        </Link>
      </header>

      <div className="stack">
        {poll.status === "confirmed" && poll.confirmedStartsAt ? (
          <section className="panel highlight">
            <h2>일정이 확정되었습니다</h2>
            <p className="big">
              {hasTime
                ? formatKstDateTime(poll.confirmedStartsAt)
                : formatKoreanDate(poll.confirmedStartsAt.slice(0, 10))}
            </p>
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
                ? "이름을 고르면 바로 답할 수 있습니다."
                : "이름을 적으면 바로 답할 수 있습니다."}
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
                      ? `${pickedSlot.name}(으)로 시작하기`
                      : "이름을 골라 주세요"}
              </button>
            </form>
            {openSlots.length < namedSlots.length ? (
              <p className="hint">
                내 이름이 이미 &lsquo;참여 중&rsquo;인가요? 휴대폰을 바꿨거나 다른
                분이 잘못 고른 경우입니다. 모임장에게 자리를 비워 달라고 해 주세요.
              </p>
            ) : null}
          </section>
        ) : (
          <section className="panel">
            <h2>{me.name}님, 되는 {hasTime ? "시간을" : "날짜를"} 칠해 주세요</h2>
            <p className="muted">
              {hasTime
                ? "칸을 누르거나 쭉 끌어서 칠합니다. 날짜를 누르면 하루가 한 번에 칠해집니다."
                : "되는 날짜를 누르세요."}
            </p>
            <AvailabilityGrid
              dates={poll.dates}
              disabled={isSaving}
              hours={getPollHours(poll)}
              showHours={hasTime}
              value={paint}
              onChange={(next) => {
                setPaint(next);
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
              {isSaved ? (
                <>
                  <p className="saved" role="status">
                    저장했습니다. 이 휴대폰에서 언제든 고칠 수 있습니다.
                  </p>
                  <Link className="button full" href={`/polls/${poll.id}/results`}>
                    모두의 결과 보기
                  </Link>
                </>
              ) : (
                <>
                  <p className="hint">
                    칠하지 않은 {hasTime ? "시간은" : "날짜는"} 불가로 처리됩니다.
                  </p>
                  <button
                    className="button full"
                    disabled={isSaving || (Boolean(me.submittedAt) && !isDirty)}
                    type="button"
                    onClick={handleSubmit}
                  >
                    {isSaving
                      ? "저장하는 중"
                      : !me.submittedAt
                        ? "제출하기"
                        : isDirty
                          ? "수정한 내용 저장"
                          : "제출 완료"}
                  </button>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
