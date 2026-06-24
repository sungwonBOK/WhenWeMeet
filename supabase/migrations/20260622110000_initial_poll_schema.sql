create extension if not exists pgcrypto;

create schema if not exists app_private;

create table app_private.settings (
  key text primary key,
  value text not null
);

insert into app_private.settings (key, value)
values (
  'app_secret_sha256',
  'c3075c87a219bbab51aee19290583be6c0400960829933a92448353f9be178c6'
);

revoke all on schema app_private from public, anon, authenticated;
revoke all on app_private.settings from public, anon, authenticated;

create type poll_status as enum ('voting', 'confirmed', 'cancelled');
create type vote_status as enum ('available', 'maybe', 'unavailable');
create type participant_source as enum ('host_entered', 'empty_slot', 'self_created');
create type participant_claim_status as enum ('unclaimed', 'claimed');

create table event_polls (
  id text primary key,
  title text not null,
  description text,
  event_type text,
  expected_count integer not null check (expected_count >= 1),
  results_visibility text not null default 'public_to_participants',
  status poll_status not null default 'voting',
  confirmed_option_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table event_options (
  id text primary key,
  poll_id text not null references event_polls(id) on delete cascade,
  label text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  sort_order integer not null default 0
);

create table participant_slots (
  id text primary key,
  poll_id text not null references event_polls(id) on delete cascade,
  display_name text not null,
  user_id text,
  source participant_source not null,
  claim_status participant_claim_status not null default 'unclaimed',
  slot_order integer not null default 0,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  released_at timestamptz
);

create table votes (
  poll_id text not null references event_polls(id) on delete cascade,
  option_id text not null references event_options(id) on delete cascade,
  participant_slot_id text not null references participant_slots(id) on delete cascade,
  voter_user_id text not null,
  status vote_status not null,
  updated_at timestamptz not null default now(),
  primary key (option_id, participant_slot_id)
);

create table confirmed_event_details (
  id uuid primary key default gen_random_uuid(),
  poll_id text not null unique references event_polls(id) on delete cascade,
  location text,
  location_url text,
  notice text,
  checklist jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table event_polls
  add constraint event_polls_confirmed_option_fk
  foreign key (confirmed_option_id) references event_options(id)
  deferrable initially deferred;

create unique index participant_slots_one_claim_per_user
  on participant_slots(poll_id, user_id)
  where user_id is not null and claim_status = 'claimed';

create index event_options_poll_sort_idx
  on event_options(poll_id, sort_order);

create index participant_slots_poll_sort_idx
  on participant_slots(poll_id, slot_order);

create index votes_poll_idx
  on votes(poll_id);

alter table event_polls enable row level security;
alter table event_options enable row level security;
alter table participant_slots enable row level security;
alter table votes enable row level security;
alter table confirmed_event_details enable row level security;

create or replace function app_validate_secret(p_app_secret text)
returns void
language plpgsql
security definer
set search_path = public, app_private
as $$
declare
  expected_hash text;
  actual_hash text;
begin
  select value into expected_hash
  from app_private.settings
  where key = 'app_secret_sha256';

  actual_hash := encode(extensions.digest(coalesce(p_app_secret, ''), 'sha256'), 'hex');

  if expected_hash is null or actual_hash <> expected_hash then
    raise exception 'Invalid app secret' using errcode = '28000';
  end if;
end;
$$;

create or replace function app_poll_to_json(p_poll_id text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'title', p.title,
    'description', p.description,
    'eventType', p.event_type,
    'expectedCount', p.expected_count,
    'resultsVisibility', p.results_visibility,
    'status', p.status,
    'confirmedOptionId', p.confirmed_option_id,
    'createdAt', p.created_at,
    'updatedAt', p.updated_at,
    'options', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', o.id,
          'label', o.label,
          'startsAt', o.starts_at,
          'endsAt', o.ends_at
        )
        order by o.sort_order, o.starts_at
      )
      from event_options o
      where o.poll_id = p.id
    ), '[]'::jsonb),
    'participants', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.display_name,
          'userId', s.user_id,
          'source', s.source,
          'claimStatus', s.claim_status,
          'slotOrder', s.slot_order,
          'claimedAt', s.claimed_at,
          'releasedAt', s.released_at
        )
        order by s.slot_order, s.created_at
      )
      from participant_slots s
      where s.poll_id = p.id
    ), '[]'::jsonb),
    'votes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'optionId', v.option_id,
          'participantId', v.participant_slot_id,
          'voterUserId', v.voter_user_id,
          'status', v.status
        )
        order by v.participant_slot_id, v.option_id
      )
      from votes v
      where v.poll_id = p.id
    ), '[]'::jsonb)
  )
  from event_polls p
  where p.id = p_poll_id;
