"use client";

import { useState } from "react";
import { copyText } from "@/lib/clipboard";

interface ShareLinkProps {
  title: string;
  url: string;
}

export function ShareLink({ title, url }: ShareLinkProps) {
  const [status, setStatus] = useState<"copied" | "failed">();

  async function handleCopy() {
    const text = `[${title}] 가능한 시간을 골라 주세요. 로그인 없이 30초면 끝나요.\n${url}`;
    setStatus((await copyText(text)) ? "copied" : "failed");
    window.setTimeout(() => setStatus(undefined), 4000);
  }

  return (
    <section className="panel highlight">
      <h2>단톡방에 링크를 보내세요</h2>
      <p className="muted">
        받은 사람은 로그인 없이 이름만 고르고 답할 수 있습니다.
      </p>
      <button className="button full" type="button" onClick={handleCopy}>
        초대 문구 복사
      </button>
      <p className={`hint ${status === "failed" ? "error" : ""}`} role="status">
        {status === "copied" ? "복사했습니다. 단톡방에 붙여 넣으세요." : null}
        {status === "failed" ? `복사하지 못했습니다. 링크: ${url}` : null}
      </p>
    </section>
  );
}
