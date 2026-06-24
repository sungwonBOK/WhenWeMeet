"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabaseBrowser";

interface AuthCallbackProps {
  code?: string;
  nextPath: string;
}

export function AuthCallback({ code, nextPath }: AuthCallbackProps) {
  const router = useRouter();
  const [message, setMessage] = useState("로그인 확인 중입니다.");

  useEffect(() => {
    async function exchangeSession() {
      if (!code) {
        setMessage("로그인 코드가 없습니다. 다시 시도해주세요.");
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);

      if (error) {
        setMessage("로그인에 실패했습니다. 다시 시도해주세요.");
        return;
      }

      router.replace(nextPath.startsWith("/") ? nextPath : "/");
    }

    void exchangeSession();
  }, [code, nextPath, router]);

  return (
    <main className="shell">
      <section className="panel">
        <h1>{message}</h1>
      </section>
    </main>
  );
}

