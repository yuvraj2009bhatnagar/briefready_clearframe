-- Run this once in your Supabase Dashboard -> SQL Editor -> New Query

create table if not exists public.briefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  original_text text not null,
  brief_json jsonb not null,
  voice_history_json jsonb not null default '[]'::jsonb,
  confirmed_count integer not null default 0,
  unclear_count integer not null default 0,
  missing_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_briefs_user_updated
  on public.briefs (user_id, updated_at desc);

alter table public.briefs enable row level security;

grant select, insert, update, delete on public.briefs to authenticated, service_role;

drop policy if exists "Users can view their own briefs" on public.briefs;
create policy "Users can view their own briefs"
  on public.briefs for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own briefs" on public.briefs;
create policy "Users can insert their own briefs"
  on public.briefs for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own briefs" on public.briefs;
create policy "Users can update their own briefs"
  on public.briefs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own briefs" on public.briefs;
create policy "Users can delete their own briefs"
  on public.briefs for delete
  using (auth.uid() = user_id);
