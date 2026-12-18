import { InstallHint } from "@/components/InstallHint";
import { PollCreator } from "@/components/PollCreator";
import { PollDashboard } from "@/components/PollDashboard";
import { SiteHeader } from "@/components/SiteHeader";

export default function HomePage() {
  return (
    <main className="shell">
      <SiteHeader isHome />
      <div className="intro">
        <h1>모임 시간, 칠하면 정해져요</h1>
        <p>
          되는 시간을 칠하면 가장 많이 모일 수 있는 시간을 찾아 줍니다. 친구들은
          로그인 없이 링크만 열면 됩니다.
        </p>
      </div>
      <div className="stack">
        <InstallHint />
        <PollDashboard />
        <PollCreator />
      </div>
    </main>
  );
}
