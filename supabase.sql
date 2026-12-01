-- Run as the project database owner in the Supabase SQL Editor.
begin;

create schema if not exists starbattle_private;
revoke all on schema starbattle_private from public, anon, authenticated;

create table if not exists starbattle_private.saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  state jsonb not null
);

create table if not exists starbattle_private.dashboard_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade
);

create table if not exists starbattle_private.activity (
  browser_id uuid not null,
  event_id uuid not null,
  received_at timestamptz not null default now(),
  kind text not null check (kind in ('start', 'solve', 'time')),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard', 'expert', 'master', 'daily')),
  puzzle text not null,
  seconds integer not null,
  primary key (browser_id, event_id)
);
create unique index if not exists starbattle_activity_puzzle_event
  on starbattle_private.activity (browser_id, puzzle, kind) where kind <> 'time';
create index if not exists starbattle_activity_received_at on starbattle_private.activity (received_at);

alter table starbattle_private.saves enable row level security;
alter table starbattle_private.dashboard_owner enable row level security;
alter table starbattle_private.activity enable row level security;
revoke all on all tables in schema starbattle_private from public, anon, authenticated;

-- A client can only read its own save and must acknowledge the current revision to write.
create or replace function public.starbattle_save(p_revision integer default null, p_state jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  player uuid := auth.uid();
  saved starbattle_private.saves%rowtype;
begin
  if player is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;

  if p_state is not null then
    if p_revision is null or p_revision < 0 or jsonb_typeof(p_state) <> 'object'
       or (p_state -> 'version') is distinct from '1'::jsonb
       or octet_length(p_state::text) > 2000000 then
      raise exception 'Invalid save' using errcode = '22023';
    end if;

    if p_revision = 0 then
      insert into starbattle_private.saves (user_id, revision, state)
      values (player, 1, p_state) on conflict (user_id) do nothing;
    else
      update starbattle_private.saves set revision = revision + 1, state = p_state
      where user_id = player and revision = p_revision;
    end if;
    if found then
      return jsonb_build_object('revision', p_revision + 1, 'applied', true);
    end if;
  end if;

  select * into saved from starbattle_private.saves where user_id = player;
  return jsonb_build_object('revision', coalesce(saved.revision, 0), 'applied', false,
    'state', case when p_state is not null or saved.revision is distinct from p_revision then saved.state end);
end;
$$;

-- This insert-only RPC accepts usage without an account or a save. Retrying a batch is safe.
create or replace function public.starbattle_track(p_browser uuid, p_events jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_browser is null or jsonb_typeof(p_events) is distinct from 'array'
     or octet_length(p_events::text) > 10000 then
    raise exception 'Invalid activity batch' using errcode = '22023';
  end if;
  if jsonb_array_length(p_events) not between 1 and 50 then
    raise exception 'Invalid activity batch size' using errcode = '22023';
  end if;

  insert into starbattle_private.activity (browser_id, event_id, kind, difficulty, puzzle, seconds)
  select p_browser, event.id, event.kind, event.difficulty, event.puzzle, event.seconds
  from jsonb_to_recordset(p_events) as event(id uuid, kind text, difficulty text, puzzle text, seconds integer)
  where event.id is not null
    and event.difficulty in ('easy', 'medium', 'hard', 'expert', 'master', 'daily')
    and (
      (event.kind = 'time' and event.puzzle = '' and event.seconds between 1 and 30)
      or (event.kind in ('start', 'solve') and event.seconds = 0 and (
        (event.difficulty = 'daily' and event.puzzle ~ '^daily:[0-9]{4}-[0-9]{2}-[0-9]{2}$')
        or (event.difficulty <> 'daily' and event.puzzle ~ ('^' || event.difficulty || ':[0-9]{1,10}:[0-9]{1,12}$'))
      ))
    )
  on conflict do nothing;
end;
$$;

create or replace function public.starbattle_is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from starbattle_private.dashboard_owner where user_id = auth.uid());
$$;

create or replace function public.starbattle_dashboard(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  report jsonb;
begin
  if not public.starbattle_is_owner() then
    raise exception 'Dashboard owner only' using errcode = '42501';
  end if;
  if p_days is null or p_days not in (0, 7, 30) then
    raise exception 'Invalid reporting period' using errcode = '22023';
  end if;

  with totals as (
    select difficulty, grouping(difficulty) as all_difficulties, count(distinct browser_id) as browsers,
      count(*) filter (where kind = 'start') as starts,
      count(*) filter (where kind = 'solve') as solves, coalesce(sum(seconds), 0) as seconds
    from starbattle_private.activity
    where p_days = 0 or received_at >= now() - make_interval(days => p_days)
    group by grouping sets ((), (difficulty))
  )
  select jsonb_build_object(
    'total', (select to_jsonb(t) from totals t where t.all_difficulties = 1),
    'difficulties', coalesce((select jsonb_object_agg(t.difficulty, to_jsonb(t)) from totals t where t.all_difficulties = 0), '{}')
  ) into report;
  return report;
end;
$$;

revoke all on function public.starbattle_save(integer, jsonb) from public, anon, authenticated;
revoke all on function public.starbattle_track(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.starbattle_is_owner() from public, anon, authenticated;
revoke all on function public.starbattle_dashboard(integer) from public, anon, authenticated;
grant execute on function public.starbattle_save(integer, jsonb) to authenticated;
grant execute on function public.starbattle_track(uuid, jsonb) to anon;
grant execute on function public.starbattle_is_owner() to authenticated;
grant execute on function public.starbattle_dashboard(integer) to authenticated;

commit;
