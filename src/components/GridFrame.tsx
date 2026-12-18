"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { cellKey } from "@/lib/availability";
import { formatShortDate, isNextDay } from "@/lib/dates";

export interface GridShape {
  dates: string[];
  hours: number[];
  /** false면 "날짜만 조율": 시간 축을 숨긴다. */
  showHours: boolean;
}

interface GridFrameProps extends GridShape, HTMLAttributes<HTMLDivElement> {
  renderDay?: (date: string, label: ReactNode, className: string) => ReactNode;
  renderCell: (key: string, label: string, className: string) => ReactNode;
}

/** 날짜 × 시간 표의 뼈대. 칠하기 표와 결과 표가 함께 쓴다. */
export function GridFrame({
  dates,
  hours,
  showHours,
  renderDay,
  renderCell,
  ...rest
}: GridFrameProps) {
  const gapClass = (index: number) =>
    index > 0 && !isNextDay(dates[index - 1], dates[index]) ? "gap-before" : "";

  return (
    <div
      className="grid-table"
      style={{
        gridTemplateColumns: `${showHours ? "40px " : ""}repeat(${dates.length}, minmax(0, 1fr))`,
      }}
      {...rest}
    >
      {showHours ? <div /> : null}
      {dates.map((date, index) => {
        const [day, weekday] = formatShortDate(date).split(" ");
        const label = (
          <>
            <strong>{weekday.replace(/[()]/g, "")}</strong>
            <span>{day}</span>
          </>
        );
        const className = `grid-day ${gapClass(index)}`;

        return renderDay ? (
          renderDay(date, label, className)
        ) : (
          <div className={className} key={date}>
            {label}
          </div>
        );
      })}

      {hours.map((hour) => (
        <div className="grid-row" key={hour}>
          {showHours ? <div className="grid-hour">{hour}시</div> : null}
          {dates.map((date, index) =>
            renderCell(
              cellKey(date, hour),
              `${formatShortDate(date)}${showHours ? ` ${hour}시` : ""}`,
              gapClass(index),
            ),
          )}
        </div>
      ))}
    </div>
  );
}
