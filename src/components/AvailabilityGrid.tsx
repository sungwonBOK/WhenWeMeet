"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { GridFrame, type GridShape } from "@/components/GridFrame";
import { cellKey, paintCells, type PaintMap } from "@/lib/availability";
import { formatShortDate } from "@/lib/dates";
import type { VoteStatus } from "@/types/poll";

const BRUSHES: Array<{ status: VoteStatus; label: string; mark: string }> = [
  { status: "available", label: "가능", mark: "○" },
  { status: "maybe", label: "애매", mark: "△" },
  { status: "unavailable", label: "불가", mark: "" },
];

const STATUS = Object.fromEntries(BRUSHES.map((item) => [item.status, item]));

interface AvailabilityGridProps extends GridShape {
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
  /** 끌기 중에 칠할 상태. 끌기가 아니면 undefined. */
  const stroke = useRef<VoteStatus | undefined>(undefined);
  /** 한 번 끄는 동안 부모의 갱신을 기다리지 않고 누적한다. */
  const latest = useRef(value);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  const statusOf = (key: string): VoteStatus =>
    latest.current[key] ?? "unavailable";

  /** 이미 같은 상태로 칠해져 있으면 지우는 동작이 된다. */
  const strokeFor = (keys: string[]): VoteStatus =>
    keys.every((key) => statusOf(key) === brush) ? "unavailable" : brush;

  function paint(keys: string[], status: VoteStatus) {
    if (disabled || keys.every((key) => statusOf(key) === status)) return;
    latest.current = paintCells(latest.current, keys, status);
    onChange(latest.current);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    const key = (event.target as HTMLElement).dataset.cell;
    if (!key || event.button !== 0) return;

    stroke.current = strokeFor([key]);
    paint([key], stroke.current);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!stroke.current) return;

    // 터치에서는 처음 누른 칸에 포인터가 묶이므로 좌표로 칸을 찾는다.
    const points = event.nativeEvent.getCoalescedEvents?.() ?? [];
    const keys = [...points, event.nativeEvent]
      .map(
        (point) =>
          (
            document.elementFromPoint(
              point.clientX,
              point.clientY,
            ) as HTMLElement | null
          )?.dataset.cell,
      )
      .filter((key): key is string => Boolean(key));

    if (keys.length > 0) paint(keys, stroke.current);
  }

  function stop() {
    stroke.current = undefined;
  }

  const allKeys = dates.flatMap((date) =>
    hours.map((hour) => cellKey(date, hour)),
  );

  return (
    <div>
      <div className="brush-row" role="group" aria-label="칠할 상태">
        {BRUSHES.map((item) => (
          <button
            aria-pressed={brush === item.status}
            className={`brush ${item.status}`}
            disabled={disabled}
            key={item.status}
            type="button"
            onClick={() => setBrush(item.status)}
          >
            <i aria-hidden="true">{item.mark}</i>
            {item.label}
          </button>
        ))}
      </div>

      <GridFrame
        dates={dates}
        hours={hours}
        showHours={showHours}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stop}
        onPointerCancel={stop}
        onPointerLeave={stop}
        renderDay={
          showHours
            ? (date, label, className) => (
                <button
                  aria-label={`${formatShortDate(date)} 하루 전체 칠하기`}
                  className={className}
                  disabled={disabled}
                  key={date}
                  type="button"
                  onClick={() => {
                    const keys = hours.map((hour) => cellKey(date, hour));
                    paint(keys, strokeFor(keys));
                  }}
                >
                  {label}
                </button>
              )
            : undefined
        }
        renderCell={(key, label, className) => {
          const { mark, label: text } = STATUS[value[key] ?? "unavailable"];
          return (
            <button
              aria-label={`${label} ${text}`}
              className={`grid-cell ${value[key] ?? ""} ${className}`}
              data-cell={key}
              disabled={disabled}
              key={key}
              type="button"
              // 마우스·터치는 포인터 이벤트가 처리한다. 키보드 입력만 받는다.
              onClick={(event) => {
                if (event.detail === 0) paint([key], strokeFor([key]));
              }}
            >
              {mark}
            </button>
          );
        }}
      />

      <div className="grid-tools">
        <button
          className="link-button"
          disabled={disabled}
          type="button"
          onClick={() => paint(allKeys, "available")}
        >
          전부 가능
        </button>
        <button
          className="link-button"
          disabled={disabled}
          type="button"
          onClick={() => paint(allKeys, "unavailable")}
        >
          모두 지우기
        </button>
      </div>
    </div>
  );
}
