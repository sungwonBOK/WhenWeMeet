import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

interface StatusScreenProps {
  state: "loading" | "missing" | "failed";
  onRetry: () => void;
}

/** 약속을 보여 줄 수 없을 때의 화면. */
export function StatusScreen({ state, onRetry }: StatusScreenProps) {
  return (
    <main className="shell">
      <SiteHeader />
      <section className="panel" aria-live="polite">
        {state === "loading" ? <h1>약속을 불러오는 중입니다</h1> : null}
        {state === "missing" ? (
          <>
            <h1>약속을 찾을 수 없습니다</h1>
            <p className="muted">
              모임장이 삭제했거나 링크가 잘렸을 수 있습니다. 단톡방의 링크를 다시 눌러 보세요.
            </p>
            <Link className="button" href="/">
              홈으로
            </Link>
          </>
        ) : null}
        {state === "failed" ? (
          <>
            <h1>불러오지 못했습니다</h1>
            <p className="muted">인터넷 연결을 확인하고 다시 시도해 주세요.</p>
            <button className="button" type="button" onClick={onRetry}>
              다시 시도
            </button>
          </>
        ) : null}
      </section>
    </main>
  );
}
