import { PollCreator } from "@/components/PollCreator";
import { SiteHeader } from "@/components/SiteHeader";

export default function NewPollPage() {
  return (
    <main className="shell">
      <SiteHeader />
      <PollCreator />
    </main>
  );
}
