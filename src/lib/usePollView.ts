"use client";

import { useCallback, useEffect, useState } from "react";
import { getPoll, type PollView } from "@/lib/pollStore";

/** 약속을 불러오고, 화면으로 돌아올 때마다 새로 고친다. */
export function usePollView(pollId: string) {
  const [view, setView] = useState<PollView>();
  const [state, setState] = useState<"loading" | "ready" | "missing" | "failed">(
    "loading",
  );

  const reload = useCallback(async () => {
    try {
      const next = await getPoll(pollId);
      setView(next);
      setState(next ? "ready" : "missing");
    } catch {
      // 이미 보여 주고 있는 내용이 있으면 그대로 둔다.
      setState((current) => (current === "ready" ? current : "failed"));
    }
  }, [pollId]);

  useEffect(() => {
    void reload();

    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  return { view, setView, state, reload };
}
