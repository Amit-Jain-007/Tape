-- ============================================================================
-- Tape cloud storage: run this ONCE in Supabase -> SQL Editor -> New query -> Run
-- Safe to run again later (it only creates what is missing).
-- ============================================================================

-- 1) Trades: one row per trade. Screenshots are NOT stored here, only their file paths.
create table if not exists public.trades (
  user_id    uuid    not null default auth.uid() references auth.users(id) on delete cascade,
  id         text    not null,
  data       jsonb   not null default '{}'::jsonb,
  updated_at bigint  not null,                   -- when the trade was last edited (ms, set by the app)
  deleted    boolean not null default false,     -- deleted trades stay as markers so other devices remove them too
  synced_at  timestamptz not null default now(), -- set by the server, used to fetch "what changed"
  primary key (user_id, id)
);
create index if not exists trades_user_synced on public.trades (user_id, synced_at);

-- 2) Settings: goals, rules, setups, wallet addresses, weekly goals...
create table if not exists public.settings (
  user_id    uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  key        text   not null,
  value      jsonb,
  updated_at bigint not null,
  synced_at  timestamptz not null default now(),
  primary key (user_id, key)
);
create index if not exists settings_user_synced on public.settings (user_id, synced_at);

-- 3) The server stamps every write, so devices with wrong clocks never miss changes.
create or replace function public.tape_stamp() returns trigger
language plpgsql as $$ begin new.synced_at := now(); return new; end $$;
drop trigger if exists trades_stamp on public.trades;
create trigger trades_stamp before insert or update on public.trades for each row execute function public.tape_stamp();
drop trigger if exists settings_stamp on public.settings;
create trigger settings_stamp before insert or update on public.settings for each row execute function public.tape_stamp();

-- 4) Privacy: every person can only ever see and change THEIR OWN rows.
alter table public.trades   enable row level security;
alter table public.settings enable row level security;
grant select, insert, update, delete on public.trades   to authenticated;
grant select, insert, update, delete on public.settings to authenticated;
drop policy if exists "own trades" on public.trades;
create policy "own trades" on public.trades for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 5) Private storage bucket for screenshots. Each person's files live in a folder named after their user id.
insert into storage.buckets (id, name, public) values ('shots', 'shots', false)
on conflict (id) do nothing;
drop policy if exists "own shots read"   on storage.objects;
drop policy if exists "own shots add"    on storage.objects;
drop policy if exists "own shots change" on storage.objects;
drop policy if exists "own shots delete" on storage.objects;
create policy "own shots read"   on storage.objects for select to authenticated
  using (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own shots add"    on storage.objects for insert to authenticated
  with check (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own shots change" on storage.objects for update to authenticated
  using (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own shots delete" on storage.objects for delete to authenticated
  using (bucket_id = 'shots' and (storage.foldername(name))[1] = auth.uid()::text);
