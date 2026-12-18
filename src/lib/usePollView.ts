"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPoll, type PollView } from "@/lib/pollStore";

/** 약속을 불러오고, 화면으로 돌아올 때마다 새로 고친다. */
export function usePollView(pollId: string) {
  const [view, setViewState] = useState<PollView>();
  const [state, setState] = useState<"loading" | "ready" | "missing" | "failed">(
    "loading",
  );
  /** 늦게 도착한 옛 내용이 방금 저장한 내용을 덮지 않도록 순서를 센다. */
  const sequence = useRef(0);

  const setView = useCallback((next: PollView | undefined) => {
    sequence.current += 1;
    setViewState(next);
    setState(next ? "ready" : "missing");
  }, []);

  const reload = useCallback(async () => {
    const started = ++sequence.current;
    try {
      const next = await getPoll(pollId);
      if (started === sequence.current) setView(next);
    } catch {
      // 이미 보여 주고 있는 내용이 있으면 그대로 둔다.
      if (started === sequence.current) {
        setState((current) => (current === "ready" ? current : "failed"));
      }
    }
  }, [pollId, setView]);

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
