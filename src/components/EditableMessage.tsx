"use client";

import { useRef, useState } from "react";
import { copyText } from "@/lib/clipboard";

interface EditableMessageProps {
  id: string;
  label: string;
  /** 자동으로 만든 문구. */
  autoText: string;
  copyLabel: string;
}

export function EditableMessage({
  id,
  label,
  autoText,
  copyLabel,
}: EditableMessageProps) {
  /** 직접 고친 문구와, 고치기 시작했을 때의 자동 문구. */
  const [edit, setEdit] = useState<{ text: string; basedOn: string }>();
  const [status, setStatus] = useState<"copied" | "failed">();
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const text = edit?.text ?? autoText;
  const isOutdated = Boolean(edit) && edit?.basedOn !== autoText;

  async function handleCopy() {
    const copied = await copyText(text);
    setStatus(copied ? "copied" : "failed");
    if (!copied) areaRef.current?.select();
    window.setTimeout(() => setStatus(undefined), 4000);
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        ref={areaRef}
        rows={text.split("\n").length + 2}
        value={text}
        onChange={(event) =>
          setEdit({
            text: event.target.value,
            basedOn: edit?.basedOn ?? autoText,
          })
        }
      />
      {isOutdated ? (
        <>
          <p className="error-box" role="alert">
            문구를 고친 뒤에 일정, 장소, 응답 중 바뀐 것이 있습니다. 위 문구는 예전
            내용입니다.
          </p>
          <button
            className="button"
            type="button"
            onClick={() => setEdit(undefined)}
          >
            바뀐 내용으로 새로 쓰기
          </button>
        </>
      ) : null}
      <button
        className={`button ${isOutdated ? "secondary" : ""}`}
        type="button"
        onClick={handleCopy}
      >
        {isOutdated ? "예전 문구 그대로 복사" : copyLabel}
      </button>
      <p className={`hint ${status === "failed" ? "error" : ""}`} role="status">
        {status === "copied" ? "복사했습니다. 단톡방에 붙여 넣으세요." : null}
        {status === "failed"
          ? "복사하지 못했습니다. 문구를 길게 눌러 직접 복사해 주세요."
          : null}
      </p>
      {edit && !isOutdated ? (
        <button
          className="link-button"
          type="button"
          onClick={() => setEdit(undefined)}
        >
          자동 문구로 되돌리기
        </button>
      ) : null}
    </div>
  );
}
