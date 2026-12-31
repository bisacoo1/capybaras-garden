-- Server status for the opening loading screen: one public app_config row
-- carrying the maintenance flag, plus a get_server_status() RPC that returns
-- the flag together with the database's own clock (so the client can correct
-- its seasonal/maintenance gates with the server-time offset).
--
-- Flip maintenance on with:
--   update public.app_config set maintenance = true, updated_at = now() where id;

create table if not exists public.app_config (
  id boolean primary key default true check (id),
  maintenance boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.app_config (id, maintenance)
values (true, false)
on conflict (id) do nothing;

alter table public.app_config enable row level security;

revoke all on public.app_config from anon;
revoke all on public.app_config from authenticated;
grant select on public.app_config to anon, authenticated;

drop policy if exists "Anyone can read app config" on public.app_config;
create policy "Anyone can read app config"
on public.app_config
for select
to anon, authenticated
using (true);

create or replace function public.get_server_status()
returns table (server_time timestamptz, maintenance boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select now(), coalesce((select maintenance from public.app_config where app_config.id), false);
$$;

revoke all on function public.get_server_status() from public;
grant execute on function public.get_server_status() to anon, authenticated;
