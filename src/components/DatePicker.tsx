"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { addDays, addMonths, formatKoreanDate } from "@/lib/dates";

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

  for (
    let day = start;
    day.slice(0, 7) === start.slice(0, 7);
    day = addDays(day, 1)
  ) {
    days.push(day);
  }

  return days;
}

export function DatePicker({ value, onChange, min, max, limit }: DatePickerProps) {
  const [month, setMonth] = useState(monthStart(value[0] ?? min));
  const [hitLimit, setHitLimit] = useState(false);
  /** 누른 날짜와, 다른 날짜로 끌기 시작한 뒤의 동작. */
  const drag = useRef<
    { from: string; before: string[]; mode?: "add" | "remove" } | undefined
  >(undefined);
  const wasDragged = useRef(false);
  const latest = useRef(value);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  function apply(date: string, mode: "add" | "remove") {
    const current = latest.current;
    const has = current.includes(date);
    if (mode === "add" ? has : !has) return;

    const isFull = mode === "add" && current.length >= limit;
    setHitLimit(isFull);
    if (isFull) return;

    latest.current =
      mode === "add"
        ? [...current, date].sort()
        : current.filter((item) => item !== date);
    onChange(latest.current);
  }

  const modeFor = (date: string) =>
    latest.current.includes(date) ? "remove" : "add";

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    const date = (event.target as HTMLElement).dataset.date;
    wasDragged.current = false;
    drag.current = date ? { from: date, before: latest.current } : undefined;
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;

    const element = document.elementFromPoint(event.clientX, event.clientY);
    const date =
      element instanceof HTMLButtonElement && !element.disabled
        ? element.dataset.date
        : undefined;
    if (!date || (!drag.current.mode && date === drag.current.from)) return;

    if (!drag.current.mode) {
      drag.current.mode = modeFor(drag.current.from);
      wasDragged.current = true;
      apply(drag.current.from, drag.current.mode);
    }
    apply(date, drag.current.mode);
  }

  function stop() {
    drag.current = undefined;
  }

  /** 화면을 밀려던 동작이었으면 끌면서 바뀐 선택을 되돌린다. */
  function cancel() {
    if (drag.current?.mode) {
      latest.current = drag.current.before;
      onChange(latest.current);
    }
    stop();
  }

  const [year, monthNumber] = month.split("-").map(Number);

  return (
    <div>
      <div className="calendar-head">
        <button
          aria-label="이전 달"
          className="button secondary"
          disabled={month <= monthStart(min)}
          type="button"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          ‹
        </button>
        <strong aria-live="polite">
          {year}년 {monthNumber}월
        </strong>
        <button
          aria-label="다음 달"
          className="button secondary"
          disabled={month >= monthStart(max)}
          type="button"
          onClick={() => setMonth(addMonths(month, 1))}
        >
          ›
        </button>
      </div>

      <div
        aria-label="날짜 후보"
        className="calendar-grid"
        role="group"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stop}
        onPointerCancel={cancel}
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
              aria-label={formatKoreanDate(date)}
              aria-pressed={value.includes(date)}
              className="calendar-day"
              data-date={date}
              disabled={date < min || date > max}
              key={date}
              type="button"
              onClick={(event) => {
                if (event.detail === 0 || !wasDragged.current) {
                  apply(date, modeFor(date));
                }
                wasDragged.current = false;
              }}
            >
              {Number(date.slice(8))}
            </button>
          ) : (
            <div key={`blank-${index}`} />
          ),
        )}
      </div>

      <p className={`hint ${hitLimit ? "error" : ""}`} aria-live="polite">
        {hitLimit
          ? `날짜는 최대 ${limit}일까지 고를 수 있습니다.`
          : value.length > 0
            ? `${value.length}일 선택: ${value.map(formatKoreanDate).join(", ")}`
            : `떨어진 날짜도 고를 수 있습니다. 최대 ${limit}일.`}
      </p>
    </div>
  );
}
