"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createPoll } from "@/lib/pollStore";
import {
  getCurrentUser,
  signInWithKakao,
  type CurrentUser,
} from "@/lib/authStore";
import type { EventType } from "@/types/domain";

const DEFAULT_OPTIONS = [
  {
    label: "토요일 저녁",
    startsAt: "2026-06-27T19:00",
  },
  {
    label: "일요일 점심",
    startsAt: "2026-06-28T12:00",
  },
];

function toIsoLocal(value: string): string {
  if (!value) return "";
  return new Date(value).toISOString();
}

export function PollCreator() {
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState("고등학교 친구 술약속");
  const [eventType, setEventType] = useState<EventType>("friend");
  const [expectedCount, setExpectedCount] = useState("6");
  const [participantNames, setParticipantNames] =
    useState("성원, 민수, 예린, 지훈");
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [currentUser, setCurrentUser] = useState<CurrentUser>();
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    async function loadUser() {
      setCurrentUser(await getCurrentUser());
      setIsAuthLoading(false);
    }

    void loadUser();
  }, []);

  const canCreate = useMemo(() => {
    const validOptions = options.filter((option) => option.startsAt);
    return title.trim().length > 0 && Number(expectedCount) > 0 && validOptions.length >= 2;
  }, [expectedCount, options, title]);

  function updateOption(
    index: number,
    key: "label" | "startsAt",
    value: string,
  ) {
    setOptions((current) =>
      current.map((option, optionIndex) =>
        optionIndex === index ? { ...option, [key]: value } : option,
      ),
    );
  }

  function addOption() {
    setOptions((current) => [
      ...current,
      {
        label: `후보 ${current.length + 1}`,
        startsAt: "",
      },
    ]);
  }

  async function handleCreate() {
    if (!canCreate || isCreating) return;
    if (!currentUser) {
      await signInWithKakao("/polls/new");
      return;
    }

    setIsCreating(true);

    try {
      const poll = await createPoll({
        title,
        eventType,
        expectedCount: Number(expectedCount),
        participantNames: participantNames.split(","),
        options: options
          .filter((option) => option.startsAt)
          .map((option) => ({
            label: option.label,
            startsAt: toIsoLocal(option.startsAt),
          })),
      });

      router.push(`/polls/${poll.id}`);
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <section className="panel">
      <div className="section-title">
        <h1>새 약속 만들기</h1>
        <span className="muted">데모 카카오 계정</span>
      </div>

      <form className="form-grid">
        <div className="field">
          <label htmlFor="title">약속 이름</label>
          <input
            id="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="type">모임 유형</label>
          <select
            id="type"
            value={eventType}
            onChange={(event) => setEventType(event.target.value as EventType)}
          >
            <option value="friend">친구</option>
            <option value="team">팀플</option>
            <option value="club">동아리</option>
            <option value="couple">커플</option>
            <option value="family">가족</option>
            <option value="other">기타</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="count">전체 인원 수</label>
          <input
            id="count"
            inputMode="numeric"
            value={expectedCount}
            onChange={(event) => setExpectedCount(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="names">참여자 이름</label>
          <input
            id="names"
            value={participantNames}
            onChange={(event) => setParticipantNames(event.target.value)}
          />
        </div>

        <div className="option-list">
          {options.map((option, index) => (
            <div className="candidate-row" key={index}>
              <input
                aria-label={`후보 ${index + 1} 이름`}
                value={option.label}
                onChange={(event) =>
                  updateOption(index, "label", event.target.value)
                }
              />
              <input
                aria-label={`후보 ${index + 1} 시간`}
                type="datetime-local"
                value={option.startsAt}
                onChange={(event) =>
                  updateOption(index, "startsAt", event.target.value)
                }
              />
            </div>
          ))}
        </div>

        {!isAuthLoading && !currentUser ? (
          <div className="claimed-banner">
            <strong>카카오 로그인이 필요합니다</strong>
            <span>약속 생성은 로그인 후 가능합니다.</span>
            <button
              className="button secondary"
              type="button"
              onClick={() => signInWithKakao("/polls/new")}
            >
              카카오로 로그인
            </button>
          </div>
        ) : null}

        <div className="action-row">
          <button className="button secondary" type="button" onClick={addOption}>
            후보 추가
          </button>
          <button
            className="button"
            disabled={!canCreate || isCreating}
            type="button"
            onClick={handleCreate}
          >
            {isCreating ? "만드는 중" : "링크 만들기"}
          </button>
        </div>
      </form>
    </section>
  );
}
