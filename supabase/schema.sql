-- English Me — Supabase schema
-- Run once in Supabase Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run.

-- 1) Online lesson content ---------------------------------------------------
create table if not exists public.lessons (
  id          text primary key,              -- e.g. 'b1-07'
  level       text not null check (level in ('A1','A2','B1','B2','C1')),
  ord         int  not null default 1,
  data        jsonb not null,                -- full Lesson object (see src/types.ts)
  published   boolean not null default true,
  updated_at  timestamptz not null default now()
);
create index if not exists lessons_level_idx on public.lessons(level, ord);

alter table public.lessons enable row level security;

-- Only signed-in users can read lessons. Nobody can write via the API
-- (edit content in the dashboard Table Editor / SQL Editor instead).
drop policy if exists "lessons readable by signed-in users" on public.lessons;
create policy "lessons readable by signed-in users"
  on public.lessons for select
  to authenticated
  using (published = true);

-- 2) Personal progress (one JSON document per user) -------------------------
create table if not exists public.user_state (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  state       jsonb not null,
  updated_at  timestamptz not null default now()
);

alter table public.user_state enable row level security;

drop policy if exists "own state select" on public.user_state;
drop policy if exists "own state insert" on public.user_state;
drop policy if exists "own state update" on public.user_state;
create policy "own state select" on public.user_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "own state insert" on public.user_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own state update" on public.user_state for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 3) Keep updated_at fresh on lesson edits ----------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists lessons_touch on public.lessons;
create trigger lessons_touch before update on public.lessons
  for each row execute function public.touch_updated_at();

-- 4) Append-only learning history (v2) --------------------------------------
-- Every pre-test, post-test, finished lesson and placement test is stored as its own row,
-- so history survives even if the progress document is ever overwritten.
create table if not exists public.activity (
  id          uuid primary key,                 -- generated on the device (idempotent retries)
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('pretest','posttest','lesson','placement','review')),
  lesson_id   text,
  score       int,
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists activity_user_idx on public.activity(user_id, created_at desc);

alter table public.activity enable row level security;
drop policy if exists "own activity select" on public.activity;
drop policy if exists "own activity insert" on public.activity;
create policy "own activity select" on public.activity for select to authenticated using ((select auth.uid()) = user_id);
create policy "own activity insert" on public.activity for insert to authenticated with check ((select auth.uid()) = user_id);
-- no update/delete policies: history can only grow.
