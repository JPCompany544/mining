-- ==============================================================================
-- CHUKO MINING - USER ACTIVITY & LIVE TELEMETRY SCHEMA
-- ==============================================================================
create table if not exists public.user_activity (
  id uuid default gen_random_uuid() primary key,
  visitor_id text not null,
  user_id uuid references auth.users(id) on delete set null,
  user_email text,
  action text not null,
  label text not null,
  page text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_activity_created_at on public.user_activity(created_at desc);
create index if not exists idx_user_activity_user_id on public.user_activity(user_id);
create index if not exists idx_user_activity_visitor_id on public.user_activity(visitor_id);

alter table public.user_activity enable row level security;

drop policy if exists "Service role full access on user_activity" on public.user_activity;
create policy "Service role full access on user_activity"
  on public.user_activity
  for all
  to service_role
  using (true)
  with check (true);

grant usage on schema public to anon, authenticated, service_role;
grant all on table public.user_activity to anon, authenticated, service_role;
