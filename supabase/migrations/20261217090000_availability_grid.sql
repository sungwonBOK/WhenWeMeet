-- 후보 투표 방식을 표 방식으로 교체한다. 기존 약속 데이터는 버린다.

drop function if exists app_list_polls(text);
drop function if exists app_get_poll(text, text);
drop function if exists app_save_poll(text, jsonb);
drop function if exists app_clear_polls(text);
drop function if exists app_poll_to_json(text);

alter table if exists event_polls
  drop constraint if exists event_polls_confirmed_option_fk;
drop table if exists confirmed_event_details;
drop table if exists votes;
drop table if exists event_options;
drop table if exists participant_slots;
drop table if exists event_polls;
drop type if exists vote_status;

create type availability_status as enum ('available', 'maybe');

create table event_polls (
  id text primary key,
  host_user_id text not null,
  title text not null,
  event_type text,
  expected_count integer not null check (expected_count >= 1),
  status poll_status not null default 'voting',
  start_hour smallint check (start_hour between 0 and 23),
  end_hour smallint check (end_hour between 1 and 24),
  -- 한국 시간 ISO 문자열을 그대로 보관한다. 예: 2026-12-19T19:30:00+09:00
  confirmed_starts_at text,
  confirmed_ends_at text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((start_hour is null) = (end_hour is null)),
  check (start_hour is null or start_hour < end_hour)
);

create index event_polls_host_idx
  on event_polls(host_user_id, created_at desc);

create table poll_dates (
  poll_id text not null references event_polls(id) on delete cascade,
  date date not null,
  primary key (poll_id, date)
);

create table participant_slots (
  id text primary key,
  poll_id text not null references event_polls(id) on delete cascade,
  display_name text not null,
  source participant_source not null,
  claim_status participant_claim_status not null default 'unclaimed',
  claim_token_hash text,
  slot_order integer not null default 0,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  released_at timestamptz,
  submitted_at timestamptz
);

create index participant_slots_poll_sort_idx
  on participant_slots(poll_id, slot_order);

create table availability (
  poll_id text not null references event_polls(id) on delete cascade,
  participant_slot_id text not null
    references participant_slots(id) on delete cascade,
  date date not null,
  hour smallint not null check (hour between 0 and 23),
  status availability_status not null,
  primary key (participant_slot_id, date, hour)
);

create index availability_poll_idx on availability(poll_id);

alter table event_polls enable row level security;
alter table poll_dates enable row level security;
alter table participant_slots enable row level security;
alter table availability enable row level security;

create or replace function app_poll_to_json(p_poll_id text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p.id,
    'hostUserId', p.host_user_id,
    'version', p.version,
    'title', p.title,
    'eventType', p.event_type,
    'expectedCount', p.expected_count,
    'status', p.status,
    'timeRange', case
      when p.start_hour is null then null
      else jsonb_build_object('startHour', p.start_hour, 'endHour', p.end_hour)
    end,
    'confirmedStartsAt', p.confirmed_starts_at,
    'confirmedEndsAt', p.confirmed_ends_at,
    'createdAt', p.created_at,
    'updatedAt', p.updated_at
  )) || jsonb_build_object(
    'dates', coalesce((
      select jsonb_agg(to_char(d.date, 'YYYY-MM-DD') order by d.date)
      from poll_dates d
      where d.poll_id = p.id
    ), '[]'::jsonb),
    'participants', coalesce((
      select jsonb_agg(
        jsonb_strip_nulls(jsonb_build_object(
          'id', s.id,
          'name', s.display_name,
          'source', s.source,
          'claimStatus', s.claim_status,
          'claimTokenHash', s.claim_token_hash,
          'slotOrder', s.slot_order,
          'claimedAt', s.claimed_at,
          'releasedAt', s.released_at,
          'submittedAt', s.submitted_at
        ))
        order by s.slot_order, s.id
      )
      from participant_slots s
      where s.poll_id = p.id
    ), '[]'::jsonb),
    'availability', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'participantId', a.participant_slot_id,
          'date', to_char(a.date, 'YYYY-MM-DD'),
          'hour', a.hour,
          'status', a.status
        )
        order by a.participant_slot_id, a.date, a.hour
      )
      from availability a
      where a.poll_id = p.id
    ), '[]'::jsonb)
  )
  from event_polls p
  where p.id = p_poll_id;
