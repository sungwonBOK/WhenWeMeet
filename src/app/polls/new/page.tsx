import Link from "next/link";
import { PollCreator } from "@/components/PollCreator";

export default function NewPollPage() {
  return (
    <main className="shell">
      <header className="topbar">
        <Link href="/">언제 만날래?</Link>
      </header>
      <PollCreator />
    </main>
  );
}
