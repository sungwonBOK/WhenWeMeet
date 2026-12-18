"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { cellKey } from "@/lib/availability";
import { formatShortDate, isNextDay, weekdayOf } from "@/lib/dates";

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
  const isNewMonth = (index: number) =>
    index === 0 || dates[index - 1].slice(0, 7) !== dates[index].slice(0, 7);

  return (
    <div
      className="grid-table"
      style={{
        gridTemplateColumns: `${showHours ? "34px " : ""}repeat(${dates.length}, minmax(0, 1fr))`,
      }}
      {...rest}
    >
      {showHours ? <div className="grid-corner" /> : null}
      {dates.map((date, index) => {
        // 칸이 좁아도 쪼개지지 않게 달은 바뀔 때만 작게 적는다.
        const label = (
          <>
            <small>
              {isNewMonth(index) ? `${Number(date.slice(5, 7))}월` : ""}
            </small>
            <strong>{Number(date.slice(8))}</strong>
            <span>{weekdayOf(date)}</span>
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
              `${formatShortDate(date)}${showHours ? ` ${hour}시부터 ${hour + 1}시` : ""}`,
              gapClass(index),
            ),
          )}
        </div>
      ))}
      {showHours ? (
        <div className="grid-hour last">{hours[hours.length - 1] + 1}시</div>
      ) : null}
    </div>
  );
}
