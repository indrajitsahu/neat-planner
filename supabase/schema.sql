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
      or exists (select 1 from travel_members where trip_id = t and lower(trim(email)) = lower(coalesce(auth.jwt() ->> 'email', '')));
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
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  user_email text,
  friend_email text not null,
  friend_name text,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_email)
);
-- Older installs used owner_id/email/nickname: rename them in place so no friend is lost
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'travel_friends' and column_name = 'owner_id') then
    alter table public.travel_friends rename column owner_id to user_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'travel_friends' and column_name = 'email') then
    alter table public.travel_friends rename column email to friend_email;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'travel_friends' and column_name = 'nickname') then
    alter table public.travel_friends rename column nickname to friend_name;
  end if;
end $$;
alter table public.travel_friends add column if not exists id uuid default gen_random_uuid();
alter table public.travel_friends add column if not exists user_email text;
update public.travel_friends f set user_email = lower(u.email) from auth.users u where u.id = f.user_id and f.user_email is null;
update public.travel_friends set friend_email = lower(trim(friend_email)) where friend_email <> lower(trim(friend_email));
create unique index if not exists travel_friends_pair on public.travel_friends (user_id, friend_email);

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
drop policy if exists "friends added me" on public.travel_friends;
create policy "friends own" on public.travel_friends for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- People who added me can see me in their list, and I can see them in mine
create policy "friends added me" on public.travel_friends for select
  using (friend_email = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "dm read" on public.travel_direct_messages;
drop policy if exists "dm send" on public.travel_direct_messages;
drop policy if exists "dm update" on public.travel_direct_messages;
create policy "dm read" on public.travel_direct_messages for select
  using (sender_id = auth.uid() or lower(trim(recipient_email)) = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "dm send" on public.travel_direct_messages for insert
  with check (sender_id = auth.uid() and sender_email = lower(coalesce(auth.jwt() ->> 'email', '')));
-- either side can accept or reject a proposed activity
create policy "dm update" on public.travel_direct_messages for update
  using (sender_id = auth.uid() or lower(trim(recipient_email)) = lower(coalesce(auth.jwt() ->> 'email', '')));

do $$ begin
  alter publication supabase_realtime add table public.travel_direct_messages;
exception when duplicate_object then null; end $$;

-- Live crew changes: being added to a trip shows it in Travel without a reload
do $$ begin
  alter publication supabase_realtime add table public.travel_members;
exception when duplicate_object then null; end $$;


-- ============================================================================
-- Leaderboard: active time per signed-in user, recorded by a heartbeat
-- ============================================================================
create table if not exists public.user_usage_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  email text not null default '',
  avatar_url text,
  total_seconds bigint not null default 0,
  last_seen timestamptz not null default now()
);
alter table public.user_usage_stats enable row level security;
drop policy if exists "usage own" on public.user_usage_stats;
create policy "usage own" on public.user_usage_stats for select using (user_id = auth.uid());

-- Adds active seconds; capped by the time since the last beat so a client cannot inflate it
drop function if exists public.record_usage_heartbeat(int, text, text);
create or replace function public.record_usage_heartbeat(p_seconds int, p_display_name text default null, p_avatar_url text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  add_s int;
  result bigint;
begin
  if uid is null then return 0; end if;
  insert into user_usage_stats (user_id, display_name, email, avatar_url, total_seconds, last_seen)
  values (uid, coalesce(left(p_display_name, 80), ''), lower(coalesce(auth.jwt() ->> 'email', '')), p_avatar_url, 0, now() - interval '1 minute')
  on conflict (user_id) do nothing;
  -- 10-second cooldown between counted beats; the client keeps refused seconds and sends them later
  if coalesce(p_seconds, 0) > 0 and exists (select 1 from user_usage_stats where user_id = uid and last_seen > now() - interval '10 seconds') then
    return (select total_seconds from user_usage_stats where user_id = uid);
  end if;
  select least(greatest(coalesce(p_seconds, 0), 0), 120, ceil(extract(epoch from now() - last_seen))::int + 5)
    into add_s from user_usage_stats where user_id = uid;
  update user_usage_stats set
    total_seconds = total_seconds + add_s,
    last_seen = now(),
    display_name = coalesce(nullif(left(p_display_name, 80), ''), display_name),
    email = lower(coalesce(auth.jwt() ->> 'email', email)),
    avatar_url = coalesce(p_avatar_url, avatar_url)
  where user_id = uid
  returning total_seconds into result;
  return result;
end $$;

-- Every registered account, with its recorded time (0 until its first heartbeat)
create or replace view public.usage_players with (security_invoker = false) as
  select u.id as user_id,
    lower(u.email) as email,
    coalesce(nullif(s.display_name, ''), nullif(u.raw_user_meta_data ->> 'display_name', ''), nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1)) as display_name,
    coalesce(s.avatar_url, u.raw_user_meta_data ->> 'avatar_url') as avatar_url,
    coalesce(s.total_seconds, 0)::bigint as total_seconds,
    u.created_at
  from auth.users u left join public.user_usage_stats s on s.user_id = u.id;
revoke all on public.usage_players from anon, authenticated;

create or replace function public.get_my_usage_stats()
returns table (total_seconds bigint, global_rank bigint, total_users bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(me.total_seconds, 0),
    -- Sequential position (1, 2, 3...) in the same order as the global list, ties broken by sign-up time
    coalesce((select r from (select user_id, row_number() over (order by total_seconds desc, created_at) as r from usage_players) x where x.user_id = auth.uid()), (select count(*) + 1 from usage_players)),
    (select count(*) from usage_players)
  from (select 1) one left join usage_players me on me.user_id = auth.uid();
$$;

-- Top 100 registered accounts by active time (new accounts show 0s); no emails in the global list
create or replace function public.get_global_leaderboard()
returns table (rank bigint, display_name text, avatar_url text, total_seconds bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  select row_number() over (order by total_seconds desc, created_at), display_name, avatar_url, total_seconds, user_id = auth.uid()
  from usage_players
  order by total_seconds desc, created_at
  limit 100;
$$;

-- Me, my friends, and anyone I have messaged or who messaged me (registered accounts only)
create or replace function public.get_friends_leaderboard()
returns table (rank bigint, display_name text, email text, avatar_url text, total_seconds bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id, lower(coalesce(auth.jwt() ->> 'email', '')) as email),
  people as (
    select lower(trim(f.friend_email)) as email from travel_friends f, me where f.user_id = me.id
    union select lower(trim(f.user_email)) from travel_friends f, me where lower(trim(f.friend_email)) = me.email and f.user_email is not null
    union select lower(trim(d.recipient_email)) from travel_direct_messages d, me where d.sender_id = me.id
    union select lower(trim(d.sender_email)) from travel_direct_messages d, me where lower(trim(d.recipient_email)) = me.email
  )
  select row_number() over (order by p.total_seconds desc, p.created_at), p.display_name, p.email, p.avatar_url, p.total_seconds, p.user_id = me.id
  from usage_players p, me
  where p.user_id = me.id or p.email in (select email from people)
  order by p.total_seconds desc, p.created_at;
$$;

-- Add (or rename) a friend by email and return the saved row. Clear messages for bad input.
drop function if exists public.add_friend_safe(text, text);
create function public.add_friend_safe(p_friend_email text, p_friend_name text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  me_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  e text := lower(trim(coalesce(p_friend_email, '')));
  saved travel_friends;
begin
  if uid is null then raise exception 'Sign in to add friends'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e) > 254 then raise exception 'Enter a valid email address'; end if;
  if e = me_email then raise exception 'You can''t add yourself as a friend'; end if;
  insert into travel_friends (user_id, user_email, friend_email, friend_name)
  values (uid, me_email, e, nullif(left(trim(coalesce(p_friend_name, '')), 80), ''))
  on conflict (user_id, friend_email) do update
    set friend_name = coalesce(excluded.friend_name, travel_friends.friend_name), user_email = excluded.user_email
  returning * into saved;
  return to_json(saved);
end $$;

-- ============================================================================
-- Referrals: one code per user, one claim per new account
-- ============================================================================
create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.referrals (
  referred_id uuid primary key references auth.users (id) on delete cascade,
  referrer_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  referred_name text not null default '',
  referred_email text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists referrals_referrer on public.referrals (referrer_id);
alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
-- No direct table access: everything goes through the functions below

create or replace function public.get_or_create_my_referral_code()
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c text;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select code into c from referral_codes where user_id = uid;
  if c is not null then return c; end if;
  loop
    c := upper(substr(md5(gen_random_uuid()::text), 1, 8));
    begin
      insert into referral_codes (user_id, code) values (uid, c);
      return c;
    exception when unique_violation then
      select code into c from referral_codes where user_id = uid;
      if c is not null then return c; end if;
    end;
  end loop;
end $$;

-- Returns claimed | invalid | self | already | too_old (only accounts made in the last 7 days can claim)
create or replace function public.claim_referral(p_code text, p_referred_name text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  owner uuid;
  made timestamptz;
begin
  if uid is null then return 'invalid'; end if;
  select user_id into owner from referral_codes where code = upper(trim(p_code));
  if owner is null then return 'invalid'; end if;
  if owner = uid then return 'self'; end if;
  if exists (select 1 from referrals where referred_id = uid) then return 'already'; end if;
  select created_at into made from auth.users where id = uid;
  if made < now() - interval '7 days' then return 'too_old'; end if;
  insert into referrals (referred_id, referrer_id, code, referred_name, referred_email)
  values (uid, owner, upper(trim(p_code)), coalesce(p_referred_name, ''), lower(coalesce(auth.jwt() ->> 'email', '')))
  on conflict (referred_id) do nothing;
  return 'claimed';
end $$;

create or replace function public.get_my_referrals()
returns table (referred_name text, referred_email text, avatar_url text, joined_at timestamptz)
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(r.referred_name, ''), split_part(r.referred_email, '@', 1)), r.referred_email, u.avatar_url, r.created_at
  from referrals r left join user_usage_stats u on u.user_id = r.referred_id
  where r.referrer_id = auth.uid()
  order by r.created_at desc;
$$;

-- ============================================================================
-- Deleting chats. Permanent; the app asks for confirmation first.
-- ============================================================================
-- The whole conversation between me and one friend, both directions
create or replace function public.delete_direct_chat_thread(p_friend_email text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  me_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  e text := lower(trim(coalesce(p_friend_email, '')));
  n integer;
begin
  if uid is null then raise exception 'Sign in to delete chats'; end if;
  delete from travel_direct_messages
  where (sender_id = uid and lower(trim(recipient_email)) = e)
     or (lower(trim(sender_email)) = e and lower(trim(recipient_email)) = me_email);
  get diagnostics n = row_count;
  return n;
end $$;

-- One message I sent or received
create or replace function public.delete_single_direct_message(p_message_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  me_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if uid is null then raise exception 'Sign in to delete messages'; end if;
  delete from travel_direct_messages
  where id = p_message_id and (sender_id = uid or lower(trim(recipient_email)) = me_email);
  if not found then raise exception 'Message not found or not yours to delete'; end if;
end $$;

-- A trip's whole group chat; only the trip owner may clear it, since it removes everyone's messages
create or replace function public.delete_trip_chat_messages(p_trip_id text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if auth.uid() is null then raise exception 'Sign in to delete chats'; end if;
  if not exists (select 1 from travel_trips where id = p_trip_id and owner_id = auth.uid()) then
    raise exception 'Only the trip owner can delete this group chat';
  end if;
  delete from travel_messages where trip_id = p_trip_id;
  get diagnostics n = row_count;
  return n;
end $$;

-- Lifetime time for the signed-in account, its profile code (the referral code) and global rank, in one call
drop function if exists public.get_my_lifetime_profile();
create function public.get_my_lifetime_profile()
returns json language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  total bigint;
begin
  if uid is null then return null; end if;
  select coalesce(total_seconds, 0) into total from usage_players where user_id = uid;
  return json_build_object(
    'total_seconds', coalesce(total, 0),
    'profile_code', public.get_or_create_my_referral_code(),
    'global_rank', (select r from (select user_id, row_number() over (order by total_seconds desc, created_at) as r from usage_players) x where x.user_id = auth.uid()),
    'total_users', (select count(*) from usage_players)
  );
end $$;

grant execute on function public.delete_direct_chat_thread(text), public.delete_single_direct_message(uuid), public.delete_trip_chat_messages(text),
  public.get_my_lifetime_profile(), public.record_usage_heartbeat(int, text, text), public.get_my_usage_stats(), public.get_global_leaderboard(),
  public.get_friends_leaderboard(), public.add_friend_safe(text, text), public.get_or_create_my_referral_code(), public.claim_referral(text, text), public.get_my_referrals() to authenticated;

-- ============================================================================
-- Trip crew profiles
-- ============================================================================
-- Everyone on a trip (owner first) with the name and photo from their account; only for people on that trip
create or replace function public.get_trip_crew(p_trip_id text)
returns table (email text, display_name text, avatar_url text, is_owner boolean)
language sql security definer stable set search_path = public as $$
  with people as (
    select e, bool_or(o) as o from (
      select lower(u.email) as e, true as o from travel_trips t join auth.users u on u.id = t.owner_id where t.id = p_trip_id
      union all
      select lower(trim(m.email)), false from travel_members m where m.trip_id = p_trip_id
    ) x group by e
  )
  select p.e,
         coalesce(nullif(s.display_name, ''), u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', split_part(p.e, '@', 1)),
         coalesce(s.avatar_url, u.raw_user_meta_data ->> 'avatar_url'),
         p.o
  from people p
  left join auth.users u on lower(u.email) = p.e
  left join user_usage_stats s on s.user_id = u.id
  where public.can_access_trip(p_trip_id)
  order by p.o desc, 2;
$$;
revoke all on function public.get_trip_crew(text) from public, anon;
grant execute on function public.get_trip_crew(text) to authenticated;
