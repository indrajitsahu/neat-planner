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

