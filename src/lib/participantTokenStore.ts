"use client";

/** 저장이 막힌 브라우저에서도 화면을 떠나기 전까지는 쓸 수 있게 한다. */
const memory = new Map<string, string>();

function storageKey(pollId: string): string {
  return `wwm:participant-token:${pollId}`;
}

export function loadParticipantToken(pollId: string): string | undefined {
  try {
    const saved = window.localStorage.getItem(storageKey(pollId));
    if (saved) return saved;
  } catch {
    // 아래의 메모리 값을 쓴다.
  }
  return memory.get(pollId);
}

/** 이 기기의 토큰을 돌려준다. 없으면 만들어 보관한다. */
export function ensureParticipantToken(pollId: string): string {
  const existing = loadParticipantToken(pollId);
  if (existing) return existing;

  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  memory.set(pollId, token);
  try {
    window.localStorage.setItem(storageKey(pollId), token);
  } catch {
    // 메모리에만 남는다.
  }
  return token;
}
