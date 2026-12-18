"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabaseBrowser";

interface AuthCallbackProps {
  code?: string;
  nextPath: string;
}

/** 다른 사이트로 튕기지 않도록 우리 앱 안의 경로만 허용한다. */
function toSafePath(path: string): string {
  return /^\/(?![/\\])/.test(path) ? path : "/";
}

export function AuthCallback({ code, nextPath }: AuthCallbackProps) {
  const router = useRouter();
  const started = useRef(false);
  const [failed, setFailed] = useState(!code);
  const next = toSafePath(nextPath);

  useEffect(() => {
    // 코드는 한 번만 쓸 수 있으므로 개발 모드의 이중 실행을 막는다.
    if (!code || started.current) return;
    started.current = true;

    createSupabaseBrowserClient()
      .auth.exchangeCodeForSession(code)
      .then(({ error }) => {
        if (error) setFailed(true);
        else router.replace(next);
      })
      .catch(() => setFailed(true));
  }, [code, next, router]);

  return (
    <main className="shell">
      <section className="panel">
        {failed ? (
          <>
            <h1>로그인하지 못했습니다</h1>
            <p className="muted">돌아가서 다시 시도해 주세요.</p>
            <Link className="button" href={next}>
              돌아가기
            </Link>
          </>
        ) : (
          <h1>로그인하는 중입니다</h1>
        )}
      </section>
    </main>
  );
}
