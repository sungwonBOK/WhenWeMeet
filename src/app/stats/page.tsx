import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SiteHeader } from "@/components/SiteHeader";
import { formatShortDate } from "@/lib/dates";
import { requiredEnv } from "@/lib/env";
import {
  getStatsPassword,
  isStatsToken,
  MIN_STATS_PASSWORD_LENGTH,
  STATS_COOKIE,
} from "@/lib/statsAuth";
import { getUsageStats } from "@/lib/statsRepository";

export const metadata: Metadata = {
  title: "사용 통계 - 언제 만날래?",
  robots: { index: false, follow: false },
};

type StatsPageProps = {
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function StatsPage({ searchParams }: StatsPageProps) {
  const token = (await cookies()).get(STATS_COOKIE)?.value;
  const password = getStatsPassword();
  const isAllowed =
    password !== undefined &&
    isStatsToken(token, password, requiredEnv("SESSION_SECRET"));

  return (
    <main className="shell">
      <SiteHeader />
      {isAllowed ? (
        <UsageReport />
      ) : password ? (
        <PasswordForm isWrong={Boolean((await searchParams).error)} />
      ) : (
        <section className="panel">
          <h1>사용 통계</h1>
          <p className="muted">
            환경 변수 STATS_PASSWORD에 {MIN_STATS_PASSWORD_LENGTH}자 이상의
            비밀번호를 넣고 다시 배포하면 열립니다.
          </p>
        </section>
      )}
    </main>
  );
}

function PasswordForm({ isWrong }: { isWrong: boolean }) {
  return (
    <form action="/api/stats/login" className="panel" method="post">
      <h1>사용 통계</h1>
      <div className="field">
        <label htmlFor="stats-password">비밀번호</label>
        <input
          autoComplete="current-password"
          id="stats-password"
          name="password"
          required
          type="password"
        />
      </div>
      {isWrong ? (
        <p className="error-box" role="alert">
          비밀번호가 맞지 않습니다.
        </p>
      ) : null}
      <button className="button full" type="submit">
        통계 보기
      </button>
    </form>
  );
}

function percent(part: number, whole: number): string {
  return whole ? `${Math.round((part / whole) * 100)}%` : "-";
}

async function UsageReport() {
  const stats = await getUsageStats();
  const totals = [
    ["만든 약속", `${stats.polls}개`],
    ["모임장", `${stats.hosts}명`],
    ["받은 응답", `${stats.responses}건`],
    [
      "약속당 평균 응답",
      stats.polls ? `${(stats.responses / stats.polls).toFixed(1)}건` : "-",
    ],
    ["응답을 받은 약속", percent(stats.answeredPolls, stats.polls)],
    ["시간을 확정한 약속", percent(stats.confirmedPolls, stats.polls)],
  ];

  return (
    <div className="stack">
      <section className="panel">
        <h1>사용 통계</h1>
        <dl className="stat-grid">
          {totals.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="big">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="hint">지운 약속과 그 응답은 빠져 있습니다.</p>
      </section>
      <section className="panel">
        <h2>최근 14일</h2>
        <table className="stat-table">
          <thead>
            <tr>
              <th scope="col">날짜</th>
              <th scope="col">새 약속</th>
              <th scope="col">응답</th>
            </tr>
          </thead>
          <tbody>
            {stats.daily.map((day) => (
              <tr key={day.date}>
                <th scope="row">{formatShortDate(day.date)}</th>
                <td>{day.polls}</td>
                <td>{day.responses}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">
          응답을 고치면 마지막으로 고친 날짜에 한 번만 셉니다.
        </p>
      </section>
    </div>
  );
}
