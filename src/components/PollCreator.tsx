"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DatePicker } from "@/components/DatePicker";
import { goToKakaoLogin, isLoggedIn as checkLogin } from "@/lib/authStore";
import { MAX_MONTHS_AHEAD, MAX_POLL_DATES } from "@/lib/constants";
import { addMonths, todayInKst } from "@/lib/dates";
import {
  MAX_TITLE_LENGTH,
  parseParticipantNames,
  POLL_INPUT_ERROR_TEXT,
  splitSpacedNames,
  validateCreatePollInput,
  type PollInputError,
} from "@/lib/pollInput";
import { createPoll, PollRequestError } from "@/lib/pollStore";

const DRAFT_KEY = "wwm:poll-draft";
/** 로그인하고 돌아오면 이어서 만들라는 표시. */
const RESUME_KEY = "wwm:create-after-login";

interface Draft {
  title: string;
  namesText: string;
  expectedCount: string;
  dates: string[];
  useTime: boolean;
  startHour: number;
  endHour: number;
}

const EMPTY_DRAFT: Draft = {
  title: "",
  namesText: "",
  expectedCount: "",
  dates: [],
  useTime: true,
  startHour: 18,
  endHour: 23,
};

/** 로그인하러 다녀와도 쓰던 내용이 남도록 보관한다. */
function loadDraft(today: string): Draft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "{}");
    const draft: Draft = { ...EMPTY_DRAFT, ...saved };
    return { ...draft, dates: draft.dates.filter((date) => date >= today) };
  } catch {
    return EMPTY_DRAFT;
  }
}

function storeDraft(draft: Draft | undefined) {
  try {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // 저장이 막힌 브라우저에서는 보관하지 않는다.
  }
}

function takeResumeFlag(): boolean {
  try {
    const flag = sessionStorage.getItem(RESUME_KEY);
    sessionStorage.removeItem(RESUME_KEY);
    return flag === "1";
  } catch {
    return false;
  }
}

