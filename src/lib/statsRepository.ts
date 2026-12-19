import { query } from "@/lib/database";
import { addDays, todayInKst } from "@/lib/dates";

const TREND_DAYS = 14;

export interface DailyStats {
  date: string;
  polls: number;
  responses: number;
}

export interface UsageStats {
  polls: number;
  hosts: number;
  confirmedPolls: number;
  answeredPolls: number;
  responses: number;
  /** 최근 날짜가 먼저 온다. */
  daily: DailyStats[];
}

/** 지금 남아 있는 약속만 센다. 지운 약속은 응답까지 함께 사라진다. */
export async function getUsageStats(now: Date = new Date()): Promise<UsageStats> {
  const today = todayInKst(now);
  const firstDay = addDays(today, 1 - TREND_DAYS);

  const [[totals], days] = await Promise.all([
    query<Omit<UsageStats, "daily">>(
      `select
        (select count(*) from event_polls)::integer as "polls",
        (select count(distinct host_user_id) from event_polls)::integer as "hosts",
        (select count(*) from event_polls
          where status = 'confirmed')::integer as "confirmedPolls",
        (select count(distinct poll_id) from participant_slots
          where submitted_at is not null)::integer as "answeredPolls",
        (select count(*) from participant_slots
          where submitted_at is not null)::integer as "responses"`,
      [],
    ),
    query<DailyStats>(
      `select
        to_char(day, 'YYYY-MM-DD') as "date",
        (count(*) filter (where kind = 'poll'))::integer as "polls",
        (count(*) filter (where kind = 'response'))::integer as "responses"
      from (
        select 'poll' as kind,
          (created_at at time zone 'Asia/Seoul')::date as day
        from event_polls
        union all
        select 'response',
          (submitted_at at time zone 'Asia/Seoul')::date
        from participant_slots where submitted_at is not null
      ) as events
      where day between $1::date and $2::date
      group by day`,
      [firstDay, today],
    ),
  ]);

  const byDate = new Map(days.map((day) => [day.date, day]));
  return {
    ...totals,
    daily: Array.from({ length: TREND_DAYS }, (_, index) => {
      const date = addDays(today, -index);
      return byDate.get(date) ?? { date, polls: 0, responses: 0 };
    }),
  };
}
