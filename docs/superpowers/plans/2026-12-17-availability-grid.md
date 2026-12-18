# 표 방식 가능 시간 조율 — 1단계 구현 계획

> **진행 상황 (2026-12-19):** Task 1~23 구현 완료. Supabase는 Neon(Postgres)과 카카오 직접 로그인으로 바꿨으므로, 아래의 Supabase 관련 내용(Task 13~15, 24)은 [배포 안내](../../deploy.md)가 대신한다. 남은 일은 실제 DB에 표 만들기, 배포(Task 24), 실기기 확인(Task 25)이다. 아래 코드는 계획 당시의 것이며 저장소의 코드가 기준이다.

> 근거 문서: `docs/prd.md` (1단계, 실험 전 범위). 작업은 위에서부터 한 번에 하나씩 진행하고, 마일스톤마다 코드 리뷰를 합니다. 각 단계는 체크박스(`- [ ]`)로 추적합니다.

**Goal:** 후보 투표 방식을 "날짜 × 시간 표를 칠하는" 방식으로 바꾸고, 참여자 로그인을 없애고, 미응답자 독촉까지 갖춘 상태로 배포해 실제 모임 3곳에서 실험할 수 있게 한다.

**Architecture:** 규칙은 전부 화면·저장소와 분리된 순수 함수(`src/lib/*.ts`)에 두고 단위 테스트로 검증한다. 서버는 기존처럼 "약속 전체를 읽고 → 순수 함수로 바꾸고 → 통째로 저장"하되, 버전 번호를 비교해 동시 저장 충돌을 감지하고 재시도한다. 모임장은 카카오 로그인 토큰으로, 참여자는 자리 선택 시 발급되는 기기 토큰으로 서버에서 확인한다.

**Tech stack:** Next.js 16 (App Router) · React 19 · TypeScript 6 · Supabase(PostgreSQL + Auth) · Vitest(신규) · 전역 CSS

**Out of scope:** 후보 날짜 8개 이상용 달력 화면, "같은 요일에 모두 적용", 빠른 날짜 선택, 정렬 전환, 투표 마감, 참여자 본인의 자리 해제, 30분 단위, 필참 지정, 카카오톡 직접 발송, 캘린더 연동. (`docs/prd.md`의 Out of Scope와 동일)

---

## 시작 전에 알아둘 것

### 현재 코드에서 발견한 문제 (PRD에 없지만 이 계획에서 함께 고침)

| 문제 | 현재 상태 | 이 계획의 처리 |
|---|---|---|
| 동시 제출 시 응답 유실 | `app_save_poll`이 약속 전체를 지우고 다시 넣음. 두 명이 동시에 제출하면 나중 저장이 앞의 것을 덮어씀 | 버전 번호 비교 + 재시도 (Task 13, 14) |
| 모임장 확인 없음 | `event_polls`에 모임장 정보가 없고, API가 요청 본문의 `userId`를 그대로 믿음. 확정은 누구나 가능 | `host_user_id` 저장, 서버에서 로그인 토큰 검증 (Task 13, 14) |
| 전체 목록·전체 삭제 API 공개 | `GET /api/polls`는 모든 약속을, `DELETE /api/polls`는 전부 삭제 | 목록은 본인 약속만, 삭제 API 제거 (Task 14) |
| `npm run lint` 동작 안 함 | Next.js 16에서 `next lint` 제거됨, ESLint 설정 파일도 없음 | `typecheck` 스크립트로 대체 (Task 1) |

### 새 파일과 옛 파일

빌드가 매 작업 후에도 통과하도록, 새 규칙은 **새 파일 이름**으로 만들고 Task 15에서 한 번에 갈아 끼운 뒤 옛 파일을 지웁니다.

| 새 파일 | 역할 | 대체되는 옛 파일 |
|---|---|---|
| `src/types/poll.ts` | 타입 | `src/types/domain.ts` |
| `src/lib/constants.ts` | 조정 가능한 상수 | — |
| `src/lib/dates.ts` | 한국 시간 날짜 처리 | `src/lib/time.ts` |
| `src/lib/pollInput.ts` | 약속 생성 입력 검증 | — |
| `src/lib/availability.ts` | 칸 열쇠, 칠하기 | — |
| `src/lib/slots.ts` | 약속 생성, 자리 선택·해제, 응답 제출, 확정 | `src/lib/pollLogic.ts` |
| `src/lib/blocks.ts` | 추천 구간, 겹침 정도, 참석자 | `src/lib/recommendation.ts` |
| `src/lib/resultText.ts` | 추천 표시 문구 | — |
| `src/lib/messages.ts` | 독촉 메시지, 확정 공지문 | `src/lib/notice.ts` |
| `src/lib/participantToken.ts` | 기기 토큰 생성·해시 (서버 전용) | — |
| `src/lib/serverAuth.ts` | 요청에서 모임장·참여자 확인 (서버 전용) | — |
| `src/lib/participantTokenStore.ts` | 브라우저의 기기 토큰 보관 | — |

### 공통 명령

```bash
npx vitest run                      # 전체 테스트
npx vitest run src/lib/blocks.test.ts   # 파일 하나
npm run typecheck                   # 타입 검사
npm run build                       # 빌드
```

### 용어

- **칸**: 표의 한 칸. 날짜 하나 × 1시간. 열쇠는 `"2026-12-19|19"` 형식.
- **날짜만 조율**: `timeRange`가 없는 약속. 내부적으로 시간 `0` 한 줄짜리 표로 다룬다(`ALL_DAY_HOUR`). 화면만 시간 축을 숨긴다.
- **구간(block)**: 추천 단위. 같은 날짜의 연속된 시간.
- **미응답**: `submittedAt`이 없는 참여자 자리. 제출한 사람의 안 칠한 칸은 "불가"다.

### 커밋

`main`에 직접 작업하지 않습니다. 시작할 때 브랜치를 만듭니다: `git switch -c feat/availability-grid`

---

# 마일스톤 0 — 준비

## Task 1: 테스트 도구 추가

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- 커밋 대상(기존 미커밋 변경): `src/lib/supabaseBrowser.ts`

**Steps:**

- [ ] 1. 작업 브랜치를 만들고, 이미 있던 `supabaseBrowser.ts` 변경을 먼저 커밋한다. (브라우저용 환경 변수는 `process.env.NEXT_PUBLIC_...`을 직접 적어야 빌드 시 값이 들어가므로 올바른 수정이다.)

  ```bash
  git switch -c feat/availability-grid
  git add src/lib/supabaseBrowser.ts
  git commit -m "fix: reference public env vars statically in browser client"
  ```

- [ ] 2. Vitest 설치: `npm install -D vitest`

- [ ] 3. `vitest.config.ts` 생성:

  ```ts
  import { fileURLToPath } from "node:url";
  import { defineConfig } from "vitest/config";

  export default defineConfig({
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts"],
    },
  });
  ```

- [ ] 4. `package.json`의 `scripts`에서 `"lint": "next lint"`를 지우고 다음 두 줄을 넣는다:

  ```json
  "test": "vitest run",
  "typecheck": "tsc --noEmit"
  ```

- [ ] 5. 실행: `npx vitest run --passWithNoTests` → "No test files found" 메시지와 함께 종료 코드 0. `npm run typecheck` → 오류 없음.

- [ ] 6. 커밋: `chore: add vitest and typecheck script`

**Done when:** `npm test -- --passWithNoTests`와 `npm run typecheck`가 모두 성공한다.

---

# 마일스톤 1 — 순수 로직

## Task 2: 타입과 상수

**Files:**
- Create: `src/types/poll.ts`, `src/lib/constants.ts`

**Steps:**

- [ ] 1. `src/lib/constants.ts`:

  ```ts
  /** "애매" 한 명을 예상 참석 몇 명으로 칠지. 실험 후 조정한다. */
  export const MAYBE_WEIGHT = 0.5;

  /** 1단계 입력 제한. 데이터 구조와 추천 로직은 31개까지 감당한다. */
  export const MAX_POLL_DATES = 7;

  /** 후보 날짜는 오늘부터 이 개월 수 이내. */
  export const MAX_MONTHS_AHEAD = 3;

  /** "날짜만 조율" 약속이 내부적으로 쓰는 단 하나의 시간 칸. */
  export const ALL_DAY_HOUR = 0;
  ```

- [ ] 2. `src/types/poll.ts`:

  ```ts
  export type PollStatus = "voting" | "confirmed" | "cancelled";
  export type VoteStatus = "available" | "maybe" | "unavailable";
  /** 저장되는 상태. "불가"는 저장하지 않는다(칸이 없으면 불가). */
  export type PaintedStatus = Exclude<VoteStatus, "unavailable">;
  export type ParticipantSource = "host_entered" | "empty_slot" | "self_created";
  export type ParticipantClaimStatus = "unclaimed" | "claimed";
  export type EventType =
    | "friend"
    | "team"
    | "club"
    | "couple"
    | "family"
    | "other";

  /** endHour는 포함하지 않는다. 18~23시는 { startHour: 18, endHour: 23 }. */
  export interface TimeRange {
    startHour: number;
    endHour: number;
  }

  export interface Participant {
    id: string;
    name: string;
    source: ParticipantSource;
    claimStatus: ParticipantClaimStatus;
    slotOrder: number;
    claimedAt?: string;
    releasedAt?: string;
    /** 없으면 미응답. */
    submittedAt?: string;
  }

  export interface AvailabilityCell {
    participantId: string;
    /** "YYYY-MM-DD" */
    date: string;
    hour: number;
    status: PaintedStatus;
  }

  export type CellInput = Omit<AvailabilityCell, "participantId" | "status"> & {
    status: VoteStatus;
  };

  /** 브라우저로 내려가는 약속. 비밀 값이 없다. */
  export interface EventPoll {
    id: string;
    title: string;
    eventType?: EventType;
    expectedCount: number;
    status: PollStatus;
    /** 오름차순, 중복 없음. 연속일 필요 없음. */
    dates: string[];
    /** 없으면 "날짜만 조율". */
    timeRange?: TimeRange;
    participants: Participant[];
    availability: AvailabilityCell[];
    /** "2026-12-19T19:30:00+09:00" 형식의 한국 시간. */
    confirmedStartsAt?: string;
    confirmedEndsAt?: string;
    createdAt?: string;
    updatedAt?: string;
  }

  export interface StoredParticipant extends Participant {
    claimTokenHash?: string;
  }

  /** 서버에서만 다루는 약속. 절대 그대로 응답에 싣지 않는다. */
  export interface StoredPoll extends Omit<EventPoll, "participants"> {
    participants: StoredParticipant[];
    hostUserId: string;
    version: number;
  }

  export interface CreatePollInput {
    title: string;
    eventType?: EventType;
    expectedCount: number;
    participantNames: string[];
    dates: string[];
    timeRange?: TimeRange;
  }

  export interface SlotChoice {
    mode: "existing" | "empty" | "new";
    slotId?: string;
    name?: string;
  }

  export interface PollViewer {
    isHost: boolean;
    participantId?: string;
  }
  ```

- [ ] 3. 실행: `npm run typecheck` → 오류 없음.
- [ ] 4. 커밋: `feat: add availability-grid domain types and constants`

**Done when:** 타입 검사가 통과한다. (타입만 있으므로 테스트는 없다.)

---

## Task 3: 한국 시간 날짜 처리

날짜는 `"YYYY-MM-DD"` 문자열로만 다루고, 실행 환경의 시간대에 영향받지 않도록 전부 UTC 연산으로 계산한다.

**Files:**
- Create: `src/lib/dates.ts`, `src/lib/dates.test.ts`

**Steps:**

- [ ] 1. 실패하는 테스트 `src/lib/dates.test.ts`:

  ```ts
  import { describe, expect, it } from "vitest";
  import {
    addDays,
    addMonths,
    formatKoreanDate,
    formatKstDateTime,
    formatKstTime,
    formatShortDate,
    isNextDay,
    isValidDate,
    todayInKst,
    toKstIso,
  } from "@/lib/dates";

  describe("dates", () => {
    it("한국 시간 기준 오늘 날짜를 돌려준다", () => {
      expect(todayInKst(new Date("2026-12-17T14:59:00Z"))).toBe("2026-12-17");
      expect(todayInKst(new Date("2026-12-17T15:00:00Z"))).toBe("2026-12-18");
    });

    it("날짜와 달을 더한다", () => {
      expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
      expect(addMonths("2026-12-17", 3)).toBe("2027-03-17");
    });

    it("바로 다음 날인지 판단한다", () => {
      expect(isNextDay("2026-12-18", "2026-12-19")).toBe(true);
      expect(isNextDay("2026-12-18", "2026-12-20")).toBe(false);
    });

    it("형식이 틀리거나 존재하지 않는 날짜를 거부한다", () => {
      expect(isValidDate("2026-12-19")).toBe(true);
      expect(isValidDate("2026-02-30")).toBe(false);
      expect(isValidDate("2026-2-3")).toBe(false);
      expect(isValidDate("")).toBe(false);
    });

    it("한국어로 날짜를 표기한다", () => {
      expect(formatKoreanDate("2026-12-19")).toBe("12월 19일 (토)");
      expect(formatShortDate("2026-12-19")).toBe("12/19 (토)");
    });

    it("날짜와 시각을 한국 시간 ISO 문자열로 만든다", () => {
      expect(toKstIso("2026-12-19", 19)).toBe("2026-12-19T19:00:00+09:00");
      expect(toKstIso("2026-12-19", 19, 30)).toBe("2026-12-19T19:30:00+09:00");
      expect(toKstIso("2026-12-19", 24)).toBe("2026-12-20T00:00:00+09:00");
    });

    it("ISO 문자열을 한국 시간으로 표기한다", () => {
      expect(formatKstDateTime("2026-12-19T19:30:00+09:00")).toBe(
        "12월 19일 (토) 19:30",
      );
      expect(formatKstDateTime("2026-12-19T10:30:00Z")).toBe(
        "12월 19일 (토) 19:30",
      );
      expect(formatKstTime("2026-12-19T22:00:00+09:00")).toBe("22:00");
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/dates.test.ts` → `Failed to resolve import "@/lib/dates"`로 실패.

- [ ] 3. 구현 `src/lib/dates.ts`:

  ```ts
  const DAY_MS = 86_400_000;
  const KST_OFFSET_MS = 9 * 3_600_000;
  const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
  const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

  function toUtc(date: string): Date {
    return new Date(`${date}T00:00:00Z`);
  }

  function fromUtc(value: Date): string {
    return value.toISOString().slice(0, 10);
  }

  function pad(value: number): string {
    return String(value).padStart(2, "0");
  }

  export function isValidDate(date: string): boolean {
    if (!DATE_PATTERN.test(date)) return false;
    const parsed = toUtc(date);
    return !Number.isNaN(parsed.getTime()) && fromUtc(parsed) === date;
  }

  export function todayInKst(now: Date = new Date()): string {
    return fromUtc(new Date(now.getTime() + KST_OFFSET_MS));
  }

  export function addDays(date: string, days: number): string {
    return fromUtc(new Date(toUtc(date).getTime() + days * DAY_MS));
  }

  export function addMonths(date: string, months: number): string {
    const value = toUtc(date);
    value.setUTCMonth(value.getUTCMonth() + months);
    return fromUtc(value);
  }

  export function isNextDay(earlier: string, later: string): boolean {
    return addDays(earlier, 1) === later;
  }

  export function weekdayOf(date: string): string {
    return WEEKDAYS[toUtc(date).getUTCDay()];
  }

  export function formatKoreanDate(date: string): string {
    const value = toUtc(date);
    return `${value.getUTCMonth() + 1}월 ${value.getUTCDate()}일 (${weekdayOf(date)})`;
  }

  export function formatShortDate(date: string): string {
    const value = toUtc(date);
    return `${value.getUTCMonth() + 1}/${value.getUTCDate()} (${weekdayOf(date)})`;
  }

  export function toKstIso(date: string, hour: number, minute = 0): string {
    if (hour >= 24) return toKstIso(addDays(date, 1), hour - 24, minute);
    return `${date}T${pad(hour)}:${pad(minute)}:00+09:00`;
  }

  function toKstParts(iso: string): { date: string; time: string } {
    const shifted = new Date(new Date(iso).getTime() + KST_OFFSET_MS);
    return {
      date: fromUtc(shifted),
      time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
    };
  }

  export function formatKstTime(iso: string): string {
    return toKstParts(iso).time;
  }

  export function formatKstDateTime(iso: string): string {
    const { date, time } = toKstParts(iso);
    return `${formatKoreanDate(date)} ${time}`;
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/dates.test.ts` → 7개 통과.
- [ ] 5. 커밋: `feat: add KST date helpers`

**Done when:** `dates.test.ts`가 통과한다.

---

## Task 4: 약속 생성 입력 검증

**Files:**
- Create: `src/lib/pollInput.ts`, `src/lib/pollInput.test.ts`

**Steps:**