export function PollCreator() {
  const router = useRouter();
  const [today] = useState(() => todayInKst());
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>();
  const [errors, setErrors] = useState<PollInputError[]>([]);
  const [failure, setFailure] = useState<string>();
  const [isCreating, setIsCreating] = useState(false);
  const [shouldResume, setShouldResume] = useState(false);
  const names = useMemo(
    () => parseParticipantNames(draft.namesText),
    [draft.namesText],
  );
  const wasSplitBySpace = draft.namesText
    .split(/[\n,]/)
    .some((piece) => splitSpacedNames(piece).length > 1);
  const spacedNames = names.filter((name) => name.includes(" "));

  useEffect(() => {
    setDraft(loadDraft(today));
    checkLogin()
      .then((loggedIn) => {
        setIsLoggedIn(loggedIn);
        // 로그인을 취소하고 돌아온 경우에도 표시는 지운다.
        if (takeResumeFlag() && loggedIn) setShouldResume(true);
      })
      .catch(() => setIsLoggedIn(false));
  }, [today]);

  // 로그인 화면에서 뒤로 가기로 돌아오면 버튼을 다시 쓸 수 있게 한다.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      takeResumeFlag();
      setIsCreating(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // 첫 번째 오류가 있는 곳으로 데려간다.
  useEffect(() => {
    if (errors.length === 0) return;
    document
      .querySelector("[data-error]")
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [errors]);

  useEffect(() => {
    if (!shouldResume) return;
    setShouldResume(false);
    void handleCreate();
  });

  function update(change: Partial<Draft>) {
    const next = { ...draft, ...change };
    setDraft(next);
    storeDraft(next);
    setErrors([]);
  }

  async function handleCreate() {
    if (isCreating) return;

    const { title, expectedCount, dates, useTime, startHour, endHour } = draft;
    const validation = validateCreatePollInput(
      {
        title,
        expectedCount:
          expectedCount.trim() === ""
            ? Math.max(names.length, 1)
            : Number(expectedCount.replace(/[명\s]/g, "")),
        participantNames: names,
        dates,
        timeRange: useTime ? { startHour, endHour } : undefined,
      },
      today,
    );
    setFailure(undefined);
    setErrors(validation.ok ? [] : validation.errors);
    if (!validation.ok) return;

    setIsCreating(true);
    try {
      if (!isLoggedIn) {
        sessionStorage.setItem(RESUME_KEY, "1");
        goToKakaoLogin("/polls/new");
        return;
      }
      const poll = await createPoll(validation.value);
      storeDraft(undefined);
      router.push(`/polls/${poll.id}`);
    } catch (error) {
      setIsCreating(false);
      if (error instanceof PollRequestError && error.status === 401) {
        setIsLoggedIn(false);
        setFailure("로그인이 풀렸습니다. 다시 로그인하면 쓰던 내용이 그대로 있습니다.");
      } else if (error instanceof PollRequestError && error.details.length > 0) {
        setErrors(error.details as PollInputError[]);
      } else {
        setFailure("만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    }
  }

  const errorFor = (...codes: PollInputError[]) =>
    errors
      .filter((error) => codes.includes(error))
      .map((error) => (
        <p className="hint error" data-error key={error} role="alert">
          {POLL_INPUT_ERROR_TEXT[error]}
        </p>
      ));
  const typedCount = parseInt(draft.expectedCount, 10);

  const hourOptions = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => (
      <option key={from + i} value={from + i}>
        {from + i}시
      </option>
    ));

  return (
    <section className="panel">
      <h1>새 약속 만들기</h1>

      <form
        className="form-grid"
        onSubmit={(event) => {
          event.preventDefault();
          void handleCreate();
        }}
      >
        <div className="field">
          <label htmlFor="title">약속 이름</label>
          <input
            id="title"
            maxLength={MAX_TITLE_LENGTH}
            placeholder="예: 동아리 송년회"
            value={draft.title}
            onChange={(event) => update({ title: event.target.value })}
          />
          {errorFor("title_required")}
        </div>

        <div className="field">
          <span className="field-label">날짜 후보</span>
          <DatePicker
            limit={MAX_POLL_DATES}
            max={addMonths(today, MAX_MONTHS_AHEAD)}
            min={today}
            value={draft.dates}
            onChange={(dates) => update({ dates })}
          />
          {errorFor(
            "dates_required",
            "too_many_dates",
            "date_invalid",
            "date_out_of_range",
          )}
        </div>

        <div className="field">
          <label className="check">
            <input
              checked={draft.useTime}
              type="checkbox"
              onChange={(event) => update({ useTime: event.target.checked })}
            />
            시간까지 조율하기
          </label>
          {draft.useTime ? (
            <div className="time-range">
              <select
                aria-label="시작 시간"
                value={draft.startHour}
                onChange={(event) =>
                  update({ startHour: Number(event.target.value) })
                }
              >
                {hourOptions(0, 23)}
              </select>
              <span>부터</span>
              <select
                aria-label="종료 시간"
                value={draft.endHour}
                onChange={(event) =>
                  update({ endHour: Number(event.target.value) })
                }
              >
                {hourOptions(1, 24)}
              </select>
              <span>까지</span>
            </div>
          ) : (
            <p className="hint">되는 날짜만 물어봅니다.</p>
          )}
          {errorFor("time_range_invalid")}
        </div>

        <div className="field">
          <label htmlFor="names">참여자 이름</label>
          <textarea
            id="names"
            placeholder={"민수, 지영, 현우\n나도 참석하면 내 이름도 넣어 주세요"}
            rows={3}
            value={draft.namesText}
            onChange={(event) => update({ namesText: event.target.value })}
          />
          <p className="hint">
            {names.length > 0
              ? `${names.length}명: ${names.join(", ")}`
              : "쉼표, 줄바꿈, 띄어쓰기로 구분합니다. 이름을 넣어 두면 누가 아직 답하지 않았는지 알 수 있습니다."}
          </p>
          {wasSplitBySpace ? (
            <p className="hint">
              띄어쓰기로도 나눴습니다. 한 사람 이름이면 붙여 써 주세요.
            </p>
          ) : null}
          {spacedNames.length > 0 ? (
            <p className="hint">
              한 사람으로 본 이름: {spacedNames.join(", ")}. 여러 명이면 쉼표를
              넣어 주세요.
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="count">전체 인원 (선택)</label>
          <input
            id="count"
            inputMode="numeric"
            placeholder={names.length > 0 ? `${names.length}` : "예: 8"}
            value={draft.expectedCount}
            onChange={(event) => update({ expectedCount: event.target.value })}
          />
          <p className="hint">
            {typedCount < names.length
              ? `이름이 ${names.length}명이라 ${names.length}명으로 만듭니다.`
              : "이름을 다 모르면 전체 인원만 적어도 됩니다."}
          </p>
          {errorFor("expected_count_invalid")}
        </div>

        {failure ? (
          <p className="error-box" role="alert">
            {failure}
          </p>
        ) : null}

        <button className="button full" disabled={isCreating} type="submit">
          {isCreating
            ? "잠시만요"
            : isLoggedIn === false
              ? "카카오 로그인하고 만들기"
              : "약속 만들기"}
        </button>
        {isLoggedIn === false ? (
          <p className="hint">
            로그인은 만드는 사람만 합니다. 쓰던 내용은 그대로 남습니다.
          </p>
        ) : null}
      </form>
    </section>
  );
}