$$;

create or replace function app_list_polls(p_app_secret text)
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
  ), '[]'::jsonb);
end;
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

create or replace function app_save_poll(p_app_secret text, p_poll jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  option_item record;
  participant_item record;
  vote_item jsonb;
  v_poll_id text := p_poll->>'id';
begin
  perform app_validate_secret(p_app_secret);

  if v_poll_id is null or v_poll_id = '' then
    raise exception 'Poll id is required';
  end if;

  insert into event_polls (
    id,
    title,
    description,
    event_type,
    expected_count,
    results_visibility,
    status,
    confirmed_option_id,
    created_at,
    updated_at
  )
  values (
    v_poll_id,
    p_poll->>'title',
    p_poll->>'description',
    p_poll->>'eventType',
    (p_poll->>'expectedCount')::integer,
    coalesce(p_poll->>'resultsVisibility', 'public_to_participants'),
    coalesce(p_poll->>'status', 'voting')::poll_status,
    null,
    coalesce((p_poll->>'createdAt')::timestamptz, now()),
    coalesce((p_poll->>'updatedAt')::timestamptz, now())
  )
  on conflict (id) do update set
    title = excluded.title,
    description = excluded.description,
    event_type = excluded.event_type,
    expected_count = excluded.expected_count,
    results_visibility = excluded.results_visibility,
    status = excluded.status,
    updated_at = excluded.updated_at,
    confirmed_option_id = null;

  delete from votes where votes.poll_id = v_poll_id;
  delete from event_options where event_options.poll_id = v_poll_id;
  delete from participant_slots where participant_slots.poll_id = v_poll_id;

  for option_item in
    select value, ordinality
    from jsonb_array_elements(coalesce(p_poll->'options', '[]'::jsonb)) with ordinality
  loop
    insert into event_options (
      id,
      poll_id,
      label,
      starts_at,
      ends_at,
      sort_order
    )
    values (
      option_item.value->>'id',
      v_poll_id,
      option_item.value->>'label',
      (option_item.value->>'startsAt')::timestamptz,
      nullif(option_item.value->>'endsAt', '')::timestamptz,
      option_item.ordinality::integer
    );
  end loop;

  for participant_item in
    select value, ordinality
    from jsonb_array_elements(coalesce(p_poll->'participants', '[]'::jsonb)) with ordinality
  loop
    insert into participant_slots (
      id,
      poll_id,
      display_name,
      user_id,
      source,
      claim_status,
      slot_order,
      claimed_at,
      released_at
    )
    values (
      participant_item.value->>'id',
      v_poll_id,
      participant_item.value->>'name',
      participant_item.value->>'userId',
      (participant_item.value->>'source')::participant_source,
      (participant_item.value->>'claimStatus')::participant_claim_status,
      coalesce((participant_item.value->>'slotOrder')::integer, participant_item.ordinality::integer),
      nullif(participant_item.value->>'claimedAt', '')::timestamptz,
      nullif(participant_item.value->>'releasedAt', '')::timestamptz
    );
  end loop;

  for vote_item in
    select value
    from jsonb_array_elements(coalesce(p_poll->'votes', '[]'::jsonb))
  loop
    insert into votes (
      poll_id,
      option_id,
      participant_slot_id,
      voter_user_id,
      status,
      updated_at
    )
    values (
      v_poll_id,
      vote_item->>'optionId',
      vote_item->>'participantId',
      vote_item->>'voterUserId',
      (vote_item->>'status')::vote_status,
      coalesce((p_poll->>'updatedAt')::timestamptz, now())
    );
  end loop;

  update event_polls
  set confirmed_option_id = p_poll->>'confirmedOptionId'
  where id = v_poll_id
    and p_poll ? 'confirmedOptionId'
    and p_poll->>'confirmedOptionId' is not null
    and p_poll->>'confirmedOptionId' <> '';

  return app_poll_to_json(v_poll_id);
end;
$$;

create or replace function app_clear_polls(p_app_secret text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform app_validate_secret(p_app_secret);
  delete from event_polls;
end;
$$;

revoke all on function app_validate_secret(text) from public, anon, authenticated;
grant execute on function app_list_polls(text) to anon, authenticated;
grant execute on function app_get_poll(text, text) to anon, authenticated;
grant execute on function app_save_poll(text, jsonb) to anon, authenticated;
grant execute on function app_clear_polls(text) to anon, authenticated;
