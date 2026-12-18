"use client";

import { createSupabaseBrowserClient } from "@/lib/supabaseBrowser";

export interface CurrentUser {
  id: string;
  displayName?: string;
  email?: string;
}

export async function getCurrentUser(): Promise<CurrentUser | undefined> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) return undefined;

  return {
    id: data.user.id,
    displayName:
      typeof data.user.user_metadata?.name === "string"
        ? data.user.user_metadata.name
        : undefined,
    email: data.user.email,
  };
}

export async function signInWithKakao(nextPath?: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const next = nextPath || window.location.pathname;
  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
    next,
  )}`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "kakao",
    options: {
      redirectTo,
    },
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function signOut(): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw new Error(error.message);
  }
}

export async function getAccessToken(): Promise<string | undefined> {
  const supabase = createSupabaseBrowserClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token;
}