- [ ] 1. 실패하는 테스트 `src/lib/pollInput.test.ts`:

  ```ts
  import { describe, expect, it } from "vitest";
  import { parseParticipantNames, validateCreatePollInput } from "@/lib/pollInput";
  import type { CreatePollInput } from "@/types/poll";

  const TODAY = "2026-12-17";
  const base: CreatePollInput = {
    title: "송년회",
    expectedCount: 3,
    participantNames: ["민수", "지영"],
    dates: ["2026-12-19", "2026-12-27"],
    timeRange: { startHour: 18, endHour: 23 },
  };

  function errorsOf(input: unknown): string[] {
    const result = validateCreatePollInput(input, TODAY);
    return result.ok ? [] : result.errors;
  }

  describe("parseParticipantNames", () => {
    it("줄바꿈과 쉼표로 나누고 빈 항목과 중복을 없앤다", () => {
      expect(parseParticipantNames("민수, 지영\n현우\n\n민수 ")).toEqual([
        "민수",
        "지영",
        "현우",
      ]);
    });
  });

  describe("validateCreatePollInput", () => {
    it("올바른 입력을 정리해서 돌려준다", () => {
      const result = validateCreatePollInput(
        {
          ...base,
          title: "  송년회 ",
          dates: ["2026-12-27", "2026-12-19", "2026-12-19"],
        },
        TODAY,
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.title).toBe("송년회");
      expect(result.value.dates).toEqual(["2026-12-19", "2026-12-27"]);
    });

    it("전체 인원이 이름 수보다 적으면 이름 수로 올린다", () => {
      const result = validateCreatePollInput({ ...base, expectedCount: 1 }, TODAY);
      expect(result.ok && result.value.expectedCount).toBe(2);
    });

    it("시간 범위가 없으면 날짜만 조율로 받는다", () => {
      const result = validateCreatePollInput(
        { ...base, timeRange: undefined },
        TODAY,
      );
      expect(result.ok && result.value.timeRange).toBeUndefined();
    });

    it("잘못된 입력마다 이유를 돌려준다", () => {
      expect(errorsOf({ ...base, title: "  " })).toContain("title_required");
      expect(errorsOf({ ...base, expectedCount: 0 })).toContain(
        "expected_count_invalid",
      );
      expect(errorsOf({ ...base, dates: [] })).toContain("dates_required");
      expect(
        errorsOf({
          ...base,
          dates: Array.from({ length: 8 }, (_, i) => `2026-12-${20 + i}`),
        }),
      ).toContain("too_many_dates");
      expect(errorsOf({ ...base, dates: ["2026-02-30"] })).toContain(
        "date_invalid",
      );
      expect(errorsOf({ ...base, dates: ["2026-12-16"] })).toContain(
        "date_out_of_range",
      );
      expect(errorsOf({ ...base, dates: ["2027-03-18"] })).toContain(
        "date_out_of_range",
      );
      expect(
        errorsOf({ ...base, timeRange: { startHour: 20, endHour: 20 } }),
      ).toContain("time_range_invalid");
      expect(
        errorsOf({ ...base, timeRange: { startHour: 18, endHour: 25 } }),
      ).toContain("time_range_invalid");
    });

    it("이름을 많이 넣어 인원 제한을 넘길 수 없다", () => {
      const participantNames = Array.from({ length: 101 }, (_, i) => `이름${i}`);
      expect(errorsOf({ ...base, participantNames })).toContain(
        "expected_count_invalid",
      );
    });

    it("오늘과 3개월 뒤 당일은 허용한다", () => {
      expect(errorsOf({ ...base, dates: ["2026-12-17", "2027-03-17"] })).toEqual(
        [],
      );
    });

    it("객체가 아닌 입력에도 죽지 않는다", () => {
      expect(errorsOf(null)).toContain("title_required");
      expect(errorsOf("문자열")).toContain("dates_required");
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/pollInput.test.ts` → import 실패.

- [ ] 3. 구현 `src/lib/pollInput.ts`:

  ```ts
  import { MAX_MONTHS_AHEAD, MAX_POLL_DATES } from "@/lib/constants";
  import { addMonths, isValidDate } from "@/lib/dates";
  import type { CreatePollInput, TimeRange } from "@/types/poll";

  const MAX_EXPECTED_COUNT = 100;

  export type PollInputError =
    | "title_required"
    | "expected_count_invalid"
    | "dates_required"
    | "too_many_dates"
    | "date_invalid"
    | "date_out_of_range"
    | "time_range_invalid";

  export const POLL_INPUT_ERROR_TEXT: Record<PollInputError, string> = {
    title_required: "약속 이름을 입력해 주세요.",
    expected_count_invalid: `전체 인원은 1~${MAX_EXPECTED_COUNT}명이어야 합니다.`,
    dates_required: "날짜를 하나 이상 골라 주세요.",
    too_many_dates: `날짜는 최대 ${MAX_POLL_DATES}개까지 고를 수 있습니다.`,
    date_invalid: "올바르지 않은 날짜가 있습니다.",
    date_out_of_range: `날짜는 오늘부터 ${MAX_MONTHS_AHEAD}개월 이내여야 합니다.`,
    time_range_invalid: "시작 시간이 종료 시간보다 빨라야 합니다.",
  };

  export type PollInputValidation =
    | { ok: true; value: CreatePollInput }
    | { ok: false; errors: PollInputError[] };

  export function parseParticipantNames(text: string): string[] {
    const seen = new Set<string>();
    const names: string[] = [];

    for (const piece of text.split(/[\n,]/)) {
      const name = piece.trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      names.push(name);
    }

    return names;
  }

  export function validateCreatePollInput(
    raw: unknown,
    today: string,
  ): PollInputValidation {
    const input = (raw && typeof raw === "object" ? raw : {}) as Partial<
      Record<keyof CreatePollInput, unknown>
    >;
    const errors: PollInputError[] = [];

    const title = typeof input.title === "string" ? input.title.trim() : "";
    if (!title) errors.push("title_required");

    const names = parseParticipantNames(
      Array.isArray(input.participantNames)
        ? input.participantNames
            .filter((name): name is string => typeof name === "string")
            .join("\n")
        : "",
    );

    const expectedCount = Number(input.expectedCount);
    if (
      !Number.isInteger(expectedCount) ||
      expectedCount < 1 ||
      expectedCount > MAX_EXPECTED_COUNT ||
      names.length > MAX_EXPECTED_COUNT
    ) {
      errors.push("expected_count_invalid");
    }

    const dates = [
      ...new Set(
        Array.isArray(input.dates)
          ? input.dates.filter((date): date is string => typeof date === "string")
          : [],
      ),
    ].sort();
    const maxDate = addMonths(today, MAX_MONTHS_AHEAD);

    if (dates.length === 0) errors.push("dates_required");
    if (dates.length > MAX_POLL_DATES) errors.push("too_many_dates");
    if (dates.some((date) => !isValidDate(date))) {
      errors.push("date_invalid");
    } else if (dates.some((date) => date < today || date > maxDate)) {
      errors.push("date_out_of_range");
    }

    let timeRange: TimeRange | undefined;
    if (input.timeRange != null) {
      const { startHour, endHour } = input.timeRange as Partial<TimeRange>;
      if (
        !Number.isInteger(startHour) ||
        !Number.isInteger(endHour) ||
        (startHour as number) < 0 ||
        (endHour as number) > 24 ||
        (startHour as number) >= (endHour as number)
      ) {
        errors.push("time_range_invalid");
      } else {
        timeRange = {
          startHour: startHour as number,
          endHour: endHour as number,
        };
      }
    }

    if (errors.length > 0) return { ok: false, errors };

    return {
      ok: true,
      value: {
        title,
        eventType: input.eventType as CreatePollInput["eventType"],
        expectedCount: Math.max(expectedCount, names.length),
        participantNames: names,
        dates,
        timeRange,
      },
    };
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/pollInput.test.ts` → 8개 통과.
- [ ] 5. 커밋: `feat: validate poll creation input`

**Done when:** `pollInput.test.ts`가 통과한다.

---

## Task 5: 칸 열쇠와 칠하기

**Files:**
- Create: `src/lib/availability.ts`, `src/lib/availability.test.ts`

**Steps:**

- [ ] 1. 실패하는 테스트 `src/lib/availability.test.ts`:

  ```ts
  import { describe, expect, it } from "vitest";
  import {
    cellKey,
    fromPaintMap,
    getPollHours,
    paintCells,
    toPaintMap,
  } from "@/lib/availability";

  describe("getPollHours", () => {
    it("시간 범위를 1시간 칸 목록으로 편다", () => {
      expect(getPollHours({ timeRange: { startHour: 18, endHour: 21 } })).toEqual(
        [18, 19, 20],
      );
    });

    it("날짜만 조율이면 칸이 하나다", () => {
      expect(getPollHours({})).toEqual([0]);
    });
  });

  describe("paintCells", () => {
    const a = cellKey("2026-12-19", 18);
    const b = cellKey("2026-12-19", 19);

    it("붓의 상태로 칠하고 덮어쓴다", () => {
      const first = paintCells({}, [a, b], "available");
      expect(first).toEqual({ [a]: "available", [b]: "available" });
      expect(paintCells(first, [b], "maybe")).toEqual({
        [a]: "available",
        [b]: "maybe",
      });
    });

    it("불가 붓은 칸을 지운다", () => {
      expect(paintCells({ [a]: "available" }, [a], "unavailable")).toEqual({});
    });

    it("원본을 바꾸지 않는다", () => {
      const original = { [a]: "available" as const };
      paintCells(original, [a], "unavailable");
      expect(original).toEqual({ [a]: "available" });
    });
  });

  describe("칠한 내용과 저장 형식 사이의 변환", () => {
    it("한 참여자의 응답만 꺼낸다", () => {
      const map = toPaintMap(
        {
          availability: [
            { participantId: "p1", date: "2026-12-19", hour: 18, status: "available" },
            { participantId: "p2", date: "2026-12-19", hour: 18, status: "maybe" },
          ],
        },
        "p1",
      );
      expect(map).toEqual({ "2026-12-19|18": "available" });
    });

    it("칠한 내용을 제출 형식으로 바꾼다", () => {
      expect(fromPaintMap({ "2026-12-19|18": "maybe" })).toEqual([
        { date: "2026-12-19", hour: 18, status: "maybe" },
      ]);
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/availability.test.ts` → import 실패.

- [ ] 3. 구현 `src/lib/availability.ts`:

  ```ts
  import { ALL_DAY_HOUR } from "@/lib/constants";
  import type {
    CellInput,
    EventPoll,
    PaintedStatus,
    VoteStatus,
  } from "@/types/poll";

  export type PaintMap = Record<string, PaintedStatus>;

  export function getPollHours(poll: Pick<EventPoll, "timeRange">): number[] {
    if (!poll.timeRange) return [ALL_DAY_HOUR];

    const { startHour, endHour } = poll.timeRange;
    return Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  }

  export function cellKey(date: string, hour: number): string {
    return `${date}|${hour}`;
  }

  export function paintCells(
    map: PaintMap,
    keys: string[],
    brush: VoteStatus,
  ): PaintMap {
    const next = { ...map };

    for (const key of keys) {
      if (brush === "unavailable") delete next[key];
      else next[key] = brush;
    }

    return next;
  }

  export function toPaintMap(
    poll: Pick<EventPoll, "availability">,
    participantId: string,
  ): PaintMap {
    const map: PaintMap = {};

    for (const cell of poll.availability) {
      if (cell.participantId !== participantId) continue;
      map[cellKey(cell.date, cell.hour)] = cell.status;
    }

    return map;
  }

  export function fromPaintMap(map: PaintMap): CellInput[] {
    return Object.entries(map).map(([key, status]) => {
      const [date, hour] = key.split("|");
      return { date, hour: Number(hour), status };
    });
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/availability.test.ts` → 7개 통과.
- [ ] 5. 커밋: `feat: add availability cell helpers`

**Done when:** `availability.test.ts`가 통과한다.

---

## Task 6: 약속 생성과 자리 선택

**Files:**
- Create: `src/lib/slots.ts`, `src/lib/slots.test.ts`

**Steps:**

- [ ] 1. 실패하는 테스트 `src/lib/slots.test.ts`:

  ```ts
  import { describe, expect, it } from "vitest";
  import { claimSlotInPoll, createPollFromInput } from "@/lib/slots";
  import type { CreatePollInput, StoredPoll } from "@/types/poll";

  const NOW = new Date("2026-12-17T03:00:00Z");
  const input: CreatePollInput = {
    title: "송년회",
    expectedCount: 4,
    participantNames: ["민수", "지영"],
    dates: ["2026-12-19", "2026-12-20"],
    timeRange: { startHour: 18, endHour: 21 },
  };

  export function makePoll(): StoredPoll {
    return createPollFromInput(input, "host-1", NOW);
  }

  describe("createPollFromInput", () => {
    it("이름 있는 자리와 빈 자리를 만든다", () => {
      const poll = makePoll();
      expect(poll.hostUserId).toBe("host-1");
      expect(poll.status).toBe("voting");
      expect(poll.dates).toEqual(["2026-12-19", "2026-12-20"]);
      expect(poll.participants.map((p) => p.source)).toEqual([
        "host_entered",
        "host_entered",
        "empty_slot",
        "empty_slot",
      ]);
      expect(poll.participants.map((p) => p.name)).toEqual([
        "민수",
        "지영",
        "빈 자리 1",
        "빈 자리 2",
      ]);
      expect(poll.participants.every((p) => p.claimStatus === "unclaimed")).toBe(
        true,
      );
      expect(poll.availability).toEqual([]);
    });
  });

  describe("claimSlotInPoll", () => {
    it("이름 있는 자리를 고르면 그 기기에 묶인다", () => {
      const poll = makePoll();
      const slotId = poll.participants[0].id;
      const result = claimSlotInPoll(
        poll,
        { mode: "existing", slotId },
        "hash-a",
        NOW,
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.participantId).toBe(slotId);
      const slot = result.poll.participants[0];
      expect(slot.claimStatus).toBe("claimed");
      expect(slot.claimTokenHash).toBe("hash-a");
      expect(slot.name).toBe("민수");
    });

    it("이미 선택된 자리는 다른 기기가 고를 수 없다", () => {
      const poll = makePoll();
      const slotId = poll.participants[0].id;
      const first = claimSlotInPoll(poll, { mode: "existing", slotId }, "hash-a", NOW);
      if (!first.ok) throw new Error("첫 선택이 실패함");

      expect(
        claimSlotInPoll(first.poll, { mode: "existing", slotId }, "hash-b", NOW),
      ).toEqual({ ok: false, error: "slot_taken" });
    });

    it("빈 자리는 이름을 넣어야 고를 수 있다", () => {
      const poll = makePoll();
      const slotId = poll.participants[2].id;

      expect(
        claimSlotInPoll(poll, { mode: "empty", slotId, name: " " }, "hash-a", NOW),
      ).toEqual({ ok: false, error: "name_required" });

      const result = claimSlotInPoll(
        poll,
        { mode: "empty", slotId, name: " 현우 " },
        "hash-a",
        NOW,
      );
      expect(result.ok && result.poll.participants[2].name).toBe("현우");
    });

    it("새 참여자는 전체 인원을 넘어도 들어온다", () => {
      const result = claimSlotInPoll(
        makePoll(),
        { mode: "new", name: "수빈" },
        "hash-a",
        NOW,
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.poll.participants).toHaveLength(5);
      const added = result.poll.participants[4];
      expect(added).toMatchObject({
        name: "수빈",
        source: "self_created",
        claimStatus: "claimed",
        claimTokenHash: "hash-a",
        slotOrder: 5,
      });
      expect(result.participantId).toBe(added.id);
    });

    it("없는 자리는 고를 수 없다", () => {
      expect(
        claimSlotInPoll(makePoll(), { mode: "existing", slotId: "x" }, "h", NOW),
      ).toEqual({ ok: false, error: "slot_not_found" });
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/slots.test.ts` → import 실패.

