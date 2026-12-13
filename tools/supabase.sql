-- Run once as project owner in Supabase SQL Editor.
-- The old shared typewords_data table has no reliable owner column.
-- Leave it untouched and import a trusted local backup after signing in.
begin;

create table if not exists public.typewords_user_data (
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('dict', 'setting', 'practice_word', 'practice_article')),
  data jsonb,
  data_version integer not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, type)
);

alter table public.typewords_user_data enable row level security;
revoke all on public.typewords_user_data from public, anon, authenticated;
grant select, insert, update on public.typewords_user_data to authenticated;

drop policy if exists typewords_owner on public.typewords_user_data;
create policy typewords_owner on public.typewords_user_data
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;
