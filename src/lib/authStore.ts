"use client";

export async function isLoggedIn(): Promise<boolean> {
  const response = await fetch("/api/auth/me");
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);

  const { userId } = (await response.json()) as { userId: string | null };
  return Boolean(userId);
}

/** 카카오 로그인 화면으로 떠난다. 끝나면 nextPath로 돌아온다. */
export function goToKakaoLogin(nextPath: string): void {
  window.location.href = `/api/auth/kakao/login?next=${encodeURIComponent(nextPath)}`;
}

export async function signOut(): Promise<void> {
  await fetch("/api/auth/me", { method: "DELETE" });
}
