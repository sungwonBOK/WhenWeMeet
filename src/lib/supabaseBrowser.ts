"use client";

import { createClient } from "@supabase/supabase-js";

let browserClient: ReturnType<typeof createClient> | undefined;

function requiredBrowserEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

export function createSupabaseBrowserClient() {
  if (!browserClient) {
    const supabaseUrl = requiredBrowserEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    );
    const supabasePublishableKey = requiredBrowserEnv(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );

    browserClient = createClient(
      supabaseUrl,
      supabasePublishableKey,
      // 코드 교환은 /auth/callback 화면이 직접 한다.
      { auth: { flowType: "pkce", detectSessionInUrl: false } },
    );
  }

  return browserClient;
}
