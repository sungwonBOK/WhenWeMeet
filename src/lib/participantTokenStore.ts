"use client";

function storageKey(pollId: string): string {
  return `wwm:participant-token:${pollId}`;
}

export function loadParticipantToken(pollId: string): string | undefined {
  try {
    return window.localStorage.getItem(storageKey(pollId)) ?? undefined;
  } catch {
    return undefined;
  }
}

export function saveParticipantToken(pollId: string, token: string): void {
  try {
    window.localStorage.setItem(storageKey(pollId), token);
  } catch {
    // 저장이 막힌 브라우저에서는 이 화면을 떠나면 수정할 수 없다.
  }
}

export function clearParticipantToken(pollId: string): void {
  try {
    window.localStorage.removeItem(storageKey(pollId));
  } catch {
    // 무시
  }
}
