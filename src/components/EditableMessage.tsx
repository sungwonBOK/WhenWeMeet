"use client";

import { useEffect, useState } from "react";
import { copyText } from "@/lib/clipboard";

interface EditableMessageProps {
  id: string;
  label: string;
  /** 자동으로 만든 문구. 바뀌면 입력 내용도 새 문구로 바뀐다. */
  initialText: string;
  copyLabel: string;
}

export function EditableMessage({
  id,
  label,
  initialText,
  copyLabel,
}: EditableMessageProps) {
  const [text, setText] = useState(initialText);
  const [status, setStatus] = useState<"copied" | "failed">();

  useEffect(() => setText(initialText), [initialText]);

  async function handleCopy() {
    setStatus((await copyText(text)) ? "copied" : "failed");
    window.setTimeout(() => setStatus(undefined), 2500);
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={text.split("\n").length + 2}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button className="button" type="button" onClick={handleCopy}>
        {status === "copied" ? "복사했습니다" : copyLabel}
      </button>
      {text !== initialText ? (
        <button
          className="link-button"
          type="button"
          onClick={() => setText(initialText)}
        >
          처음 문구로 되돌리기
        </button>
      ) : null}
      {status === "failed" ? (
        <p className="hint error">
          복사하지 못했습니다. 문구를 길게 눌러 직접 복사해 주세요.
        </p>
      ) : null}
    </div>
  );
}
