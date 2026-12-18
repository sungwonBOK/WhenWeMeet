"use client";

import { useState } from "react";
import { GridFrame, type GridShape } from "@/components/GridFrame";
import type { CellSummary } from "@/lib/blocks";
import type { Participant } from "@/types/poll";

interface HeatmapGridProps extends GridShape {
  summary: Record<string, CellSummary>;
}

/** 가장 진한 칸에서도 검은 글자가 읽히는 농도. */
const MAX_ALPHA = 0.7;

export const nameList = (people: Participant[]) =>
  people.map((item) => item.name).join(", ") || "없음";

export function HeatmapGrid({ summary, ...shape }: HeatmapGridProps) {
  const [selected, setSelected] = useState<{ key: string; label: string }>();
  const detail = selected && summary[selected.key];

  return (
    <div>
      <GridFrame
        {...shape}
        renderCell={(key, label, className) => {
          const cell = summary[key];
          return (
            <button
              aria-label={`${label} 가능 ${cell.available.length}명, 애매 ${cell.maybe.length}명`}
              aria-pressed={selected?.key === key}
              className={`grid-cell heat ${className}`}
              key={key}
              style={{
                backgroundColor: `rgb(24 122 98 / ${cell.ratio * MAX_ALPHA})`,
              }}
              type="button"
              onClick={() => setSelected({ key, label })}
            >
              {cell.available.length || ""}
              {cell.maybe.length ? <small>+{cell.maybe.length}</small> : null}
            </button>
          );
        }}
      />

      <div className="cell-detail" aria-live="polite">
        {detail ? (
          <>
            <strong>{selected.label}</strong>
            <span>가능: {nameList(detail.available)}</span>
            <span>애매: {nameList(detail.maybe)}</span>
            <span>불가: {nameList(detail.unavailable)}</span>
          </>
        ) : (
          <span>
            숫자는 가능한 사람, +숫자는 애매한 사람입니다. 칸을 누르면 이름이
            보입니다.
          </span>
        )}
      </div>
    </div>
  );
}
