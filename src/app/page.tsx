import Link from "next/link";
import { PollCreator } from "@/components/PollCreator";
import { PollDashboard } from "@/components/PollDashboard";

export default function HomePage() {
  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <strong>언제 만날래?</strong>
          <span>약속 조율</span>
        </div>
        <Link className="button" href="/polls/new">
          새 약속
        </Link>
      </header>

      <section className="main-grid">
        <PollCreator />
        <aside className="stack">
          <PollDashboard />
        </aside>
      </section>
    </main>
  );
}
