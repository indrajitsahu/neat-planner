-- Run once in Supabase: SQL Editor -> New query -> Run.
create table if not exists public.planner_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.planner_state enable row level security;

-- Each user can only see and change their own row.
drop policy if exists "own row select" on public.planner_state;
drop policy if exists "own row insert" on public.planner_state;
drop policy if exists "own row update" on public.planner_state;
drop policy if exists "own row delete" on public.planner_state;
create policy "own row select" on public.planner_state for select using (auth.uid() = user_id);
create policy "own row insert" on public.planner_state for insert with check (auth.uid() = user_id);
create policy "own row update" on public.planner_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own row delete" on public.planner_state for delete using (auth.uid() = user_id);


-- Travel: shared trips, members (by email) and trip chat. Safe to re-run.
create table if not exists public.travel_trips (
  id text primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.travel_members (
  trip_id text not null references public.travel_trips (id) on delete cascade,
  email text not null,
  primary key (trip_id, email)
);

create table if not exists public.travel_messages (
  id uuid primary key default gen_random_uuid(),
  trip_id text not null references public.travel_trips (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null default '',
  body jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.travel_trips enable row level security;
alter table public.travel_members enable row level security;
alter table public.travel_messages enable row level security;

-- security definer so the policies below can check membership without recursing into each other
create or replace function public.is_trip_owner(t text) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from travel_trips where id = t and owner_id = auth.uid());
$$;

create or replace function public.can_access_trip(t text) returns boolean
language sql security definer stable set search_path = public as $$
  select public.is_trip_owner(t)
      or exists (select 1 from travel_members where trip_id = t and email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

drop policy if exists "trip read" on public.travel_trips;
drop policy if exists "trip insert" on public.travel_trips;
drop policy if exists "trip update" on public.travel_trips;
drop policy if exists "trip delete" on public.travel_trips;
create policy "trip read" on public.travel_trips for select using (public.can_access_trip(id));
create policy "trip insert" on public.travel_trips for insert with check (owner_id = auth.uid());
create policy "trip update" on public.travel_trips for update using (public.can_access_trip(id)) with check (public.can_access_trip(id));
create policy "trip delete" on public.travel_trips for delete using (owner_id = auth.uid());

drop policy if exists "member read" on public.travel_members;
drop policy if exists "member invite" on public.travel_members;
drop policy if exists "member remove" on public.travel_members;
create policy "member read" on public.travel_members for select using (public.can_access_trip(trip_id));
create policy "member invite" on public.travel_members for insert with check (public.is_trip_owner(trip_id));
create policy "member remove" on public.travel_members for delete using (public.is_trip_owner(trip_id));

drop policy if exists "message read" on public.travel_messages;
drop policy if exists "message send" on public.travel_messages;
drop policy if exists "message update" on public.travel_messages;
create policy "message read" on public.travel_messages for select using (public.can_access_trip(trip_id));
create policy "message send" on public.travel_messages for insert with check (author_id = auth.uid() and public.can_access_trip(trip_id));
-- any trip member can accept or reject a proposed activity
create policy "message update" on public.travel_messages for update using (public.can_access_trip(trip_id));

-- Live chat and plan edits
do $$ begin
  alter publication supabase_realtime add table public.travel_messages;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.travel_trips;
exception when duplicate_object then null; end $$;

-- Travel friends and direct messages (by email). Safe to re-run.
create table if not exists public.travel_friends (
  owner_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  nickname text,
  created_at timestamptz not null default now(),
  primary key (owner_id, email)
);

create table if not exists public.travel_direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  sender_email text not null,
  sender_name text not null default '',
  recipient_email text not null,
  body jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists travel_dm_recipient on public.travel_direct_messages (recipient_email);
create index if not exists travel_dm_sender on public.travel_direct_messages (sender_id);
-- Photos, shared reminders, events and proposals in direct messages (Friends tab)
alter table public.travel_direct_messages add column if not exists attachment jsonb;

alter table public.travel_friends enable row level security;
alter table public.travel_direct_messages enable row level security;

drop policy if exists "friends own" on public.travel_friends;
create policy "friends own" on public.travel_friends for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "dm read" on public.travel_direct_messages;
drop policy if exists "dm send" on public.travel_direct_messages;
drop policy if exists "dm update" on public.travel_direct_messages;
create policy "dm read" on public.travel_direct_messages for select
  using (sender_id = auth.uid() or recipient_email = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "dm send" on public.travel_direct_messages for insert
  with check (sender_id = auth.uid() and sender_email = lower(coalesce(auth.jwt() ->> 'email', '')));
-- either side can accept or reject a proposed activity
create policy "dm update" on public.travel_direct_messages for update
  using (sender_id = auth.uid() or recipient_email = lower(coalesce(auth.jwt() ->> 'email', '')));

do $$ begin
  alter publication supabase_realtime add table public.travel_direct_messages;
exception when duplicate_object then null; end $$;
