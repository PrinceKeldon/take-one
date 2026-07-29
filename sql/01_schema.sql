-- Content Idea Companion — v0 schema
-- Single-user build. No auth table needed; user_id defaults to 'me'.
-- Run this in the Supabase SQL editor.

create extension if not exists "pgcrypto";

-- ============================
-- prompts: the curated bank
-- ============================
create table if not exists prompts (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  context_tag text not null check (context_tag in ('home','commuting','coffee','reading','music','outside')),
  tone_tag text check (tone_tag in ('reflective','funny','educational','story','hot_take','sensory')),
  times_shown int not null default 0,
  times_used int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_prompts_context on prompts (context_tag);

-- ============================
-- user_events: every shown/used/skipped action
-- ============================
create table if not exists user_events (
  id uuid primary key default gen_random_uuid(),
  user_id text not null default 'me',
  context_tag text not null,
  prompt_id uuid references prompts(id),
  action text not null check (action in ('shown','used','skipped')),
  created_at timestamptz not null default now()
);

create index if not exists idx_events_prompt on user_events (prompt_id);
create index if not exists idx_events_created on user_events (created_at);

-- ============================
-- streaks: one row, since it's just you
-- ============================
create table if not exists streaks (
  user_id text primary key default 'me',
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_active_date date
);

insert into streaks (user_id) values ('me')
on conflict (user_id) do nothing;

-- ============================
-- RLS: open policies since this is personal + anon-key only
-- Tighten later if you ever add real users.
-- ============================
alter table prompts enable row level security;
alter table user_events enable row level security;
alter table streaks enable row level security;

create policy "anon full access prompts" on prompts
  for all using (true) with check (true);

create policy "anon full access events" on user_events
  for all using (true) with check (true);

create policy "anon full access streaks" on streaks
  for all using (true) with check (true);

-- ============================
-- Helper view: which prompts are actually performing
-- (used / shown ratio, per context) — this is your "intelligence"
-- for v0 without any ML.
-- ============================
create or replace view prompt_performance as
select
  id,
  text,
  context_tag,
  tone_tag,
  times_shown,
  times_used,
  case when times_shown = 0 then 0
       else round(times_used::numeric / times_shown, 2)
  end as use_rate
from prompts
where active = true
order by use_rate desc;