$$;

create or replace function app_get_poll(p_app_secret text, p_poll_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform app_validate_secret(p_app_secret);
  return app_poll_to_json(p_poll_id);
end;
$$;

create or replace function app_list_polls_by_host(
  p_app_secret text,
  p_host_user_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform app_validate_secret(p_app_secret);

  return coalesce((
    select jsonb_agg(app_poll_to_json(id) order by created_at desc)
    from event_polls
    where host_user_id = p_host_user_id
  ), '[]'::jsonb);
end;
$$;

-- p_expected_version이 null이면 새 약속을 만든다.
-- 값이 있으면 그 버전일 때만 저장하고, 아니면 version_conflict 오류를 낸다.
create or replace function app_save_poll(
  p_app_secret text,
  p_poll jsonb,
  p_expected_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_poll_id text := p_poll->>'id';
begin
  perform app_validate_secret(p_app_secret);

  if v_poll_id is null or v_poll_id = '' then
    raise exception 'Poll id is required';
  end if;

  if p_expected_version is null then
    insert into event_polls (
      id, host_user_id, title, event_type, expected_count, status,
      start_hour, end_hour, confirmed_starts_at, confirmed_ends_at
    )
    values (
      v_poll_id,
      p_poll->>'hostUserId',
      p_poll->>'title',
      p_poll->>'eventType',
      (p_poll->>'expectedCount')::integer,
      coalesce(p_poll->>'status', 'voting')::poll_status,
      (p_poll->'timeRange'->>'startHour')::smallint,
      (p_poll->'timeRange'->>'endHour')::smallint,
      p_poll->>'confirmedStartsAt',
      p_poll->>'confirmedEndsAt'
    );
  else
    update event_polls set
      title = p_poll->>'title',
      event_type = p_poll->>'eventType',
      expected_count = (p_poll->>'expectedCount')::integer,
      status = coalesce(p_poll->>'status', 'voting')::poll_status,
      confirmed_starts_at = p_poll->>'confirmedStartsAt',
      confirmed_ends_at = p_poll->>'confirmedEndsAt',
      version = version + 1,
      updated_at = now()
    where id = v_poll_id
      and version = p_expected_version;

    if not found then
      -- 40001은 쓰지 않는다. 일부 PostgREST 버전이 끝없이 재시도한다.
      raise exception 'version_conflict';
    end if;
  end if;

  delete from poll_dates where poll_id = v_poll_id;
  delete from participant_slots where poll_id = v_poll_id;

  insert into poll_dates (poll_id, date)
  select v_poll_id, value::date
  from jsonb_array_elements_text(coalesce(p_poll->'dates', '[]'::jsonb));

  insert into participant_slots (
    id, poll_id, display_name, source, claim_status, claim_token_hash,
    slot_order, claimed_at, released_at, submitted_at
  )
  select
    item->>'id',
    v_poll_id,
    item->>'name',
    (item->>'source')::participant_source,
    (item->>'claimStatus')::participant_claim_status,
    item->>'claimTokenHash',
    coalesce((item->>'slotOrder')::integer, ord::integer),
    nullif(item->>'claimedAt', '')::timestamptz,
    nullif(item->>'releasedAt', '')::timestamptz,
    nullif(item->>'submittedAt', '')::timestamptz
  from jsonb_array_elements(coalesce(p_poll->'participants', '[]'::jsonb))
    with ordinality as t(item, ord);

  insert into availability (poll_id, participant_slot_id, date, hour, status)
  select
    v_poll_id,
    item->>'participantId',
    (item->>'date')::date,
    (item->>'hour')::smallint,
    (item->>'status')::availability_status
  from jsonb_array_elements(coalesce(p_poll->'availability', '[]'::jsonb))
    as t(item);

  return app_poll_to_json(v_poll_id);
end;
$$;

revoke all on function app_poll_to_json(text) from public, anon, authenticated;
grant execute on function app_get_poll(text, text) to anon, authenticated;
grant execute on function app_list_polls_by_host(text, text) to anon, authenticated;
grant execute on function app_save_poll(text, jsonb, integer) to anon, authenticated;
