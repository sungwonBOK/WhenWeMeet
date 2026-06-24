import { PollCreator } from "@/components/PollCreator";

export default function NewPollPage() {
  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <strong>언제 만날래?</strong>
          <span>새 약속</span>
        </div>
        <button className="button secondary" type="button">
          카카오 로그인
        </button>
      </header>

      <section className="main-grid">
        <PollCreator />
        <aside className="panel">
          <h2>생성 후 공유 문구</h2>
          <pre className="notice">
            {`[일정 투표]\n가능한 시간을 골라줘!\n링크: https://whenwemeet.example/p/abc123`}
          </pre>
        </aside>
      </section>
    </main>
  );
}