- [ ] 3. 구현 `src/lib/slots.ts`:

  ```ts
  import type {
    CreatePollInput,
    SlotChoice,
    StoredParticipant,
    StoredPoll,
  } from "@/types/poll";

  export type SlotError =
    | "slot_not_found"
    | "slot_taken"
    | "name_required"
    | "forbidden";

  export type SlotResult =
    | { ok: true; poll: StoredPoll; participantId: string }
    | { ok: false; error: SlotError };

  function makeId(prefix: string, length = 12): string {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, length)}`;
  }

  export function createPollFromInput(
    input: CreatePollInput,
    hostUserId: string,
    now: Date = new Date(),
  ): StoredPoll {
    const createdAt = now.toISOString();
    const named: StoredParticipant[] = input.participantNames.map(
      (name, index) => ({
        id: makeId("slot"),
        name,
        source: "host_entered",
        claimStatus: "unclaimed",
        slotOrder: index + 1,
      }),
    );
    const emptyCount = Math.max(input.expectedCount - named.length, 0);
    const empty: StoredParticipant[] = Array.from(
      { length: emptyCount },
      (_, index) => ({
        id: makeId("slot"),
        name: `빈 자리 ${index + 1}`,
        source: "empty_slot",
        claimStatus: "unclaimed",
        slotOrder: named.length + index + 1,
      }),
    );

    return {
      id: makeId("poll", 16),
      hostUserId,
      version: 0,
      title: input.title,
      eventType: input.eventType,
      expectedCount: input.expectedCount,
      status: "voting",
      dates: input.dates,
      timeRange: input.timeRange,
      participants: [...named, ...empty],
      availability: [],
      createdAt,
      updatedAt: createdAt,
    };
  }

  export function claimSlotInPoll(
    poll: StoredPoll,
    choice: SlotChoice,
    tokenHash: string,
    now: Date = new Date(),
  ): SlotResult {
    const claimedAt = now.toISOString();
    const name = choice.name?.trim() ?? "";

    if (choice.mode === "new") {
      if (!name) return { ok: false, error: "name_required" };

      const participant: StoredParticipant = {
        id: makeId("slot"),
        name,
        source: "self_created",
        claimStatus: "claimed",
        claimTokenHash: tokenHash,
        slotOrder: poll.participants.length + 1,
        claimedAt,
      };

      return {
        ok: true,
        participantId: participant.id,
        poll: { ...poll, participants: [...poll.participants, participant] },
      };
    }

    const slot = poll.participants.find((item) => item.id === choice.slotId);
    if (!slot) return { ok: false, error: "slot_not_found" };
    if (slot.claimStatus === "claimed") return { ok: false, error: "slot_taken" };
    if (choice.mode === "empty" && !name) {
      return { ok: false, error: "name_required" };
    }

    return {
      ok: true,
      participantId: slot.id,
      poll: {
        ...poll,
        participants: poll.participants.map((item) =>
          item.id === slot.id
            ? {
                ...item,
                name: choice.mode === "empty" ? name : item.name,
                claimStatus: "claimed",
                claimTokenHash: tokenHash,
                claimedAt,
              }
            : item,
        ),
      },
    };
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/slots.test.ts` → 6개 통과.
- [ ] 5. 커밋: `feat: create polls and claim slots with device tokens`

**Done when:** `slots.test.ts`가 통과한다.

---

## Task 7: 응답 제출, 자리 해제, 확정, 공개용 변환

**Files:**
- Modify: `src/lib/slots.ts`, `src/lib/slots.test.ts`

**Steps:**

- [ ] 1. `src/lib/slots.test.ts`의 import를 아래로 바꾸고, 파일 끝에 테스트를 추가한다:

  ```ts
  import {
    claimSlotInPoll,
    confirmPollInPoll,
    createPollFromInput,
    findParticipantIdByTokenHash,
    releaseSlotInPoll,
    submitAvailabilityInPoll,
    toPublicPoll,
  } from "@/lib/slots";
  ```

  ```ts
  function claimedPoll(): { poll: StoredPoll; slotId: string } {
    const poll = makePoll();
    const slotId = poll.participants[0].id;
    const result = claimSlotInPoll(poll, { mode: "existing", slotId }, "hash-a", NOW);
    if (!result.ok) throw new Error("선택 실패");
    return { poll: result.poll, slotId };
  }

  describe("submitAvailabilityInPoll", () => {
    it("범위 안의 가능·애매 칸만 저장하고 제출 시각을 남긴다", () => {
      const { poll, slotId } = claimedPoll();
      const result = submitAvailabilityInPoll(
        poll,
        "hash-a",
        [
          { date: "2026-12-19", hour: 18, status: "available" },
          { date: "2026-12-19", hour: 19, status: "maybe" },
          { date: "2026-12-19", hour: 20, status: "unavailable" },
          { date: "2026-12-25", hour: 18, status: "available" },
          { date: "2026-12-19", hour: 22, status: "available" },
        ],
        NOW,
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.poll.availability).toEqual([
        { participantId: slotId, date: "2026-12-19", hour: 18, status: "available" },
        { participantId: slotId, date: "2026-12-19", hour: 19, status: "maybe" },
      ]);
      expect(result.poll.participants[0].submittedAt).toBe(NOW.toISOString());
    });

    it("다시 제출하면 이전 응답을 통째로 바꾼다", () => {
      const { poll } = claimedPoll();
      const first = submitAvailabilityInPoll(
        poll,
        "hash-a",
        [{ date: "2026-12-19", hour: 18, status: "available" }],
        NOW,
      );
      if (!first.ok) throw new Error("제출 실패");
      const second = submitAvailabilityInPoll(
        first.poll,
        "hash-a",
        [{ date: "2026-12-20", hour: 20, status: "maybe" }],
        NOW,
      );

      expect(second.ok && second.poll.availability).toHaveLength(1);
      expect(second.ok && second.poll.availability[0].date).toBe("2026-12-20");
    });

    it("아무것도 안 칠하고 제출해도 응답한 것으로 친다", () => {
      const { poll } = claimedPoll();
      const result = submitAvailabilityInPoll(poll, "hash-a", [], NOW);

      expect(result.ok && result.poll.availability).toEqual([]);
      expect(result.ok && result.poll.participants[0].submittedAt).toBeTruthy();
    });

    it("토큰이 맞지 않으면 거부한다", () => {
      const { poll } = claimedPoll();
      expect(submitAvailabilityInPoll(poll, "hash-x", [], NOW)).toEqual({
        ok: false,
        error: "forbidden",
      });
    });
  });

  describe("releaseSlotInPoll", () => {
    it("자리를 풀면 응답과 토큰이 사라지고 다시 고를 수 있다", () => {
      const { poll, slotId } = claimedPoll();
      const submitted = submitAvailabilityInPoll(
        poll,
        "hash-a",
        [{ date: "2026-12-19", hour: 18, status: "available" }],
        NOW,
      );
      if (!submitted.ok) throw new Error("제출 실패");

      const released = releaseSlotInPoll(submitted.poll, slotId, NOW);
      const slot = released.participants[0];
      expect(slot.claimStatus).toBe("unclaimed");
      expect(slot.claimTokenHash).toBeUndefined();
      expect(slot.submittedAt).toBeUndefined();
      expect(released.availability).toEqual([]);

      expect(submitAvailabilityInPoll(released, "hash-a", [], NOW)).toEqual({
        ok: false,
        error: "forbidden",
      });
      expect(
        claimSlotInPoll(released, { mode: "existing", slotId }, "hash-b", NOW).ok,
      ).toBe(true);
    });
  });

  describe("confirmPollInPoll", () => {
    it("확정 시각을 남기고 상태를 바꾼다", () => {
      const confirmed = confirmPollInPoll(
        makePoll(),
        "2026-12-19T19:30:00+09:00",
        "2026-12-19T21:00:00+09:00",
      );
      expect(confirmed.status).toBe("confirmed");
      expect(confirmed.confirmedStartsAt).toBe("2026-12-19T19:30:00+09:00");
      expect(confirmed.confirmedEndsAt).toBe("2026-12-19T21:00:00+09:00");
    });
  });

  describe("브라우저로 내보내는 약속", () => {
    it("모임장 식별자와 토큰 해시를 담지 않는다", () => {
      const { poll } = claimedPoll();
      const text = JSON.stringify(toPublicPoll(poll));

      expect(text).not.toContain("host-1");
      expect(text).not.toContain("hash-a");
      expect(text).not.toContain("version");
      expect(text).toContain("민수");
    });

    it("토큰 해시로 내 자리를 찾는다", () => {
      const { poll, slotId } = claimedPoll();
      expect(findParticipantIdByTokenHash(poll, "hash-a")).toBe(slotId);
      expect(findParticipantIdByTokenHash(poll, "hash-x")).toBeUndefined();
      expect(findParticipantIdByTokenHash(poll, undefined)).toBeUndefined();
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/slots.test.ts` → 새 함수가 없어 실패.

- [ ] 3. `src/lib/slots.ts`의 import를 아래로 바꾸고, 파일 끝에 구현을 추가한다:

  ```ts
  import { cellKey, getPollHours } from "@/lib/availability";
  import type {
    AvailabilityCell,
    CellInput,
    CreatePollInput,
    EventPoll,
    SlotChoice,
    StoredParticipant,
    StoredPoll,
  } from "@/types/poll";
  ```

  ```ts
  export function findParticipantIdByTokenHash(
    poll: StoredPoll,
    tokenHash: string | undefined,
  ): string | undefined {
    if (!tokenHash) return undefined;

    return poll.participants.find(
      (item) =>
        item.claimStatus === "claimed" && item.claimTokenHash === tokenHash,
    )?.id;
  }

  export function submitAvailabilityInPoll(
    poll: StoredPoll,
    tokenHash: string,
    cells: CellInput[],
    now: Date = new Date(),
  ): SlotResult {
    const participantId = findParticipantIdByTokenHash(poll, tokenHash);
    if (!participantId) return { ok: false, error: "forbidden" };

    const dates = new Set(poll.dates);
    const hours = new Set(getPollHours(poll));
    const accepted = new Map<string, AvailabilityCell>();

    for (const cell of cells) {
      if (!dates.has(cell.date) || !hours.has(cell.hour)) continue;
      if (cell.status !== "available" && cell.status !== "maybe") continue;

      accepted.set(cellKey(cell.date, cell.hour), {
        participantId,
        date: cell.date,
        hour: cell.hour,
        status: cell.status,
      });
    }

    return {
      ok: true,
      participantId,
      poll: {
        ...poll,
        participants: poll.participants.map((item) =>
          item.id === participantId
            ? { ...item, submittedAt: now.toISOString() }
            : item,
        ),
        availability: [
          ...poll.availability.filter(
            (cell) => cell.participantId !== participantId,
          ),
          ...accepted.values(),
        ],
      },
    };
  }

  export function releaseSlotInPoll(
    poll: StoredPoll,
    participantId: string,
    now: Date = new Date(),
  ): StoredPoll {
    return {
      ...poll,
      participants: poll.participants.map((item) =>
        item.id === participantId
          ? {
              ...item,
              claimStatus: "unclaimed",
              claimTokenHash: undefined,
              submittedAt: undefined,
              releasedAt: now.toISOString(),
            }
          : item,
      ),
      availability: poll.availability.filter(
        (cell) => cell.participantId !== participantId,
      ),
    };
  }

  export function confirmPollInPoll(
    poll: StoredPoll,
    startsAt: string,
    endsAt: string,
  ): StoredPoll {
    return {
      ...poll,
      status: "confirmed",
      confirmedStartsAt: startsAt,
      confirmedEndsAt: endsAt,
    };
  }

  export function toPublicPoll(poll: StoredPoll): EventPoll {
    const { hostUserId: _hostUserId, version: _version, ...rest } = poll;

    return {
      ...rest,
      participants: poll.participants.map(
        ({ claimTokenHash: _claimTokenHash, ...participant }) => participant,
      ),
    };
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/slots.test.ts` → 14개 통과.
- [ ] 5. 커밋: `feat: submit availability, release slots, confirm polls`

**Done when:** `slots.test.ts`가 통과하고, 공개용 약속에 비밀 값이 없음을 테스트가 확인한다.

---

## Task 8: 추천 구간 계산

규칙 (`docs/prd.md` "추천 로직"):
- 같은 날짜에서 길이 `minHours`의 연속 시간 창을 모두 평가한다. 한 참여자의 창 상태는 창 안에서 가장 나쁜 상태다.
- 점수 = 가능 1 + 애매 `MAYBE_WEIGHT` + 불가 0. 미응답자는 계산에서 뺀다.
- 인접한 창들의 참여자별 상태 구성이 같으면 하나의 구간으로 합친다.
- 정렬: 점수 높은 순 → 불가 적은 순 → 구간 긴 순 → 날짜·시각 빠른 순.
- 앞의 세 기준이 모두 같은 구간이 1·2위면 모임장이 고른다.
- 점수 0인 구간(아무도 못 오는 시간)은 추천에서 뺀다.

**Files:**
- Create: `src/lib/blocks.ts`, `src/lib/blocks.test.ts`

**Steps:**

- [ ] 1. 실패하는 테스트 `src/lib/blocks.test.ts`:

  ```ts
  import { describe, expect, it } from "vitest";
  import { recommendBlocks } from "@/lib/blocks";
  import type {
    EventPoll,
    PaintedStatus,
    TimeRange,
    VoteStatus,
  } from "@/types/poll";

  type Answers = Record<string, VoteStatus>;

  /** people의 값이 null이면 미응답, {}이면 제출했지만 전부 불가. */
  export function makePoll(
    people: Record<string, Answers | null>,
    options: { dates?: string[]; timeRange?: TimeRange | null } = {},
  ): EventPoll {
    const names = Object.keys(people);

    return {
      id: "poll",
      title: "송년회",
      expectedCount: names.length,
      status: "voting",
      dates: options.dates ?? ["2026-12-19"],
      timeRange:
        options.timeRange === null
          ? undefined
          : (options.timeRange ?? { startHour: 18, endHour: 22 }),
      participants: names.map((name, index) => ({
        id: name,
        name,
        source: "host_entered",
        claimStatus: "claimed",
        slotOrder: index + 1,
        submittedAt: people[name] ? "2026-12-17T00:00:00Z" : undefined,
      })),
      availability: names.flatMap((name) =>
        Object.entries(people[name] ?? {})
          .filter(([, status]) => status !== "unavailable")
          .map(([key, status]) => {
            const [date, hour] = key.split("|");
            return {
              participantId: name,
              date,
              hour: Number(hour),
              status: status as PaintedStatus,
            };
          }),
      ),
    };
  }

  export function at(
    hours: number[],
    status: VoteStatus = "available",
    date = "2026-12-19",
  ): Answers {
    return Object.fromEntries(hours.map((hour) => [`${date}|${hour}`, status]));
  }

  const names = (list: Array<{ name: string }>) => list.map((item) => item.name);

  describe("recommendBlocks", () => {
    it("전원 가능한 시간이 1순위이고 인접한 시간은 한 구간으로 합쳐진다", () => {
      const { blocks } = recommendBlocks(
        makePoll({
          민수: at([18, 19, 20, 21]),
          지영: at([19, 20, 21]),
          현우: at([19, 20]),
        }),
      );

      expect(blocks).toHaveLength(3);
      expect(blocks[0]).toMatchObject({
        date: "2026-12-19",
        startHour: 19,
        endHour: 21,
        score: 3,
      });
      expect(blocks[0].unavailable).toEqual([]);
    });

    it("가능 8·불가 2인 시간이 가능 4·애매 5·불가 1인 시간보다 위에 온다", () => {
      const people: Record<string, Answers> = {};
      for (let i = 1; i <= 4; i += 1) people[`p${i}`] = at([18, 19]);
      for (let i = 5; i <= 8; i += 1) {
        people[`p${i}`] = { ...at([18], "maybe"), ...at([19]) };
      }
      people.p9 = at([18], "maybe");
      people.p10 = {};

      const { blocks } = recommendBlocks(
        makePoll(people, { timeRange: { startHour: 18, endHour: 20 } }),
      );

      expect(blocks[0]).toMatchObject({ startHour: 19, score: 8 });
      expect(names(blocks[0].unavailable)).toEqual(["p9", "p10"]);
      expect(blocks[1]).toMatchObject({ startHour: 18, score: 6.5 });
      expect(blocks[1].maybe).toHaveLength(5);
    });

    it("점수가 같으면 불가 인원이 적은 구간이 위에 온다", () => {
      const result = recommendBlocks(
        makePoll(
          {
            민수: { ...at([18]), ...at([19], "maybe") },
            지영: at([19], "maybe"),
          },
          { timeRange: { startHour: 18, endHour: 20 } },
        ),
      );

      expect(result.blocks[0]).toMatchObject({ startHour: 19, score: 1 });
      expect(result.blocks[1]).toMatchObject({ startHour: 18, score: 1 });
      expect(result.requiresHostChoice).toBe(false);
    });

    it("최소 길이를 주면 창 안에 한 칸이라도 불가인 사람은 불가로 센다", () => {
      const { blocks } = recommendBlocks(
        makePoll({
          민수: at([18, 19, 20, 21]),
          지영: at([18, 20, 21]),
        }),
        2,
      );

      expect(blocks[0]).toMatchObject({ startHour: 20, endHour: 22, score: 2 });
      expect(blocks.every((block) => block.endHour - block.startHour >= 2)).toBe(
        true,
      );
    });

    it("범위보다 긴 최소 길이를 주면 추천이 없다", () => {
      const { blocks } = recommendBlocks(makePoll({ 민수: at([18, 19, 20, 21]) }), 5);
      expect(blocks).toEqual([]);
    });

    it("날짜가 다르면 합치지 않고, 완전 동률이면 모임장이 고른다", () => {
      const dates = ["2026-12-19", "2026-12-27"];
      const both = { ...at([0], "available", dates[0]), ...at([0], "available", dates[1]) };
      const result = recommendBlocks(
        makePoll({ 민수: both, 지영: both }, { dates, timeRange: null }),
      );

      expect(result.blocks).toHaveLength(2);
      expect(result.blocks.map((block) => block.date)).toEqual(dates);
      expect(result.requiresHostChoice).toBe(true);
    });

    it("미응답자는 점수에서 빼고 따로 알려준다", () => {
      const result = recommendBlocks(makePoll({ 민수: at([19]), 지영: null }));

      expect(names(result.respondents)).toEqual(["민수"]);
      expect(names(result.missing)).toEqual(["지영"]);
      expect(result.blocks[0]).toMatchObject({ startHour: 19, score: 1 });
      expect(result.blocks[0].unavailable).toEqual([]);
    });

    it("전부 불가인 사람이 있어도 추천은 나온다", () => {
      const { blocks } = recommendBlocks(makePoll({ 민수: at([19]), 지영: {} }));

      expect(blocks).toHaveLength(1);
      expect(names(blocks[0].unavailable)).toEqual(["지영"]);
    });

    it("응답자가 없으면 추천도 없다", () => {
      const result = recommendBlocks(makePoll({ 민수: null, 지영: null }));

      expect(result.blocks).toEqual([]);
      expect(result.requiresHostChoice).toBe(false);
      expect(result.missing).toHaveLength(2);
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/blocks.test.ts` → import 실패.

- [ ] 3. 구현 `src/lib/blocks.ts`:

  ```ts
  import { cellKey, getPollHours } from "@/lib/availability";
  import { MAYBE_WEIGHT } from "@/lib/constants";
  import type { EventPoll, Participant, VoteStatus } from "@/types/poll";

  export interface RecommendedBlock {
    date: string;
    startHour: number;
    /** 포함하지 않는다. */
    endHour: number;
    score: number;
    available: Participant[];
    maybe: Participant[];
    unavailable: Participant[];
  }

  export interface RecommendationResult {
    /** 순위대로 정렬됨. */
    blocks: RecommendedBlock[];
    respondents: Participant[];
    missing: Participant[];
    requiresHostChoice: boolean;
  }

  const SEVERITY: Record<VoteStatus, number> = {
    available: 0,
    maybe: 1,
    unavailable: 2,
  };

  type StatusLookup = (
    participantId: string,
    date: string,
    hour: number,
  ) => VoteStatus;

  function buildStatusLookup(poll: EventPoll): StatusLookup {
    const painted = new Map<string, VoteStatus>();

    for (const cell of poll.availability) {
      painted.set(
        `${cell.participantId}|${cellKey(cell.date, cell.hour)}`,
        cell.status,
      );
    }

    return (participantId, date, hour) =>
      painted.get(`${participantId}|${cellKey(date, hour)}`) ?? "unavailable";
  }

  function worstStatus(
    statusOf: StatusLookup,
    participantId: string,
    date: string,
    hours: number[],
  ): VoteStatus {
    let worst: VoteStatus = "available";

    for (const hour of hours) {
      const status = statusOf(participantId, date, hour);
      if (SEVERITY[status] > SEVERITY[worst]) worst = status;
    }

    return hours.length === 0 ? "unavailable" : worst;
  }

  function groupByStatus(
    respondents: Participant[],
    statuses: VoteStatus[],
  ): Pick<RecommendedBlock, "available" | "maybe" | "unavailable" | "score"> {
    const available = respondents.filter((_, i) => statuses[i] === "available");
    const maybe = respondents.filter((_, i) => statuses[i] === "maybe");
    const unavailable = respondents.filter(
      (_, i) => statuses[i] === "unavailable",
    );

    return {
      available,
      maybe,
      unavailable,
      score: available.length + maybe.length * MAYBE_WEIGHT,
    };
  }

  function compareRank(a: RecommendedBlock, b: RecommendedBlock): number {
    if (a.score !== b.score) return b.score - a.score;
    if (a.unavailable.length !== b.unavailable.length) {
      return a.unavailable.length - b.unavailable.length;
    }
    return b.endHour - b.startHour - (a.endHour - a.startHour);
  }

  function compareBlocks(a: RecommendedBlock, b: RecommendedBlock): number {
    return (
      compareRank(a, b) ||
      a.date.localeCompare(b.date) ||
      a.startHour - b.startHour
    );
  }

  export function recommendBlocks(
    poll: EventPoll,
    minHours = 1,
  ): RecommendationResult {
    const respondents = poll.participants.filter((item) => item.submittedAt);
    const missing = poll.participants.filter((item) => !item.submittedAt);
    const hours = getPollHours(poll);
    const length = poll.timeRange ? Math.max(1, Math.floor(minHours)) : 1;
    const statusOf = buildStatusLookup(poll);
    const blocks: RecommendedBlock[] = [];

    if (respondents.length > 0) {
      for (const date of poll.dates) {
        let previous: { block: RecommendedBlock; signature: string } | undefined;

        for (let start = 0; start + length <= hours.length; start += 1) {
          const windowHours = hours.slice(start, start + length);
          const statuses = respondents.map((item) =>
            worstStatus(statusOf, item.id, date, windowHours),
          );
          const signature = statuses.join(",");
          const endHour = windowHours[windowHours.length - 1] + 1;

          if (previous && previous.signature === signature) {
            previous.block.endHour = endHour;
            continue;
          }

          const block: RecommendedBlock = {
            date,
            startHour: windowHours[0],
            endHour,
            ...groupByStatus(respondents, statuses),
          };
          previous = { block, signature };
          blocks.push(block);
        }
      }
    }

    const ranked = blocks.filter((block) => block.score > 0).sort(compareBlocks);
    const [first, second] = ranked;

    return {
      blocks: ranked,
      respondents,
      missing,
      requiresHostChoice: Boolean(
        first && second && compareRank(first, second) === 0,
      ),
    };
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/blocks.test.ts` → 9개 통과.
- [ ] 5. 커밋: `feat: recommend meeting blocks from painted availability`

**Done when:** `blocks.test.ts`가 통과한다.

---

## Task 9: 칸별 겹침 정도와 확정 시간의 참석자

**Files:**
- Modify: `src/lib/blocks.ts`, `src/lib/blocks.test.ts`

**Steps:**

- [ ] 1. `src/lib/blocks.test.ts`의 import를 `import { listAttendees, recommendBlocks, summarizeCells } from "@/lib/blocks";`로 바꾸고 파일 끝에 추가:

  ```ts
  describe("summarizeCells", () => {
    it("칸마다 응답자 대비 점수 비율을 돌려준다", () => {
      const summary = summarizeCells(
        makePoll({
          민수: at([18, 19]),
          지영: at([19], "maybe"),
          현우: null,
        }),
      );

      expect(summary["2026-12-19|18"]).toBe(0.5);
      expect(summary["2026-12-19|19"]).toBe(0.75);
      expect(summary["2026-12-19|20"]).toBe(0);
    });

    it("응답자가 없으면 모든 칸이 0이다", () => {
      const summary = summarizeCells(makePoll({ 민수: null }));
      expect(Object.values(summary).every((ratio) => ratio === 0)).toBe(true);
      expect(Object.keys(summary)).toHaveLength(4);
    });
  });

  describe("listAttendees", () => {
    const poll = makePoll({
      민수: at([19, 20, 21]),
      지영: { ...at([19]), ...at([20], "maybe") },
      현우: at([19]),
      수빈: null,
    });

    it("확정 시간에 걸친 모든 칸을 기준으로 가능·애매를 나눈다", () => {
      const result = listAttendees(
        poll,
        "2026-12-19T19:30:00+09:00",
        "2026-12-19T21:00:00+09:00",
      );

      expect(names(result.available)).toEqual(["민수"]);
      expect(names(result.maybe)).toEqual(["지영"]);
    });

    it("끝 시각에 분이 있으면 그 시간 칸까지 본다", () => {
      const result = listAttendees(
        poll,
        "2026-12-19T19:00:00+09:00",
        "2026-12-19T20:30:00+09:00",
      );
      expect(names(result.available)).toEqual(["민수"]);
    });

    it("날짜만 조율이면 그 날짜의 응답을 본다", () => {
      const dateOnly = makePoll(
        { 민수: at([0]), 지영: at([0], "maybe"), 현우: {} },
        { timeRange: null },
      );
      const result = listAttendees(
        dateOnly,
        "2026-12-19T00:00:00+09:00",
        "2026-12-20T00:00:00+09:00",
      );

      expect(names(result.available)).toEqual(["민수"]);
      expect(names(result.maybe)).toEqual(["지영"]);
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/blocks.test.ts` → 새 함수가 없어 실패.

- [ ] 3. `src/lib/blocks.ts` 끝에 추가:

  ```ts
  export function summarizeCells(poll: EventPoll): Record<string, number> {
    const respondents = poll.participants.filter((item) => item.submittedAt);
    const statusOf = buildStatusLookup(poll);
    const summary: Record<string, number> = {};

    for (const date of poll.dates) {
      for (const hour of getPollHours(poll)) {
        const statuses = respondents.map((item) => statusOf(item.id, date, hour));
        summary[cellKey(date, hour)] =
          respondents.length === 0
            ? 0
            : groupByStatus(respondents, statuses).score / respondents.length;
      }
    }

    return summary;
  }

  /** startsAt, endsAt은 "YYYY-MM-DDTHH:mm:00+09:00" 형식의 한국 시간이다. */
  export function listAttendees(
    poll: EventPoll,
    startsAt: string,
    endsAt: string,
  ): Pick<RecommendedBlock, "available" | "maybe"> {
    const respondents = poll.participants.filter((item) => item.submittedAt);
    const statusOf = buildStatusLookup(poll);
    const date = startsAt.slice(0, 10);
    let hours = getPollHours(poll);

    if (poll.timeRange) {
      const startHour = Number(startsAt.slice(11, 13));
      const endsNextDay = endsAt.slice(0, 10) > date;
      const endHour = endsNextDay
        ? 24
        : Number(endsAt.slice(11, 13)) + (endsAt.slice(14, 16) === "00" ? 0 : 1);
      hours = hours.filter((hour) => hour >= startHour && hour < endHour);
    }

    const statuses = respondents.map((item) =>
      worstStatus(statusOf, item.id, date, hours),
    );
    const { available, maybe } = groupByStatus(respondents, statuses);

    return { available, maybe };
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/blocks.test.ts` → 14개 통과.
- [ ] 5. 커밋: `feat: summarize cell overlap and list attendees`

**Done when:** `blocks.test.ts`가 통과한다.

---

## Task 10: 추천 표시 문구

**Files:**
- Create: `src/lib/resultText.ts`, `src/lib/resultText.test.ts`

**Steps:**

- [ ] 1. 실패하는 테스트 `src/lib/resultText.test.ts`:

  ```ts
  import { describe, expect, it } from "vitest";
  import type { RecommendedBlock } from "@/lib/blocks";
  import {
    formatBlockTag,
    formatBlockTitle,
    formatExpectedAttendance,
  } from "@/lib/resultText";
  import type { Participant } from "@/types/poll";

  function people(...names: string[]): Participant[] {
    return names.map((name, index) => ({
      id: name,
      name,
      source: "host_entered",
      claimStatus: "claimed",
      slotOrder: index + 1,
    }));
  }

  function block(partial: Partial<RecommendedBlock>): RecommendedBlock {
    const available = partial.available ?? [];
    const maybe = partial.maybe ?? [];

    return {
      date: "2026-12-19",
      startHour: 19,
      endHour: 22,
      available,
      maybe,
      unavailable: [],
      score: available.length + maybe.length * 0.5,
      ...partial,
    };
  }

  describe("formatBlockTitle", () => {
    it("시간이 있으면 날짜와 시간 범위를 보여준다", () => {
      expect(formatBlockTitle(block({}), true)).toBe("12월 19일 (토) 19~22시");
    });

    it("날짜만 조율이면 날짜만 보여준다", () => {
      expect(formatBlockTitle(block({ startHour: 0, endHour: 1 }), false)).toBe(
        "12월 19일 (토)",
      );
    });
  });

  describe("formatBlockTag", () => {
    it("불가 인원에 따라 꼬리표를 만든다", () => {
      expect(formatBlockTag(block({}))).toBe("전원 가능");
      expect(formatBlockTag(block({ unavailable: people("민수") }))).toBe(
        "민수만 불가",
      );
      expect(
        formatBlockTag(block({ unavailable: people("민수", "지영", "현우") })),
      ).toBe("민수, 지영, 현우 불가");
      expect(
        formatBlockTag(
          block({ unavailable: people("민수", "지영", "현우", "수빈", "도윤") }),
        ),
      ).toBe("민수, 지영 외 3명 불가");
    });
  });

  describe("formatExpectedAttendance", () => {
    it("애매가 없으면 정확한 인원을 보여준다", () => {
      expect(
        formatExpectedAttendance(block({ available: people("a", "b", "c") })),
      ).toBe("3명");
    });

    it("애매가 있으면 어림으로 보여준다", () => {
      expect(
        formatExpectedAttendance(
          block({ available: people("a"), maybe: people("b", "c") }),
        ),
      ).toBe("약 2명");
      expect(
        formatExpectedAttendance(
          block({ available: people("a", "b"), maybe: people("c") }),
        ),
      ).toBe("약 2~3명");
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/resultText.test.ts` → import 실패.

- [ ] 3. 구현 `src/lib/resultText.ts`:

  ```ts
  import type { RecommendedBlock } from "@/lib/blocks";
  import { formatKoreanDate } from "@/lib/dates";

  const MAX_NAMES_IN_TAG = 3;

  export function formatBlockTitle(
    block: RecommendedBlock,
    hasTime: boolean,
  ): string {
    const date = formatKoreanDate(block.date);
    return hasTime ? `${date} ${block.startHour}~${block.endHour}시` : date;
  }

  export function formatBlockTag(block: RecommendedBlock): string {
    const names = block.unavailable.map((item) => item.name);

    if (names.length === 0) return "전원 가능";
    if (names.length === 1) return `${names[0]}만 불가`;
    if (names.length <= MAX_NAMES_IN_TAG) return `${names.join(", ")} 불가`;

    return `${names.slice(0, 2).join(", ")} 외 ${names.length - 2}명 불가`;
  }

  export function formatExpectedAttendance(block: RecommendedBlock): string {
    if (block.maybe.length === 0) return `${block.available.length}명`;
    if (Number.isInteger(block.score)) return `약 ${block.score}명`;

    return `약 ${Math.floor(block.score)}~${Math.ceil(block.score)}명`;
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/resultText.test.ts` → 5개 통과.
- [ ] 5. 커밋: `feat: format recommendation text`

**Done when:** `resultText.test.ts`가 통과한다.

---

## Task 11: 독촉 메시지와 확정 공지문

**Files:**
- Create: `src/lib/messages.ts`, `src/lib/messages.test.ts`

**Steps:**

- [ ] 1. 실패하는 테스트 `src/lib/messages.test.ts`:

  ```ts
  import { describe, expect, it } from "vitest";
  import {
    buildConfirmNotice,
    buildReminderMessage,
    splitMissing,
  } from "@/lib/messages";
  import type { Participant } from "@/types/poll";

  function slot(
    name: string,
    source: Participant["source"] = "host_entered",
    claimStatus: Participant["claimStatus"] = "unclaimed",
  ): Participant {
    return { id: name, name, source, claimStatus, slotOrder: 1 };
  }

  const URL = "https://example.com/polls/p1";

  describe("splitMissing", () => {
    it("이름 없는 빈 자리는 인원수로만 센다", () => {
      expect(
        splitMissing([
          slot("민수"),
          slot("현우", "empty_slot", "claimed"),
          slot("빈 자리 1", "empty_slot"),
          slot("빈 자리 2", "empty_slot"),
        ]),
      ).toEqual({ names: ["민수", "현우"], unnamedCount: 2 });
    });
  });

  describe("buildReminderMessage", () => {
    it("미응답자 이름과 링크를 넣는다", () => {
      expect(
        buildReminderMessage({
          title: "송년회",
          missing: [slot("민수"), slot("지영"), slot("빈 자리 1", "empty_slot")],
          url: URL,
        }),
      ).toBe(
        [
          "[송년회] 가능한 시간 투표",
          "아직 응답 안 한 분: 민수, 지영 외 1명",
          `30초면 끝나요: ${URL}`,
        ].join("\n"),
      );
    });

    it("이름 있는 미응답자가 없으면 인원수만 적는다", () => {
      expect(
        buildReminderMessage({
          title: "송년회",
          missing: [slot("빈 자리 1", "empty_slot"), slot("빈 자리 2", "empty_slot")],
          url: URL,
        }),
      ).toContain("아직 응답 안 한 분: 2명");
    });

    it("미응답자가 없으면 빈 문자열이다", () => {
      expect(buildReminderMessage({ title: "송년회", missing: [], url: URL })).toBe(
        "",
      );
    });
  });

  describe("buildConfirmNotice", () => {
    it("확정 시간과 참석자를 넣는다", () => {
      expect(
        buildConfirmNotice({
          title: "송년회",
          startsAt: "2026-12-19T19:30:00+09:00",
          endsAt: "2026-12-19T22:00:00+09:00",
          hasTime: true,
          attendeeNames: ["민수", "지영"],
          url: URL,
        }),
      ).toBe(
        [
          "[송년회 확정]",
          "날짜: 12월 19일 (토) 19:30~22:00",
          "장소: 장소 미정",
          "참석: 민수, 지영",
          `일정 확인: ${URL}`,
        ].join("\n"),
      );
    });

    it("날짜만 조율이면 시간을 빼고, 참석자가 없으면 확인 중으로 적는다", () => {
      const notice = buildConfirmNotice({
        title: "송년회",
        startsAt: "2026-12-19T00:00:00+09:00",
        endsAt: "2026-12-20T00:00:00+09:00",
        hasTime: false,
        attendeeNames: [],
        url: URL,
      });

      expect(notice).toContain("날짜: 12월 19일 (토)\n");
      expect(notice).toContain("참석: 참석자 확인 중");
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/messages.test.ts` → import 실패.

- [ ] 3. 구현 `src/lib/messages.ts`:

  ```ts
  import { formatKoreanDate, formatKstDateTime, formatKstTime } from "@/lib/dates";
  import type { Participant } from "@/types/poll";

  export function splitMissing(missing: Participant[]): {
    names: string[];
    unnamedCount: number;
  } {
    const isUnnamed = (item: Participant) =>
      item.source === "empty_slot" && item.claimStatus === "unclaimed";

    return {
      names: missing.filter((item) => !isUnnamed(item)).map((item) => item.name),
      unnamedCount: missing.filter(isUnnamed).length,
    };
  }

  export function describeMissing(missing: Participant[]): string {
    const { names, unnamedCount } = splitMissing(missing);

    if (names.length === 0) return `${unnamedCount}명`;
    if (unnamedCount === 0) return names.join(", ");
    return `${names.join(", ")} 외 ${unnamedCount}명`;
  }

  export function buildReminderMessage(input: {
    title: string;
    missing: Participant[];
    url: string;
  }): string {
    if (input.missing.length === 0) return "";

    return [
      `[${input.title}] 가능한 시간 투표`,
      `아직 응답 안 한 분: ${describeMissing(input.missing)}`,
      `30초면 끝나요: ${input.url}`,
    ].join("\n");
  }

  export function buildConfirmNotice(input: {
    title: string;
    startsAt: string;
    endsAt: string;
    hasTime: boolean;
    location?: string;
    attendeeNames: string[];
    url: string;
  }): string {
    const when = input.hasTime
      ? `${formatKstDateTime(input.startsAt)}~${formatKstTime(input.endsAt)}`
      : formatKoreanDate(input.startsAt.slice(0, 10));

    return [
      `[${input.title} 확정]`,
      `날짜: ${when}`,
      `장소: ${input.location?.trim() || "장소 미정"}`,
      `참석: ${input.attendeeNames.join(", ") || "참석자 확인 중"}`,
      `일정 확인: ${input.url}`,
    ].join("\n");
  }
  ```

- [ ] 4. 실행: `npx vitest run src/lib/messages.test.ts` → 6개 통과.
- [ ] 5. 커밋: `feat: build reminder and confirmation messages`

**Done when:** `messages.test.ts`가 통과한다.

---

## Task 12: 기기 토큰

**Files:**
- Create: `src/lib/participantToken.ts`, `src/lib/participantToken.test.ts`

**Steps:**

- [ ] 1. 실패하는 테스트 `src/lib/participantToken.test.ts`:

  ```ts
  import { describe, expect, it } from "vitest";
  import {
    generateParticipantToken,
    hashParticipantToken,
  } from "@/lib/participantToken";

  describe("participantToken", () => {
    it("매번 다른, 충분히 긴 토큰을 만든다", () => {
      const a = generateParticipantToken();
      const b = generateParticipantToken();

      expect(a).not.toBe(b);
      expect(a.length).toBeGreaterThanOrEqual(32);
    });

    it("같은 토큰은 같은 해시가 되고 해시에 원문이 들어가지 않는다", () => {
      const token = generateParticipantToken();
      const hash = hashParticipantToken(token);

      expect(hashParticipantToken(token)).toBe(hash);
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      expect(hash).not.toContain(token);
    });
  });
  ```

- [ ] 2. 실행: `npx vitest run src/lib/participantToken.test.ts` → import 실패.

- [ ] 3. 구현 `src/lib/participantToken.ts`:

  ```ts
  import { createHash, randomBytes } from "node:crypto";

  /** 서버 전용. 브라우저 코드에서 import하지 않는다. */
  export function generateParticipantToken(): string {
    return randomBytes(24).toString("base64url");
  }

  export function hashParticipantToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
  ```

- [ ] 4. 실행: `npx vitest run` → 전체 통과(약 60개). `npm run typecheck` → 오류 없음.
- [ ] 5. 커밋: `feat: generate and hash participant device tokens`

**Done when:** 전체 테스트와 타입 검사가 통과한다.

> **마일스톤 1 리뷰:** 여기서 코드 리뷰를 한다. 이 시점까지는 화면과 서버가 옛 방식 그대로 동작한다.

---

# 마일스톤 2 — 서버 전환

## Task 13: 데이터베이스 스키마 교체

> **주의:** 이 마이그레이션은 기존 `event_polls`, `event_options`, `participant_slots`, `votes`, `confirmed_event_details` 테이블을 **삭제**한다. 지금 들어 있는 것은 개발 중 만든 시험 데이터뿐이지만, 적용 전에 사용자에게 확인을 받는다.

**Files:**
- Create: `supabase/migrations/20261217090000_availability_grid.sql`
- 적용 대상: Supabase 프로젝트 (`docs/kakao-auth-setup.md`에 적힌 프로젝트)

**Steps:**

- [ ] 1. 마이그레이션 파일 작성:

  ```sql
  -- 후보 투표 방식을 표 방식으로 교체한다. 기존 약속 데이터는 버린다.

  drop function if exists app_list_polls(text);
  drop function if exists app_get_poll(text, text);
  drop function if exists app_save_poll(text, jsonb);
  drop function if exists app_clear_polls(text);
  drop function if exists app_poll_to_json(text);

  alter table if exists event_polls
    drop constraint if exists event_polls_confirmed_option_fk;
  drop table if exists confirmed_event_details;
  drop table if exists votes;
  drop table if exists event_options;
  drop table if exists participant_slots;
  drop table if exists event_polls;
  drop type if exists vote_status;

  create type availability_status as enum ('available', 'maybe');

  create table event_polls (
    id text primary key,
    host_user_id text not null,
    title text not null,
    event_type text,
    expected_count integer not null check (expected_count >= 1),
    status poll_status not null default 'voting',
    start_hour smallint check (start_hour between 0 and 23),
    end_hour smallint check (end_hour between 1 and 24),
    -- 한국 시간 ISO 문자열을 그대로 보관한다. 예: 2026-12-19T19:30:00+09:00
    confirmed_starts_at text,
    confirmed_ends_at text,
    version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check ((start_hour is null) = (end_hour is null)),
    check (start_hour is null or start_hour < end_hour)
  );

  create index event_polls_host_idx
    on event_polls(host_user_id, created_at desc);

  create table poll_dates (
    poll_id text not null references event_polls(id) on delete cascade,
    date date not null,
    primary key (poll_id, date)
  );

  create table participant_slots (
    id text primary key,
    poll_id text not null references event_polls(id) on delete cascade,
    display_name text not null,
    source participant_source not null,
    claim_status participant_claim_status not null default 'unclaimed',
    claim_token_hash text,
    slot_order integer not null default 0,
    created_at timestamptz not null default now(),
    claimed_at timestamptz,
    released_at timestamptz,
    submitted_at timestamptz
  );

  create index participant_slots_poll_sort_idx
    on participant_slots(poll_id, slot_order);

  create table availability (
    poll_id text not null references event_polls(id) on delete cascade,
    participant_slot_id text not null
      references participant_slots(id) on delete cascade,
    date date not null,
    hour smallint not null check (hour between 0 and 23),
    status availability_status not null,
    primary key (participant_slot_id, date, hour)
  );

  create index availability_poll_idx on availability(poll_id);

  alter table event_polls enable row level security;
  alter table poll_dates enable row level security;
  alter table participant_slots enable row level security;
  alter table availability enable row level security;

  create or replace function app_poll_to_json(p_poll_id text)
  returns jsonb
  language sql
  security definer
  set search_path = public
  as $$
    select jsonb_strip_nulls(jsonb_build_object(
      'id', p.id,
      'hostUserId', p.host_user_id,
      'version', p.version,
      'title', p.title,
      'eventType', p.event_type,
      'expectedCount', p.expected_count,
      'status', p.status,
      'timeRange', case
        when p.start_hour is null then null
        else jsonb_build_object('startHour', p.start_hour, 'endHour', p.end_hour)
      end,
      'confirmedStartsAt', p.confirmed_starts_at,
      'confirmedEndsAt', p.confirmed_ends_at,
      'createdAt', p.created_at,
      'updatedAt', p.updated_at
    )) || jsonb_build_object(
      'dates', coalesce((
        select jsonb_agg(to_char(d.date, 'YYYY-MM-DD') order by d.date)
        from poll_dates d
        where d.poll_id = p.id
      ), '[]'::jsonb),
      'participants', coalesce((
        select jsonb_agg(
          jsonb_strip_nulls(jsonb_build_object(
            'id', s.id,
            'name', s.display_name,
            'source', s.source,
            'claimStatus', s.claim_status,
            'claimTokenHash', s.claim_token_hash,
            'slotOrder', s.slot_order,
            'claimedAt', s.claimed_at,
            'releasedAt', s.released_at,
            'submittedAt', s.submitted_at
          ))
          order by s.slot_order, s.id
        )
        from participant_slots s
        where s.poll_id = p.id
      ), '[]'::jsonb),
      'availability', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'participantId', a.participant_slot_id,
            'date', to_char(a.date, 'YYYY-MM-DD'),
            'hour', a.hour,
            'status', a.status
          )
          order by a.participant_slot_id, a.date, a.hour
        )
        from availability a
        where a.poll_id = p.id
      ), '[]'::jsonb)
    )
    from event_polls p
    where p.id = p_poll_id;
  $$;

  create or replace function app_get_poll(p_app_secret text, p_poll_id text)
  returns jsonb
  language plpgsql
  security definer
  set search_path = public
  as $$
  begin
    perform app_validate_secret(p_app_secret);
    return app_poll_to_json(p_poll_id);
  end;
  $$;

  create or replace function app_list_polls_by_host(
    p_app_secret text,
    p_host_user_id text
  )
  returns jsonb
  language plpgsql
  security definer
  set search_path = public
  as $$
  begin
    perform app_validate_secret(p_app_secret);

    return coalesce((
      select jsonb_agg(app_poll_to_json(id) order by created_at desc)
      from event_polls
      where host_user_id = p_host_user_id
    ), '[]'::jsonb);
  end;
  $$;

  -- p_expected_version이 null이면 새 약속을 만든다.
  -- 값이 있으면 그 버전일 때만 저장하고, 아니면 40001 오류를 낸다.
  create or replace function app_save_poll(
    p_app_secret text,
    p_poll jsonb,
    p_expected_version integer
  )
  returns jsonb
  language plpgsql
  security definer
  set search_path = public
  as $$
  declare
    v_poll_id text := p_poll->>'id';
  begin
    perform app_validate_secret(p_app_secret);

    if v_poll_id is null or v_poll_id = '' then
      raise exception 'Poll id is required';
    end if;

    if p_expected_version is null then
      insert into event_polls (
        id, host_user_id, title, event_type, expected_count, status,
        start_hour, end_hour, confirmed_starts_at, confirmed_ends_at
      )
      values (
        v_poll_id,
        p_poll->>'hostUserId',
        p_poll->>'title',
        p_poll->>'eventType',
        (p_poll->>'expectedCount')::integer,
        coalesce(p_poll->>'status', 'voting')::poll_status,
        (p_poll->'timeRange'->>'startHour')::smallint,
        (p_poll->'timeRange'->>'endHour')::smallint,
        p_poll->>'confirmedStartsAt',
        p_poll->>'confirmedEndsAt'
      );
    else
      update event_polls set
        title = p_poll->>'title',
        event_type = p_poll->>'eventType',
        expected_count = (p_poll->>'expectedCount')::integer,
        status = coalesce(p_poll->>'status', 'voting')::poll_status,
        confirmed_starts_at = p_poll->>'confirmedStartsAt',
        confirmed_ends_at = p_poll->>'confirmedEndsAt',
        version = version + 1,
        updated_at = now()
      where id = v_poll_id
        and version = p_expected_version;

      if not found then
        raise exception 'version_conflict' using errcode = '40001';
      end if;
    end if;

    delete from poll_dates where poll_id = v_poll_id;
    delete from participant_slots where poll_id = v_poll_id;

    insert into poll_dates (poll_id, date)
    select v_poll_id, value::date
    from jsonb_array_elements_text(coalesce(p_poll->'dates', '[]'::jsonb));

    insert into participant_slots (
      id, poll_id, display_name, source, claim_status, claim_token_hash,
      slot_order, claimed_at, released_at, submitted_at
    )
    select
      item->>'id',
      v_poll_id,
      item->>'name',
      (item->>'source')::participant_source,
      (item->>'claimStatus')::participant_claim_status,
      item->>'claimTokenHash',
      coalesce((item->>'slotOrder')::integer, ord::integer),
      nullif(item->>'claimedAt', '')::timestamptz,
      nullif(item->>'releasedAt', '')::timestamptz,
      nullif(item->>'submittedAt', '')::timestamptz
    from jsonb_array_elements(coalesce(p_poll->'participants', '[]'::jsonb))
      with ordinality as t(item, ord);

    insert into availability (poll_id, participant_slot_id, date, hour, status)
    select
      v_poll_id,
      item->>'participantId',
      (item->>'date')::date,
      (item->>'hour')::smallint,
      (item->>'status')::availability_status
    from jsonb_array_elements(coalesce(p_poll->'availability', '[]'::jsonb))
      as t(item);

    return app_poll_to_json(v_poll_id);
  end;
  $$;

  revoke all on function app_poll_to_json(text) from public, anon, authenticated;
  grant execute on function app_get_poll(text, text) to anon, authenticated;
  grant execute on function app_list_polls_by_host(text, text) to anon, authenticated;
  grant execute on function app_save_poll(text, jsonb, integer) to anon, authenticated;
  ```

- [ ] 2. 사용자 확인을 받은 뒤 Supabase 대시보드의 SQL Editor에 위 파일 내용을 붙여 넣어 실행한다. (이 저장소에는 Supabase CLI 설정이 없다.)

- [ ] 3. SQL Editor에서 확인:

  ```sql
  select table_name from information_schema.tables
  where table_schema = 'public' order by table_name;
  ```

  기대 결과: `availability`, `event_polls`, `participant_slots`, `poll_dates` 4개. `event_options`, `votes`는 없어야 한다.

- [ ] 4. 커밋: `feat(db): replace option votes with availability grid schema`

**Done when:** 4개 테이블과 3개 함수(`app_get_poll`, `app_list_polls_by_host`, `app_save_poll`)가 존재하고, 옛 테이블이 없다.

> 이 작업 뒤부터 Task 15가 끝날 때까지 **화면은 실행 중 오류가 난다**(옛 화면이 없어진 함수를 부르기 때문). 빌드와 테스트는 계속 통과한다.

---

## Task 14: 저장소와 API 교체

**Files:**
- Modify: `src/lib/supabasePollRepository.ts`, `src/lib/pollRepository.ts`, `src/app/api/polls/route.ts`, `src/app/api/polls/[pollId]/route.ts`
- Create: `src/lib/serverAuth.ts`

**Steps:**

- [ ] 1. `src/lib/serverAuth.ts` 생성:

  ```ts
  import { hashParticipantToken } from "@/lib/participantToken";
  import { createSupabaseServerClient } from "@/lib/supabaseServer";

  /** Authorization 헤더의 카카오 로그인 토큰을 Supabase에 확인한다. */
  export async function getRequestUserId(
    request: Request,
  ): Promise<string | undefined> {
    const header = request.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) return undefined;

    const { data, error } = await createSupabaseServerClient().auth.getUser(token);
    if (error || !data.user) return undefined;

    return data.user.id;
  }

  export function getRequestTokenHash(request: Request): string | undefined {
    const token = request.headers.get("x-participant-token")?.trim();
    return token ? hashParticipantToken(token) : undefined;
  }
  ```

- [ ] 2. `src/lib/supabasePollRepository.ts`를 아래 내용으로 **전체 교체**:

  ```ts
  import { createPollFromInput } from "@/lib/slots";
  import {
    createSupabaseServerClient,
    getSupabaseAppSecret,
  } from "@/lib/supabaseServer";
  import type {
    AvailabilityCell,
    CreatePollInput,
    StoredParticipant,
    StoredPoll,
  } from "@/types/poll";

  const MAX_SAVE_ATTEMPTS = 3;

  export class PollConflictError extends Error {}

  function optionalString(value: unknown): string | undefined {
    return typeof value === "string" && value.length > 0 ? value : undefined;
  }

  function normalizeParticipant(raw: Record<string, unknown>): StoredParticipant {
    return {
      id: String(raw.id),
      name: String(raw.name),
      source: raw.source as StoredParticipant["source"],
      claimStatus: raw.claimStatus as StoredParticipant["claimStatus"],
      claimTokenHash: optionalString(raw.claimTokenHash),
      slotOrder: Number(raw.slotOrder),
      claimedAt: optionalString(raw.claimedAt),
      releasedAt: optionalString(raw.releasedAt),
      submittedAt: optionalString(raw.submittedAt),
    };
  }

  function normalizeCell(raw: Record<string, unknown>): AvailabilityCell {
    return {
      participantId: String(raw.participantId),
      date: String(raw.date),
      hour: Number(raw.hour),
      status: raw.status as AvailabilityCell["status"],
    };
  }

  function normalizePoll(value: unknown): StoredPoll | undefined {
    if (!value || typeof value !== "object") return undefined;

    const raw = value as Record<string, unknown>;
    const list = (key: string) =>
      (Array.isArray(raw[key]) ? raw[key] : []) as Array<Record<string, unknown>>;
    const timeRange = raw.timeRange as StoredPoll["timeRange"] | null | undefined;

    return {
      id: String(raw.id),
      hostUserId: String(raw.hostUserId),
      version: Number(raw.version),
      title: String(raw.title),
      eventType: raw.eventType as StoredPoll["eventType"],
      expectedCount: Number(raw.expectedCount),
      status: raw.status as StoredPoll["status"],
      dates: (Array.isArray(raw.dates) ? raw.dates : []).map(String),
      timeRange: timeRange
        ? {
            startHour: Number(timeRange.startHour),
            endHour: Number(timeRange.endHour),
          }
        : undefined,
      participants: list("participants").map(normalizeParticipant),
      availability: list("availability").map(normalizeCell),
      confirmedStartsAt: optionalString(raw.confirmedStartsAt),
      confirmedEndsAt: optionalString(raw.confirmedEndsAt),
      createdAt: optionalString(raw.createdAt),
      updatedAt: optionalString(raw.updatedAt),
    };
  }

  async function callRpc<T>(
    name: string,
    args: Record<string, unknown>,
  ): Promise<T> {
    const { data, error } = await createSupabaseServerClient().rpc(name, {
      p_app_secret: getSupabaseAppSecret(),
      ...args,
    });

    if (error) {
      if (error.code === "40001" || error.message.includes("version_conflict")) {
        throw new PollConflictError(error.message);
      }
      throw new Error(`${name} failed: ${error.message}`);
    }

    return data as T;
  }

  async function savePoll(
    poll: StoredPoll,
    expectedVersion: number | null,
  ): Promise<StoredPoll> {
    const saved = normalizePoll(
      await callRpc<unknown>("app_save_poll", {
        p_poll: poll,
        p_expected_version: expectedVersion,
      }),
    );

    if (!saved) throw new Error("Supabase returned an invalid poll payload");
    return saved;
  }

  export async function getStoredPoll(
    pollId: string,
  ): Promise<StoredPoll | undefined> {
    return normalizePoll(
      await callRpc<unknown>("app_get_poll", { p_poll_id: pollId }),
    );
  }

  export async function listPollsByHost(
    hostUserId: string,
  ): Promise<StoredPoll[]> {
    const data = await callRpc<unknown>("app_list_polls_by_host", {
      p_host_user_id: hostUserId,
    });

    return (Array.isArray(data) ? data : [])
      .map(normalizePoll)
      .filter((poll): poll is StoredPoll => Boolean(poll));
  }

  export async function createPoll(
    input: CreatePollInput,
    hostUserId: string,
  ): Promise<StoredPoll> {
    return savePoll(createPollFromInput(input, hostUserId), null);
  }

  /**
   * 약속을 읽고, update로 바꾸고, 읽은 버전 그대로일 때만 저장한다.
   * 그 사이 다른 저장이 끼어들었으면 처음부터 다시 한다.
   * update가 undefined를 돌려주면 저장하지 않고 읽은 약속을 그대로 돌려준다.
   */
  export async function updatePoll(
    pollId: string,
    update: (poll: StoredPoll) => StoredPoll | undefined,
  ): Promise<StoredPoll | undefined> {
    for (let attempt = 1; ; attempt += 1) {
      const poll = await getStoredPoll(pollId);
      if (!poll) return undefined;

      const next = update(poll);
      if (!next) return poll;

      try {
        return await savePoll(next, poll.version);
      } catch (error) {
        const canRetry =
          error instanceof PollConflictError && attempt < MAX_SAVE_ATTEMPTS;
        if (!canRetry) throw error;
      }
    }
  }
  ```

- [ ] 3. `src/lib/pollRepository.ts`를 전체 교체:

  ```ts
  export {
    PollConflictError,
    createPoll,
    getStoredPoll,
    listPollsByHost,
    updatePoll,
  } from "@/lib/supabasePollRepository";
  ```

- [ ] 4. `src/app/api/polls/route.ts`를 전체 교체 (전체 삭제 API는 없앤다):

  ```ts
  import { NextResponse } from "next/server";
  import { todayInKst } from "@/lib/dates";
  import { validateCreatePollInput } from "@/lib/pollInput";
  import { createPoll, listPollsByHost } from "@/lib/pollRepository";
  import { getRequestUserId } from "@/lib/serverAuth";
  import { toPublicPoll } from "@/lib/slots";

  export async function GET(request: Request) {
    const userId = await getRequestUserId(request);
    if (!userId) return NextResponse.json({ polls: [] });

    const polls = await listPollsByHost(userId);
    return NextResponse.json({ polls: polls.map(toPublicPoll) });
  }

  export async function POST(request: Request) {
    const userId = await getRequestUserId(request);
    if (!userId) {
      return NextResponse.json({ error: "login_required" }, { status: 401 });
    }

    const body: unknown = await request.json().catch(() => null);
    const validation = validateCreatePollInput(body, todayInKst());
    if (!validation.ok) {
      return NextResponse.json(
        { error: "invalid_input", details: validation.errors },
        { status: 400 },
      );
    }

    const poll = await createPoll(validation.value, userId);
    return NextResponse.json({ poll: toPublicPoll(poll) }, { status: 201 });
  }
  ```

- [ ] 5. `src/app/api/polls/[pollId]/route.ts`를 전체 교체:

  ```ts
  import { NextResponse } from "next/server";
  import {
    generateParticipantToken,
    hashParticipantToken,
  } from "@/lib/participantToken";
  import { getStoredPoll, updatePoll } from "@/lib/pollRepository";
  import { getRequestTokenHash, getRequestUserId } from "@/lib/serverAuth";
  import {
    claimSlotInPoll,
    confirmPollInPoll,
    findParticipantIdByTokenHash,
    releaseSlotInPoll,
    submitAvailabilityInPoll,
    toPublicPoll,
    type SlotError,
  } from "@/lib/slots";
  import type { CellInput, SlotChoice, StoredPoll } from "@/types/poll";

  type RouteContext = { params: Promise<{ pollId: string }> };

  type PatchBody =
    | { action: "claim"; choice: SlotChoice }
    | { action: "submit"; cells: CellInput[] }
    | { action: "release"; participantId: string }
    | { action: "confirm"; startsAt: string; endsAt: string };

  const KST_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+09:00$/;

  const ERROR_STATUS: Record<SlotError, number> = {
    slot_not_found: 404,
    slot_taken: 409,
    name_required: 400,
    forbidden: 403,
  };

  function fail(error: string, status: number) {
    return NextResponse.json({ error }, { status });
  }

  function respond(
    poll: StoredPoll,
    userId: string | undefined,
    tokenHash: string | undefined,
    extra: Record<string, unknown> = {},
  ) {
    return NextResponse.json({
      poll: toPublicPoll(poll),
      viewer: {
        isHost: Boolean(userId) && poll.hostUserId === userId,
        participantId: findParticipantIdByTokenHash(poll, tokenHash),
      },
      ...extra,
    });
  }

  export async function GET(request: Request, context: RouteContext) {
    const { pollId } = await context.params;
    const poll = await getStoredPoll(pollId);
    if (!poll) return fail("poll_not_found", 404);

    return respond(
      poll,
      await getRequestUserId(request),
      getRequestTokenHash(request),
    );
  }

  export async function PATCH(request: Request, context: RouteContext) {
    const { pollId } = await context.params;
    const body = (await request.json().catch(() => null)) as PatchBody | null;
    if (!body) return fail("invalid_body", 400);

    const userId = await getRequestUserId(request);
    let tokenHash = getRequestTokenHash(request);
    const outcome: { error?: SlotError } = {};
    const extra: Record<string, unknown> = {};
    let poll: StoredPoll | undefined;

    if (body.action === "claim") {
      const token = generateParticipantToken();
      const newHash = hashParticipantToken(token);

      poll = await updatePoll(pollId, (current) => {
        const result = claimSlotInPoll(current, body.choice ?? {}, newHash);
        if (!result.ok) {
          outcome.error = result.error;
          return undefined;
        }
        outcome.error = undefined;
        return result.poll;
      });
      tokenHash = newHash;
      extra.participantToken = token;
    } else if (body.action === "submit") {
      const submitHash = tokenHash;
      if (!submitHash) return fail("forbidden", 403);
      if (!Array.isArray(body.cells)) return fail("invalid_body", 400);

      poll = await updatePoll(pollId, (current) => {
        const result = submitAvailabilityInPoll(current, submitHash, body.cells);
        if (!result.ok) {
          outcome.error = result.error;
          return undefined;
        }
        outcome.error = undefined;
        return result.poll;
      });
    } else if (body.action === "release" || body.action === "confirm") {
      if (
        body.action === "confirm" &&
        !(KST_ISO.test(body.startsAt) && KST_ISO.test(body.endsAt))
      ) {
        return fail("invalid_body", 400);
      }

      poll = await updatePoll(pollId, (current) => {
        if (!userId || current.hostUserId !== userId) {
          outcome.error = "forbidden";
          return undefined;
        }
        outcome.error = undefined;
        return body.action === "release"
          ? releaseSlotInPoll(current, body.participantId)
          : confirmPollInPoll(current, body.startsAt, body.endsAt);
      });
    } else {
      return fail("unknown_action", 400);
    }

    if (!poll) return fail("poll_not_found", 404);
    if (outcome.error) return fail(outcome.error, ERROR_STATUS[outcome.error]);

    return respond(poll, userId, tokenHash, extra);
  }
  ```

  설명: `updatePoll`은 충돌 시 `update` 함수를 다시 부르므로, 매 호출 시작에 `outcome.error`를 덮어써서 마지막 시도의 결과만 남긴다.

- [ ] 6. 실행: `npm run typecheck` → 오류 없음. `npx vitest run` → 전체 통과.

- [ ] 7. 개발 서버(`npm run dev`)를 띄우고 확인:

  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/polls/none
  curl -s -X POST http://localhost:3000/api/polls -H "Content-Type: application/json" -d "{}"
  curl -s -o /dev/null -w "%{http_code}\n" -X DELETE http://localhost:3000/api/polls
  ```

  기대 결과: `404`, `{"error":"login_required"}`, `405`.

- [ ] 8. 커밋: `feat(api): host auth, device tokens, and versioned saves`

**Done when:** 타입 검사·테스트가 통과하고, 위 세 요청이 기대한 응답을 돌려준다.

---

## Task 15: 브라우저 쪽 저장소 교체와 옛 코드 제거

**Files:**
- Modify: `src/lib/pollStore.ts`, `src/lib/authStore.ts`, `src/components/PollCreator.tsx`, `src/components/VotePanel.tsx`, `src/components/ResultsPanel.tsx`, `src/components/PollDashboard.tsx`
- Create: `src/lib/participantTokenStore.ts`
- Delete: `src/types/domain.ts`, `src/lib/pollLogic.ts`, `src/lib/recommendation.ts`, `src/lib/notice.ts`, `src/lib/time.ts`

**Steps:**

- [ ] 1. `src/lib/authStore.ts` 끝에 추가:

  ```ts
  export async function getAccessToken(): Promise<string | undefined> {
    const supabase = createSupabaseBrowserClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token;
  }
  ```

- [ ] 2. `src/lib/participantTokenStore.ts` 생성:

  ```ts
  "use client";

  function storageKey(pollId: string): string {
    return `wwm:participant-token:${pollId}`;
  }

  export function loadParticipantToken(pollId: string): string | undefined {
    try {
      return window.localStorage.getItem(storageKey(pollId)) ?? undefined;
    } catch {
      return undefined;
    }
  }

  export function saveParticipantToken(pollId: string, token: string): void {
    try {
      window.localStorage.setItem(storageKey(pollId), token);
    } catch {
      // 저장이 막힌 브라우저에서는 이 화면을 떠나면 수정할 수 없다.
    }
  }

  export function clearParticipantToken(pollId: string): void {
    try {
      window.localStorage.removeItem(storageKey(pollId));
    } catch {
      // 무시
    }
  }
  ```

- [ ] 3. `src/lib/pollStore.ts`를 전체 교체:

  ```ts
  "use client";

  import { getAccessToken } from "@/lib/authStore";
  import {
    loadParticipantToken,
    saveParticipantToken,
  } from "@/lib/participantTokenStore";
  import type {
    CellInput,
    CreatePollInput,
    EventPoll,
    PollViewer,
    SlotChoice,
  } from "@/types/poll";

  export interface PollView {
    poll: EventPoll;
    viewer: PollViewer;
  }

  export class PollRequestError extends Error {
    constructor(
      public readonly code: string,
      public readonly status: number,
      public readonly details: string[] = [],
    ) {
      super(code);
    }
  }

  async function request<T>(
    path: string,
    options: { method?: string; body?: unknown; pollId?: string } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const accessToken = await getAccessToken();
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const participantToken = options.pollId
      ? loadParticipantToken(options.pollId)
      : undefined;
    if (participantToken) headers["X-Participant-Token"] = participantToken;

    const response = await fetch(path, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
      details?: string[];
    };

    if (!response.ok) {
      throw new PollRequestError(
        payload.error ?? "request_failed",
        response.status,
        payload.details,
      );
    }

    return payload as T;
  }

  function patch(pollId: string, body: unknown) {
    return request<PollView & { participantToken?: string }>(
      `/api/polls/${pollId}`,
      { method: "PATCH", body, pollId },
    );
  }

  export async function listMyPolls(): Promise<EventPoll[]> {
    return (await request<{ polls: EventPoll[] }>("/api/polls")).polls;
  }

  export async function getPoll(pollId: string): Promise<PollView | undefined> {
    try {
      return await request<PollView>(`/api/polls/${pollId}`, { pollId });
    } catch (error) {
      if (error instanceof PollRequestError && error.status === 404) {
        return undefined;
      }
      throw error;
    }
  }

  export async function createPoll(input: CreatePollInput): Promise<EventPoll> {
    const payload = await request<{ poll: EventPoll }>("/api/polls", {
      method: "POST",
      body: input,
    });
    return payload.poll;
  }

  export async function claimSlot(
    pollId: string,
    choice: SlotChoice,
  ): Promise<PollView> {
    const { participantToken, ...view } = await patch(pollId, {
      action: "claim",
      choice,
    });
    if (participantToken) saveParticipantToken(pollId, participantToken);
    return view;
  }

  export function submitAvailability(
    pollId: string,
    cells: CellInput[],
  ): Promise<PollView> {
    return patch(pollId, { action: "submit", cells });
  }

  export function releaseSlot(
    pollId: string,
    participantId: string,
  ): Promise<PollView> {
    return patch(pollId, { action: "release", participantId });
  }

  export function confirmPoll(
    pollId: string,
    startsAt: string,
    endsAt: string,
  ): Promise<PollView> {
    return patch(pollId, { action: "confirm", startsAt, endsAt });
  }
  ```

- [ ] 4. 네 화면 컴포넌트를 **임시 내용**으로 교체한다. (마일스톤 3에서 하나씩 채운다.) 각 파일은 기존 export 이름과 props를 유지한다:

  ```tsx
  // src/components/PollCreator.tsx
  "use client";

  export function PollCreator() {
    return (
      <section className="panel">
        <h1>새 약속 만들기</h1>
        <p className="muted">준비 중입니다.</p>
      </section>
    );
  }
  ```

  ```tsx
  // src/components/VotePanel.tsx
  "use client";

  export function VotePanel({ pollId }: { pollId: string }) {
    return (
      <main className="shell">
        <section className="panel">
          <h1>응답 화면 준비 중</h1>
          <p className="muted">{pollId}</p>
        </section>
      </main>
    );
  }
  ```

  ```tsx
  // src/components/ResultsPanel.tsx
  "use client";

  export function ResultsPanel({ pollId }: { pollId: string }) {
    return (
      <main className="shell">
        <section className="panel">
          <h1>결과 화면 준비 중</h1>
          <p className="muted">{pollId}</p>
        </section>
      </main>
    );
  }
  ```

  ```tsx
  // src/components/PollDashboard.tsx
  "use client";

  export function PollDashboard() {
    return (
      <section className="panel">
        <h2>내 약속</h2>
        <p className="muted">준비 중입니다.</p>
      </section>
    );
  }
  ```

- [ ] 5. 옛 파일 삭제:

  ```bash
  git rm src/types/domain.ts src/lib/pollLogic.ts src/lib/recommendation.ts src/lib/notice.ts src/lib/time.ts
  ```

- [ ] 6. 남은 참조가 없는지 확인: `src` 전체에서 `@/types/domain`, `@/lib/pollLogic`, `@/lib/recommendation`, `@/lib/notice`, `@/lib/time`을 검색 → 0건.

- [ ] 7. 실행: `npm run typecheck` → 오류 없음. `npx vitest run` → 전체 통과. `npm run build` → 성공.

- [ ] 8. 커밋: `refactor: switch client store to availability API and remove option voting`

**Done when:** 빌드가 성공하고, 옛 타입·로직 파일이 저장소에 없다.

> **마일스톤 2 리뷰:** 여기서 코드 리뷰를 한다. 특히 (1) 응답에 `hostUserId`·`claimTokenHash`가 새지 않는지, (2) 모임장 전용 동작이 서버에서 막히는지, (3) 충돌 재시도 흐름을 본다.

---

# 마일스톤 3 — 화면

화면 작업은 자동 테스트 대신 브라우저에서 직접 확인한다. 확인은 개발 서버(`npm run dev`)에서 화면 너비 375px(휴대폰)로 한다. 규칙은 이미 테스트된 `src/lib` 함수를 불러 쓰고, 컴포넌트 안에 계산을 새로 쓰지 않는다.

## Task 16: 표 칠하기 컴포넌트

**Files:**
- Create: `src/components/AvailabilityGrid.tsx`
- Modify: `src/app/globals.css`

**Steps:**

- [ ] 1. `src/app/globals.css` 끝에 추가:

  ```css
  .brush-row {
    display: grid;
    gap: 8px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin-bottom: 12px;
  }

  .grid-table {
    display: grid;
    gap: 2px;
    user-select: none;
    -webkit-user-select: none;
  }

  .grid-corner,
  .grid-hour {
    align-items: center;
    color: var(--muted);
    display: flex;
    font-size: 12px;
    justify-content: flex-end;
    padding-right: 6px;
  }

  .grid-day {
    background: var(--surface-strong);
    border: 1px solid var(--line);
    border-radius: 6px;
    cursor: pointer;
    font-size: 12px;
    line-height: 1.3;
    min-height: 44px;
    padding: 4px 2px;
    white-space: pre-line;
  }

  .grid-day.gap-before,
  .grid-cell.gap-before {
    margin-left: 8px;
  }

  .grid-cell {
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 4px;
    min-height: 40px;
    touch-action: none;
  }

  .grid-cell.available {
    background: var(--primary);
    border-color: var(--primary-strong);
  }

  .grid-cell.maybe {
    background: var(--accent);
    border-color: var(--accent);
  }

  .grid-cell.readonly {
    touch-action: auto;
  }

  .grid-hint {
    color: var(--muted);
    font-size: 13px;
    margin: 10px 0 0;
  }
  ```

  핵심은 `.grid-cell`의 `touch-action: none`이다. 칸 위에서 손가락을 끌 때 화면이 스크롤되지 않고 칠해진다. 날짜 머리글과 시간 축에는 걸지 않아서, 그쪽을 잡고 끌면 화면이 스크롤된다.

- [ ] 2. `src/components/AvailabilityGrid.tsx` 생성:

  ```tsx
  "use client";

  import { useEffect, useRef, useState } from "react";
  import type { PointerEvent } from "react";
  import { cellKey, paintCells, type PaintMap } from "@/lib/availability";
  import { formatShortDate, isNextDay } from "@/lib/dates";
  import type { VoteStatus } from "@/types/poll";

  const BRUSHES: Array<{ status: VoteStatus; label: string }> = [
    { status: "available", label: "가능" },
    { status: "maybe", label: "애매" },
    { status: "unavailable", label: "불가" },
  ];

  interface AvailabilityGridProps {
    dates: string[];
    hours: number[];
    /** false면 "날짜만 조율": 시간 축을 숨긴다. */
    showHours: boolean;
    value: PaintMap;
    onChange: (next: PaintMap) => void;
    disabled?: boolean;
  }

  export function AvailabilityGrid({
    dates,
    hours,
    showHours,
    value,
    onChange,
    disabled = false,
  }: AvailabilityGridProps) {
    const [brush, setBrush] = useState<VoteStatus>("available");
    const isPainting = useRef(false);
    const latest = useRef(value);

    useEffect(() => {
      latest.current = value;
    }, [value]);

    function paint(keys: string[]) {
      if (disabled || keys.length === 0) return;
      const next = paintCells(latest.current, keys, brush);
      latest.current = next;
      onChange(next);
    }

    function keyAt(x: number, y: number): string | undefined {
      const element = document.elementFromPoint(x, y);
      return element instanceof HTMLElement ? element.dataset.cell : undefined;
    }

    function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
      const key = (event.target as HTMLElement).dataset.cell;
      if (!key) return;

      event.preventDefault();
      isPainting.current = true;
      paint([key]);
    }

    function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
      if (!isPainting.current) return;

      const key = keyAt(event.clientX, event.clientY);
      if (key && latest.current[key] !== (brush === "unavailable" ? undefined : brush)) {
        paint([key]);
      }
    }

    function stopPainting() {
      isPainting.current = false;
    }

    const columns = `${showHours ? "44px " : ""}repeat(${dates.length}, minmax(36px, 1fr))`;
    const hasGapBefore = (index: number) =>
      index > 0 && !isNextDay(dates[index - 1], dates[index]);

    return (
      <div>
        <div className="brush-row" role="radiogroup" aria-label="칠할 상태">
          {BRUSHES.map((item) => (
            <button
              aria-checked={brush === item.status}
              className={`status-button ${item.status} ${
                brush === item.status ? "selected" : ""
              }`}
              disabled={disabled}
              key={item.status}
              role="radio"
              type="button"
              onClick={() => setBrush(item.status)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="grid-table"
          style={{ gridTemplateColumns: columns }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={stopPainting}
          onPointerCancel={stopPainting}
          onPointerLeave={stopPainting}
        >
          {showHours ? <div className="grid-corner" /> : null}
          {dates.map((date, index) => (
            <button
              aria-label={`${formatShortDate(date)} 전체 칠하기`}
              className={`grid-day ${hasGapBefore(index) ? "gap-before" : ""}`}
              disabled={disabled}
              key={date}
              type="button"
              onClick={() => paint(hours.map((hour) => cellKey(date, hour)))}
            >
              {formatShortDate(date).replace(" ", "\n")}
            </button>
          ))}

          {hours.map((hour) => (
            <div key={hour} style={{ display: "contents" }}>
              {showHours ? <div className="grid-hour">{hour}시</div> : null}
              {dates.map((date, index) => {
                const key = cellKey(date, hour);
                return (
                  <div
                    aria-label={`${formatShortDate(date)}${
                      showHours ? ` ${hour}시` : ""
                    } ${value[key] ?? "unavailable"}`}
                    className={`grid-cell ${value[key] ?? ""} ${
                      hasGapBefore(index) ? "gap-before" : ""
                    }`}
                    data-cell={key}
                    key={key}
                  />
                );
              })}
            </div>
          ))}
        </div>

        <p className="grid-hint">
          칠하지 않은 {showHours ? "시간" : "날짜"}은 불가로 처리됩니다. 날짜를
          누르면 그날 전체가 칠해집니다.
        </p>
      </div>
    );
  }
  ```

  동작 설명:
  - 터치에서는 브라우저가 처음 누른 칸에 포인터를 묶어 두므로, `pointermove`의 대상이 아니라 `elementFromPoint`로 손가락 아래의 칸을 찾는다.
  - `latest` ref는 한 번의 끌기 동안 부모의 상태 갱신을 기다리지 않고 누적해서 칠하기 위한 것이다.

- [ ] 3. 임시 확인: `src/components/VotePanel.tsx`의 임시 내용에 이 표를 `useState`로 물려 띄워 보고(날짜 3개 중 하나는 건너뛴 날짜, 18~23시), 브라우저 개발자 도구의 휴대폰 모드(375px, 터치)에서 확인한 뒤 되돌린다.

  확인 항목:
  - 칸을 누르면 초록, "애매" 붓으로 바꾸면 노랑, "불가" 붓은 지움
  - 칸 위에서 끌면 지나간 칸이 칠해지고 화면은 스크롤되지 않음
  - 날짜 머리글을 누르면 그 열 전체가 칠해짐
  - 건너뛴 날짜 앞에 틈이 보임
  - `showHours={false}`이면 시간 축 없이 한 줄

- [ ] 4. 실행: `npm run typecheck` → 오류 없음.
- [ ] 5. 커밋: `feat(ui): paintable availability grid`

**Done when:** 위 확인 항목이 휴대폰 모드에서 모두 된다.

---

## Task 17: 날짜 선택 달력

**Files:**
- Create: `src/components/DatePicker.tsx`
- Modify: `src/app/globals.css`

**Steps:**

- [ ] 1. `src/app/globals.css` 끝에 추가:

  ```css
  .calendar-head {
    align-items: center;
    display: flex;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  .calendar-grid {
    display: grid;
    gap: 4px;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    user-select: none;
    -webkit-user-select: none;
  }

  .calendar-weekday {
    color: var(--muted);
    font-size: 12px;
    text-align: center;
  }

  .calendar-day {
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 8px;
    min-height: 44px;
    touch-action: none;
  }

  .calendar-day.selected {
    background: var(--primary);
    border-color: var(--primary-strong);
    color: #fff;
  }

  .calendar-day:disabled {
    background: var(--surface-strong);
    color: var(--line);
  }
  ```

- [ ] 2. `src/components/DatePicker.tsx` 생성:

  ```tsx
  "use client";

  import { useRef, useState } from "react";
  import type { PointerEvent } from "react";
  import { addDays, addMonths } from "@/lib/dates";

  const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

  interface DatePickerProps {
    value: string[];
    onChange: (next: string[]) => void;
    /** 고를 수 있는 첫 날짜와 마지막 날짜 (포함). */
    min: string;
    max: string;
    limit: number;
  }

  function monthStart(date: string): string {
    return `${date.slice(0, 7)}-01`;
  }

  function daysOfMonth(start: string): Array<string | undefined> {
    const leading = new Date(`${start}T00:00:00Z`).getUTCDay();
    const days: Array<string | undefined> = Array.from({ length: leading });

    for (let day = start; day.slice(0, 7) === start.slice(0, 7); day = addDays(day, 1)) {
      days.push(day);
    }

    return days;
  }

  export function DatePicker({ value, onChange, min, max, limit }: DatePickerProps) {
    const [month, setMonth] = useState(monthStart(min));
    /** 끌기 중이면 "add" 또는 "remove". */
    const dragMode = useRef<"add" | "remove" | undefined>(undefined);
    const latest = useRef(value);
    latest.current = value;

    function apply(date: string, mode: "add" | "remove") {
      const current = latest.current;
      const has = current.includes(date);
      let next = current;

      if (mode === "add" && !has && current.length < limit) {
        next = [...current, date].sort();
      } else if (mode === "remove" && has) {
        next = current.filter((item) => item !== date);
      }

      if (next !== current) {
        latest.current = next;
        onChange(next);
      }
    }

    function dateAt(x: number, y: number): string | undefined {
      const element = document.elementFromPoint(x, y);
      if (!(element instanceof HTMLButtonElement) || element.disabled) {
        return undefined;
      }
      return element.dataset.date;
    }

    function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
      const date = dateAt(event.clientX, event.clientY);
      if (!date) return;

      event.preventDefault();
      dragMode.current = latest.current.includes(date) ? "remove" : "add";
      apply(date, dragMode.current);
    }

    function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
      if (!dragMode.current) return;
      const date = dateAt(event.clientX, event.clientY);
      if (date) apply(date, dragMode.current);
    }

    function stop() {
      dragMode.current = undefined;
    }

    const [year, monthNumber] = month.split("-").map(Number);
    const canGoBack = month > monthStart(min);
    const canGoForward = month < monthStart(max);

    return (
      <div>
        <div className="calendar-head">
          <button
            aria-label="이전 달"
            className="button secondary compact"
            disabled={!canGoBack}
            type="button"
            onClick={() => setMonth(addMonths(month, -1))}
          >
            ‹
          </button>
          <strong>
            {year}년 {monthNumber}월
          </strong>
          <button
            aria-label="다음 달"
            className="button secondary compact"
            disabled={!canGoForward}
            type="button"
            onClick={() => setMonth(addMonths(month, 1))}
          >
            ›
          </button>
        </div>

        <div
          className="calendar-grid"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={stop}
          onPointerCancel={stop}
          onPointerLeave={stop}
        >
          {WEEKDAYS.map((weekday) => (
            <div className="calendar-weekday" key={weekday}>
              {weekday}
            </div>
          ))}
          {daysOfMonth(month).map((date, index) =>
            date ? (
              <button
                aria-pressed={value.includes(date)}
                className={`calendar-day ${value.includes(date) ? "selected" : ""}`}
                data-date={date}
                disabled={date < min || date > max}
                key={date}
                type="button"
              >
                {Number(date.slice(8))}
              </button>
            ) : (
              <div key={`blank-${index}`} />
            ),
          )}
        </div>

        <p className="grid-hint">
          {value.length} / {limit}일 선택됨. 날짜를 누르거나 끌어서 고르세요.
        </p>
      </div>
    );
  }
  ```

  동작 설명:
  - 처음 누른 날짜가 선택 안 된 날짜면 끄는 동안 "추가", 선택된 날짜면 "제거"로 동작한다.
  - 버튼의 `onClick`을 쓰지 않고 포인터 이벤트만 쓰므로 한 번 누르기도 `pointerdown`에서 처리된다. 키보드 사용자는 이 단계에서 고려하지 않는다(휴대폰 전용 화면).

- [ ] 3. 임시 확인: `PollCreator.tsx` 임시 내용에 물려 띄운 뒤 되돌린다. `min`은 `todayInKst()`, `max`는 `addMonths(today, 3)`, `limit`은 `MAX_POLL_DATES`.

  확인 항목:
  - 날짜를 누르면 선택, 다시 누르면 해제
  - 끌면 지나간 날짜가 한 번에 선택됨
  - 띄엄띄엄 고를 수 있음
  - 7개를 넘으면 더 선택되지 않음
  - 어제 이전과 3개월 뒤 이후는 눌리지 않음
  - 달을 넘기면 선택이 유지됨

- [ ] 4. 실행: `npm run typecheck` → 오류 없음.
- [ ] 5. 커밋: `feat(ui): multi-select calendar for poll dates`

**Done when:** 위 확인 항목이 모두 된다.

---

## Task 18: 약속 만들기 화면

**Files:**
- Modify: `src/components/PollCreator.tsx`, `src/app/polls/new/page.tsx`

**Steps:**

- [ ] 1. `PollCreator.tsx`를 다시 작성한다. 상태와 흐름:

  | 상태 | 초기값 | 설명 |
  |---|---|---|
  | `title` | `""` | 약속 이름 |
  | `namesText` | `""` | 참여자 이름. `<textarea>`, 줄바꿈·쉼표 구분 |
  | `expectedCount` | `""` | 비워 두면 이름 수를 쓴다 |
  | `dates` | `[]` | `DatePicker`의 값 |
  | `useTime` | `true` | "시간까지 조율" 체크박스 |
  | `startHour`, `endHour` | `18`, `23` | `<select>`. 시작은 0~23, 종료는 1~24 |
  | `errors` | `[]` | `PollInputError[]` |
  | `currentUser`, `isAuthLoading`, `isCreating` | 기존과 동일 | |

  핵심 코드:

  ```tsx
  const today = useMemo(() => todayInKst(), []);
  const names = useMemo(() => parseParticipantNames(namesText), [namesText]);

  async function handleCreate() {
    if (isCreating) return;
    if (!currentUser) {
      await signInWithKakao("/polls/new");
      return;
    }

    const validation = validateCreatePollInput(
      {
        title,
        expectedCount: Number(expectedCount) || Math.max(names.length, 1),
        participantNames: names,
        dates,
        timeRange: useTime ? { startHour, endHour } : undefined,
      },
      today,
    );

    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }

    setErrors([]);
    setIsCreating(true);
    try {
      const poll = await createPoll(validation.value);
      router.push(`/polls/${poll.id}`);
    } catch (error) {
      setErrors(
        error instanceof PollRequestError
          ? (error.details as PollInputError[])
          : [],
      );
    } finally {
      setIsCreating(false);
    }
  }
  ```

  화면 구성 (위에서 아래로):
  1. 약속 이름 입력
  2. 참여자 이름 `<textarea>` — 안내문 "단톡방 이름을 그대로 붙여 넣으세요. 줄바꿈이나 쉼표로 구분합니다." 아래에 `{names.length}명 인식됨` 표시
  3. 전체 인원 입력 — placeholder에 `names.length` 표시, 안내문 "이름을 다 모르면 전체 인원만 적어도 됩니다."
  4. `<DatePicker value={dates} onChange={setDates} min={today} max={addMonths(today, MAX_MONTHS_AHEAD)} limit={MAX_POLL_DATES} />`
  5. "시간까지 조율" 체크박스. 켜져 있으면 시작·종료 시간 `<select>` 두 개
  6. `errors`가 있으면 `POLL_INPUT_ERROR_TEXT[error]`를 한 줄씩 표시 (`color: var(--danger)`)
  7. 로그인 안 된 경우 기존 "카카오 로그인이 필요합니다" 배너
  8. "링크 만들기" 버튼

  없앨 것: 기본으로 채워져 있던 예시 값("고등학교 친구 술약속" 등), "데모 카카오 계정" 문구, 후보 입력 줄, "후보 추가" 버튼, 모임 유형 선택(1단계에서 쓰지 않음).

- [ ] 2. `src/app/polls/new/page.tsx`에서 동작하지 않는 "카카오 로그인" 버튼과 가짜 "생성 후 공유 문구" 영역을 지우고 `PollCreator`만 남긴다.

- [ ] 3. 브라우저 확인 (카카오 로그인 상태):
  - 아무것도 안 넣고 "링크 만들기" → 이름·날짜 오류 문구
  - 이름 "민수, 지영\n현우" 붙여넣기 → "3명 인식됨"
  - 날짜 2개(띄엄띄엄), 18~23시 → 만들면 `/polls/<id>`로 이동
  - "시간까지 조율"을 끄고 만들기 → 성공
  - 로그아웃 상태에서 누르면 카카오 로그인으로 이동

- [ ] 4. Supabase SQL Editor에서 확인: `select id, host_user_id, start_hour, end_hour, version from event_polls order by created_at desc limit 2;` → `host_user_id`가 채워져 있고, 시간을 끈 약속은 `start_hour`가 null.

- [ ] 5. 실행: `npm run typecheck`, `npm run build` → 성공.
- [ ] 6. 커밋: `feat(ui): create polls with pasted names, date picker, and time range`

**Done when:** 로그인한 모임장이 띄엄띄엄한 날짜로 약속을 만들 수 있고, DB에 모임장 정보와 함께 저장된다.

---

## Task 19: 응답 화면

**Files:**
- Modify: `src/components/VotePanel.tsx`

**Steps:**

- [ ] 1. `VotePanel.tsx`를 다시 작성한다. 카카오 로그인 관련 코드는 전부 없앤다.

  상태: `view?: PollView`, `isLoading`, `name`, `paint: PaintMap`, `isSaving`, `savedAt?: number`, `error?: string`, `copyLabel`.

  핵심 코드:

  ```tsx
  const poll = view?.poll;
  const myId = view?.viewer.participantId;
  const me = poll?.participants.find((item) => item.id === myId);
  const hours = useMemo(() => (poll ? getPollHours(poll) : []), [poll]);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      const next = await getPoll(pollId);
      setView(next);
      if (next?.viewer.participantId) {
        setPaint(toPaintMap(next.poll, next.viewer.participantId));
      }
      setIsLoading(false);
    }
    void load();
  }, [pollId]);

  const CLAIM_ERROR_TEXT: Record<string, string> = {
    slot_taken: "방금 다른 분이 이 이름을 골랐습니다. 다시 확인해 주세요.",
    name_required: "이름을 입력해 주세요.",
  };

  async function handleClaim(mode: SlotChoice["mode"], slotId?: string) {
    setError(undefined);
    try {
      setView(await claimSlot(pollId, { mode, slotId, name }));
      setPaint({});
    } catch (caught) {
      const code = caught instanceof PollRequestError ? caught.code : "";
      setError(CLAIM_ERROR_TEXT[code] ?? "선택하지 못했습니다. 다시 시도해 주세요.");
      if (code === "slot_taken") setView(await getPoll(pollId));
    }
  }

  async function handleSubmit() {
    setIsSaving(true);
    setError(undefined);
    try {
      setView(await submitAvailability(pollId, fromPaintMap(paint)));
      setSavedAt(Date.now());
    } catch (caught) {
      const forbidden =
        caught instanceof PollRequestError && caught.status === 403;
      if (forbidden) clearParticipantToken(pollId);
      setError(
        forbidden
          ? "이 기기에서는 더 이상 수정할 수 없습니다. 모임장에게 자리 해제를 요청해 주세요."
          : "저장하지 못했습니다. 다시 시도해 주세요.",
      );
      if (forbidden) setView(await getPoll(pollId));
    } finally {
      setIsSaving(false);
    }
  }
  ```

  화면 구성:
  1. 상단: 약속 이름, "결과" 링크
  2. 확정된 약속이면(`poll.status === "confirmed"`) 배너: "확정: {formatKstDateTime(confirmedStartsAt)}" (날짜만 조율이면 `formatKoreanDate`)
  3. 공유 링크 복사 상자 (기존 유지)
  4. **내 자리가 없을 때** (`!me`):
     - 제목 "누구신가요?"
     - 선택 안 된 자리(`claimStatus === "unclaimed"`) 버튼 목록. `host_entered`와 이름이 채워진 자리는 누르면 바로 `handleClaim("existing", slot.id)`
     - 이름 입력칸 + "빈 자리로 들어가기"(빈 자리가 있으면 첫 번째 `empty_slot`에 `handleClaim("empty", slot.id)`, 없으면 `handleClaim("new")`)
     - 이미 선택된 자리는 흐리게 표시하고 누를 수 없게
     - 안내문: "내 이름이 이미 선택되어 있거나 기기를 바꿨다면 모임장에게 자리 해제를 요청해 주세요."
  5. **내 자리가 있을 때**:
     - "{me.name}님, 되는 시간을 칠해 주세요"
     - `<AvailabilityGrid dates={poll.dates} hours={hours} showHours={Boolean(poll.timeRange)} value={paint} onChange={setPaint} disabled={isSaving} />`
     - "제출" 버튼(`me.submittedAt`이 있으면 "수정 저장")
     - 저장 직후: "저장했습니다." + "결과 보기" 링크
  6. `error`가 있으면 표시

- [ ] 2. 브라우저 확인 (로그아웃 상태의 시크릿 창, 휴대폰 모드):
  - 링크를 열면 로그인 요구 없이 이름 목록이 보임
  - 이름을 누르면 표가 나옴
  - 칠하고 제출 → "저장했습니다."
  - 새로고침 → 칠한 내용이 그대로, 버튼은 "수정 저장"
  - 다른 시크릿 창에서 같은 링크 → 방금 고른 이름은 선택 불가
  - 이름을 입력하고 빈 자리로 들어가기 → 그 이름으로 참여
  - 날짜만 조율 약속에서는 한 줄짜리 표

- [ ] 3. 동시 제출 확인: 창 두 개에서 서로 다른 이름으로 들어가 거의 동시에 제출한 뒤, Supabase SQL Editor에서 `select participant_slot_id, count(*) from availability where poll_id = '<id>' group by 1;` → 두 사람의 응답이 모두 있음.

- [ ] 4. 실행: `npm run typecheck`, `npm run build` → 성공.
- [ ] 5. 커밋: `feat(ui): login-free voting with paintable grid`

**Done when:** 로그인 없이 이름 선택 → 칠하기 → 제출 → 같은 기기에서 수정이 되고, 동시 제출에서 응답이 사라지지 않는다.

---

## Task 20: 결과 화면 — 추천과 겹침 표

**Files:**
- Create: `src/components/HeatmapGrid.tsx`
- Modify: `src/components/ResultsPanel.tsx`, `src/app/globals.css`

**Steps:**

- [ ] 1. `src/app/globals.css` 끝에 추가:

  ```css
  .block-card {
    border: 1px solid var(--line);
    border-radius: 8px;
    display: grid;
    gap: 4px;
    padding: 12px;
  }

  .block-card.best {
    border-color: var(--primary);
  }

  .block-tag {
    color: var(--primary-strong);
    font-weight: 700;
  }

  .block-tag.partial {
    color: var(--danger);
  }

  .heat-cell {
    border: 1px solid var(--line);
    border-radius: 4px;
    min-height: 32px;
  }
  ```

- [ ] 2. `src/components/HeatmapGrid.tsx` 생성:

  ```tsx
  import { cellKey } from "@/lib/availability";
  import { formatShortDate, isNextDay } from "@/lib/dates";

  interface HeatmapGridProps {
    dates: string[];
    hours: number[];
    showHours: boolean;
    /** 칸 열쇠 → 0~1 */
    ratios: Record<string, number>;
  }

  export function HeatmapGrid({ dates, hours, showHours, ratios }: HeatmapGridProps) {
    const columns = `${showHours ? "44px " : ""}repeat(${dates.length}, minmax(36px, 1fr))`;
    const gap = (index: number) =>
      index > 0 && !isNextDay(dates[index - 1], dates[index]) ? "gap-before" : "";

    return (
      <div className="grid-table" style={{ gridTemplateColumns: columns }}>
        {showHours ? <div className="grid-corner" /> : null}
        {dates.map((date, index) => (
          <div className={`grid-day ${gap(index)}`} key={date}>
            {formatShortDate(date).replace(" ", "\n")}
          </div>
        ))}
        {hours.map((hour) => (
          <div key={hour} style={{ display: "contents" }}>
            {showHours ? <div className="grid-hour">{hour}시</div> : null}
            {dates.map((date, index) => {
              const ratio = ratios[cellKey(date, hour)] ?? 0;
              return (
                <div
                  aria-label={`${formatShortDate(date)}${
                    showHours ? ` ${hour}시` : ""
                  } 가능 비율 ${Math.round(ratio * 100)}%`}
                  className={`heat-cell ${gap(index)}`}
                  key={cellKey(date, hour)}
                  style={{ background: `rgba(31, 143, 116, ${ratio})` }}
                />
              );
            })}
          </div>
        ))}
      </div>
    );
  }
  ```

- [ ] 3. `ResultsPanel.tsx`를 다시 작성한다(이 작업에서는 추천과 겹침 표까지).

  상태: `view?: PollView`, `isLoading`, `minHours` (기본 `1`).

  핵심 코드:

  ```tsx
  const poll = view?.poll;
  const hasTime = Boolean(poll?.timeRange);
  const hours = useMemo(() => (poll ? getPollHours(poll) : []), [poll]);
  const recommendation = useMemo(
    () => (poll ? recommendBlocks(poll, minHours) : undefined),
    [poll, minHours],
  );
  const ratios = useMemo(() => (poll ? summarizeCells(poll) : {}), [poll]);
  const top = recommendation?.blocks.slice(0, 3) ?? [];
  ```

  화면 구성:
  1. 상단: 약속 이름, "결과" 또는 "확정됨", "응답하기" 링크(`/polls/{id}`)
  2. 요약 한 줄: `응답 {respondents.length}명 · 미응답 {missing.length}명`
  3. 추천 영역
     - `hasTime`이면 "최소 모임 길이" `<select>` (1, 2, 3, 4시간 중 `hours.length` 이하만)
     - 응답자가 0명: "아직 응답한 사람이 없습니다."
     - 추천이 0개(응답은 있음): "조건에 맞는 시간이 없습니다. 최소 모임 길이를 줄여 보세요."
     - `requiresHostChoice`이면 안내: "순위가 같은 시간이 여럿입니다. 모임장이 골라 주세요."
     - `top`의 각 구간을 `.block-card`로 표시 (첫 번째는 `.best`):

       ```tsx
       <strong>{formatBlockTitle(block, hasTime)}</strong>
       <span className={`block-tag ${block.unavailable.length ? "partial" : ""}`}>
         {formatBlockTag(block)}
       </span>
       <span className="muted">
         예상 참석 {formatExpectedAttendance(block)} / 응답자{" "}
         {recommendation.respondents.length}명 · 가능 {block.available.length} · 애매{" "}
         {block.maybe.length} · 불가 {block.unavailable.length}
         {recommendation.missing.length
           ? ` · 미응답 ${recommendation.missing.length}명`
           : ""}
       </span>
       {block.maybe.length ? (
         <span className="muted">
           애매: {block.maybe.map((item) => item.name).join(", ")}
         </span>
       ) : null}
       ```
  4. 겹침 표: `<HeatmapGrid dates={poll.dates} hours={hours} showHours={hasTime} ratios={ratios} />` + 안내문 "색이 진할수록 많이 모일 수 있는 시간입니다."

- [ ] 4. 브라우저 확인 (Task 19에서 만든 응답이 있는 약속):
  - 추천이 최대 3개, 첫 번째에 테두리 강조
  - 전원 가능한 시간이 있으면 "전원 가능"이 맨 위
  - 한 명만 안 되는 시간은 "○○만 불가"
  - 최소 모임 길이를 2시간으로 바꾸면 1시간짜리 구간이 사라지고 즉시 다시 계산됨
  - 미응답자가 있으면 각 추천에 "미응답 N명"
  - 겹침 표에서 많이 겹친 칸이 진함

- [ ] 5. 실행: `npm run typecheck`, `npm run build` → 성공.
- [ ] 6. 커밋: `feat(ui): recommended blocks and overlap heatmap`

**Done when:** 응답이 있는 약속에서 추천 구간과 겹침 표가 올바르게 보이고, 모임 길이를 바꾸면 즉시 다시 계산된다.

---

## Task 21: 결과 화면 — 미응답자, 자리 해제, 확정

**Files:**
- Modify: `src/components/ResultsPanel.tsx`

**Steps:**

- [ ] 1. `ResultsPanel.tsx`에 상태를 추가한다: `baseUrl`(`window.location.origin`, `useEffect`에서 설정), `reminder`(편집 가능한 독촉 문구), `confirmDraft?: { date: string; start: string; end: string }`, `notice`(편집 가능한 공지문), `copied?: "reminder" | "notice"`.

- [ ] 2. 미응답자 영역 (미응답자가 있을 때만 표시):

  ```tsx
  const pollUrl = `${baseUrl}/polls/${pollId}`;
  const missing = recommendation?.missing ?? [];
  const missingKey = missing.map((item) => item.id).join(",");

  // 미응답자 구성이 바뀔 때만 문구를 새로 만든다. 모임장이 고친 내용을 덮어쓰지 않는다.
  useEffect(() => {
    if (!poll || !baseUrl) return;
    setReminder(buildReminderMessage({ title: poll.title, missing, url: pollUrl }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingKey, baseUrl, poll?.title]);

  async function copy(kind: "reminder" | "notice", text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(kind);
    window.setTimeout(() => setCopied(undefined), 1400);
  }
  ```

  화면: 제목 "아직 응답 안 한 사람", `describeMissing(missing)`, `<textarea value={reminder} onChange=... rows={4} />`, "독촉 메시지 복사" 버튼(`copied === "reminder"`이면 "복사됨"), "문구 다시 만들기" 버튼(자동 문구로 되돌림).

- [ ] 3. 참여자 목록 영역: 각 자리의 이름과 상태("응답함" / "선택됨" / "미선택"). `view.viewer.isHost`이고 `claimStatus === "claimed"`인 자리에는 "자리 해제" 버튼:

  ```tsx
  async function handleRelease(participant: Participant) {
    const ok = window.confirm(
      `${participant.name} 자리를 해제할까요? 이 자리의 응답이 지워지고 다시 선택할 수 있게 됩니다.`,
    );
    if (!ok) return;
    setView(await releaseSlot(pollId, participant.id));
  }
  ```

- [ ] 4. 확정 (모임장에게만 보임). 각 추천 카드에 "이 시간으로 확정" 버튼을 추가한다:

  ```tsx
  function startConfirm(block: RecommendedBlock) {
    setConfirmDraft({
      date: block.date,
      start: `${String(block.startHour).padStart(2, "0")}:00`,
      end: block.endHour === 24 ? "23:59" : `${String(block.endHour).padStart(2, "0")}:00`,
    });
  }

  async function handleConfirm() {
    if (!poll || !confirmDraft) return;
    const { date, start, end } = confirmDraft;

    const [startsAt, endsAt] = poll.timeRange
      ? [`${date}T${start}:00+09:00`, `${date}T${end}:00+09:00`]
      : [toKstIso(date, 0), toKstIso(date, 24)];

    if (startsAt >= endsAt) return;
    setView(await confirmPoll(pollId, startsAt, endsAt));
    setConfirmDraft(undefined);
  }
  ```

  `confirmDraft`가 있으면 확인 상자를 보여 준다: 날짜(`formatKoreanDate`), 시간이 있는 약속이면 시작·종료 `<input type="time">` 두 개(직접 수정 가능 — "19:30" 같은 시각을 넣을 수 있다), "확정" / "취소" 버튼. 날짜만 조율 약속이면 시간 입력 없이 날짜만 보여 준다.

- [ ] 5. 확정 공지문 영역 (`poll.status === "confirmed"`일 때만 표시):

  ```tsx
  useEffect(() => {
    if (!poll?.confirmedStartsAt || !poll.confirmedEndsAt || !baseUrl) return;
    const { available } = listAttendees(
      poll,
      poll.confirmedStartsAt,
      poll.confirmedEndsAt,
    );
    setNotice(
      buildConfirmNotice({
        title: poll.title,
        startsAt: poll.confirmedStartsAt,
        endsAt: poll.confirmedEndsAt,
        hasTime: Boolean(poll.timeRange),
        attendeeNames: available.map((item) => item.name),
        url: pollUrl,
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll?.confirmedStartsAt, poll?.confirmedEndsAt, baseUrl]);
  ```

  화면: 제목 "확정 공지문", 편집 가능한 `<textarea>`, "공지문 복사" 버튼.

- [ ] 6. 모임장이 아닌 사람에게는 "자리 해제"와 "이 시간으로 확정" 버튼이 보이지 않는다. 로그인하지 않은 방문자에게는 화면 맨 아래에 작은 링크 "모임장이신가요? 카카오 로그인" (`signInWithKakao(`/polls/${pollId}/results`)`).

- [ ] 7. 브라우저 확인:
  - (모임장 로그인) 미응답자 이름과 독촉 문구가 보이고, 문구를 고친 뒤 복사하면 고친 내용이 복사됨
  - 이름 없는 빈 자리는 "외 N명"
  - "자리 해제" → 확인 창 → 그 자리가 "미선택"으로 바뀌고, 응답 화면에서 다시 선택 가능. 풀린 기기에서 제출하면 "모임장에게 요청" 안내
  - "이 시간으로 확정" → 시작 시각을 19:30으로 고쳐 확정 → 상단이 "확정됨", 공지문에 "19:30~" 표시
  - (로그아웃한 시크릿 창) 결과는 보이지만 "자리 해제", "확정" 버튼 없음
  - 서버 확인: 로그아웃 상태에서 직접 요청하면 거부됨

    ```bash
    curl -s -X PATCH http://localhost:3000/api/polls/<id> -H "Content-Type: application/json" -d "{\"action\":\"confirm\",\"startsAt\":\"2026-12-19T19:00:00+09:00\",\"endsAt\":\"2026-12-19T21:00:00+09:00\"}"
    ```

    기대 결과: `{"error":"forbidden"}`

- [ ] 8. 실행: `npm run typecheck`, `npm run build` → 성공.
- [ ] 9. 커밋: `feat(ui): reminders, slot release, and confirmation for hosts`

**Done when:** 모임장이 독촉 문구를 고쳐 복사하고, 자리를 풀고, 시각을 고쳐 확정하고, 공지문을 복사할 수 있다. 모임장이 아닌 사람은 이 동작을 화면과 서버 양쪽에서 할 수 없다.

---

## Task 22: 내 약속 목록

**Files:**
- Modify: `src/components/PollDashboard.tsx`

**Steps:**

- [ ] 1. `PollDashboard.tsx`를 다시 작성한다:
  - `getCurrentUser()`로 로그인 여부 확인. 로그인하지 않았으면 "카카오 로그인하면 내가 만든 약속이 여기에 보입니다." + 로그인 버튼
  - 로그인했으면 `listMyPolls()` 결과를 목록으로. 각 항목은 `/polls/{id}/results` 링크이고 다음을 보여 준다:
    - 약속 이름
    - 날짜 요약: `formatShortDate(dates[0])`, 2개 이상이면 `외 ${dates.length - 1}일`
    - `확정됨` 또는 `응답 {submittedAt이 있는 자리 수} / {participants.length}명`
  - 약속이 없으면 "아직 만든 약속이 없습니다."
  - **"데모 초기화" 버튼은 만들지 않는다** (서버의 전체 삭제 API를 없앴다).

- [ ] 2. 브라우저 확인:
  - 로그인 상태: 내가 만든 약속만 보임
  - 로그아웃 상태: 약속 목록 대신 로그인 안내
  - 다른 카카오 계정으로 로그인: 앞 계정의 약속이 보이지 않음 (계정이 하나뿐이면 이 항목은 배포 후 확인으로 미룬다)

- [ ] 3. 실행: `npm run typecheck`, `npm run build`, `npx vitest run` → 모두 성공.
- [ ] 4. 커밋: `feat(ui): list only the host's own polls`

**Done when:** 홈 화면에 로그인한 모임장 본인의 약속만 보인다.

> **마일스톤 3 리뷰:** 여기서 코드 리뷰를 한다.

---

# 마일스톤 4 — 배포와 실기기 확인

## Task 23: 문서 정리

**Files:**
- Modify: `README.md`, `docs/mvp-decisions.md`, `docs/mvp-spec.md`, `docs/data-model.md`, `docs/architecture.md`, `docs/open-questions.md`, `.env.example`

**Steps:**

- [ ] 1. 옛 문서 다섯 개(`mvp-decisions.md`, `mvp-spec.md`, `data-model.md`, `architecture.md`, `open-questions.md`)의 제목 바로 아래에 한 줄을 넣는다:

  ```markdown
  > 이 문서는 초기 설계 기록입니다. 현재 기준은 [prd.md](prd.md)입니다.
  ```

- [ ] 2. `README.md`의 "MVP 기준"을 `docs/prd.md`의 Solution 요약으로 바꾸고, "시작 명령"에 `npm test`와 `npm run typecheck`를 추가하고, 낡은 "폴더 구조"와 "다음 구현 순서"를 지운다.

- [ ] 3. `.env.example`에서 쓰지 않는 `DATABASE_URL`, `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`, `KAKAO_REDIRECT_URI`, `APP_BASE_URL`을 지운다. (`src` 전체에서 `process.env.`를 검색해 실제로 쓰는 세 개 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_APP_SECRET`만 남는지 확인한다.)

- [ ] 4. 커밋: `docs: point legacy docs to the PRD and trim env example`

**Done when:** 옛 문서가 PRD를 가리키고, README가 현재 동작을 설명한다.

---

## Task 24: 배포

계정이 필요한 단계는 사용자가 직접 한다.

**Files:**
- Modify: `docs/kakao-auth-setup.md`

**Steps:**

- [ ] 1. (사용자) GitHub에 저장소를 올리고 Vercel에서 프로젝트를 만든다. 환경 변수 세 개를 등록한다: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_APP_SECRET`. 값은 로컬 `.env.local`과 같다.

- [ ] 2. (사용자) Supabase 대시보드 → Authentication → URL Configuration:
  - Site URL을 배포 주소로 설정
  - Redirect URLs에 `https://<배포 주소>/auth/callback` 추가 (`http://localhost:3000/auth/callback`은 유지)

  카카오 개발자 콘솔의 Redirect URI는 Supabase 주소(`.../auth/v1/callback`)이므로 바꾸지 않는다.

- [ ] 3. `docs/kakao-auth-setup.md`의 "Supabase Dashboard" 항목에 배포 주소의 Redirect URL을 추가한다.

- [ ] 4. 배포 주소에서 확인:
  - 카카오 로그인 → 약속 생성 → 링크 복사
  - 로그아웃한 다른 브라우저에서 링크 열기 → 응답 → 결과
  - `https://<배포 주소>/api/polls`를 로그인 없이 열면 `{"polls":[]}`

- [ ] 5. 커밋: `docs: add production redirect URL to auth setup`

**Done when:** 배포 주소에서 약속 생성부터 응답, 결과 확인까지 된다.

---

## Task 25: 실기기 확인

핵심 가설("휴대폰에서 표를 칠하는 것이 견딜 만한가")을 실험 전에 직접 확인한다. 안드로이드와 아이폰 각 1대 이상, **카카오톡 채팅방에 링크를 보내 카카오톡 안에서 열어서** 확인한다.

**Steps:**

- [ ] 1. 7일 × 18~23시 약속을 만들고 링크를 카카오톡 "나와의 채팅"에 보낸 뒤, 각 기기에서 열어 아래를 확인한다:

  | 확인 항목 | 안드로이드 | 아이폰 |
  |---|---|---|
  | 로그인 요구 없이 이름 목록이 보인다 | | |
  | 7일이 가로 스크롤 없이 한 화면에 들어온다 | | |
  | 칸을 눌러 칠할 수 있고, 손가락에 비해 칸이 너무 작지 않다 | | |
  | 칸 위에서 끌면 칠해지고 화면이 따라 움직이지 않는다 | | |
  | 날짜 머리글이나 시간 축을 잡고 끌면 화면이 스크롤된다 | | |
  | 날짜 머리글을 누르면 그날 전체가 칠해진다 | | |
  | 제출 후 카카오톡을 완전히 닫았다가 링크를 다시 열면 내 응답이 남아 있고 수정된다 | | |
  | 독촉 메시지 복사 후 채팅방에 붙여 넣으면 줄바꿈이 유지된다 | | |
  | 처음 링크를 열어 제출까지 걸린 시간 (목표: 30초 안팎) | | |

- [ ] 2. 문제가 있으면 원인과 함께 기록하고, 고친 뒤 이 표를 다시 채운다. 특히 "카카오톡을 닫았다가 다시 열면 응답이 남아 있다"가 실패하면 기기 토큰을 브라우저 저장소에 두는 방식 자체를 재검토해야 하므로, 실험을 시작하지 않고 사용자와 상의한다.

- [ ] 3. `docs/prd.md`의 "수요 검증 (실험)" 절차대로 실제 모임 3곳에서 실험을 시작한다.

**Done when:** 위 표의 모든 항목이 두 기기에서 통과한다.

---

## 작업 의존 관계

```text
Task 1 ─ 2 ─ 3 ─ 4
             ├── 5 ─ 6 ─ 7 ─┐
             │    └─ 8 ─ 9 ─ 10
             └── 11         │
         12 ────────────────┤
                            ▼
                    13 ─ 14 ─ 15 ─ 16 ─ 19
                                  ├ 17 ─ 18
                                  └ 20 ─ 21 ─ 22 ─ 23 ─ 24 ─ 25
```

- Task 3~12는 서로 다른 파일을 다루지만, 뒤 작업이 앞 작업의 함수를 불러 쓰므로 번호 순서대로 한다.
- Task 13(DB)을 적용한 순간부터 Task 15가 끝날 때까지 로컬 화면이 동작하지 않는다. 13~15는 한 번에 이어서 한다.
- Task 19의 확인에는 Task 18로 만든 약속이 필요하다.

## 이 계획에서 정한 것 (PRD에 없던 세부 사항)

실행 중 다르게 정하고 싶으면 해당 작업 전에 알려 주세요.

1. 자리를 해제하면 그 자리의 응답도 함께 지운다. (다른 사람이 그 자리를 다시 고를 수 있으므로)
2. 점수 0인 시간(아무도 못 오는 시간)은 추천에 넣지 않는다.
3. "완전 동률"은 점수·불가 인원·구간 길이가 모두 같은 경우다. 날짜 순서는 표시 순서일 뿐 우열로 보지 않는다.
4. 확정 후에도 응답 수정을 막지 않는다. (PRD의 열린 질문 3번이 정해질 때까지)
5. 확정 공지문의 참석자는 "가능" 응답자만 넣고, 공지문은 복사 전에 직접 고칠 수 있다. (열린 질문 4번)
6. 약속 만들기 화면에서 "모임 유형" 선택을 뺀다. 어디에도 쓰이지 않는다.
7. 결과 화면은 링크를 아는 누구나 볼 수 있다. (열린 질문 2번이 정해질 때까지 기존 동작 유지)
