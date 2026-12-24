create table if not exists public.player_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null
    check (nickname ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,18}[A-Za-z0-9]$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.create_player_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_nickname text;
begin
  requested_nickname := btrim(coalesce(new.raw_user_meta_data ->> 'nickname', ''));
  if requested_nickname !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,18}[A-Za-z0-9]$' then
    requested_nickname := 'Capybara';
  end if;

  insert into public.player_profiles (user_id, nickname)
  values (new.id, requested_nickname)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists create_player_profile_after_signup on auth.users;
create trigger create_player_profile_after_signup
after insert on auth.users
for each row execute function public.create_player_profile_for_new_user();

create or replace function public.set_player_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_player_profile_updated_at on public.player_profiles;
create trigger set_player_profile_updated_at
before update on public.player_profiles
for each row execute function public.set_player_profile_updated_at();

alter table public.player_profiles enable row level security;
revoke all on public.player_profiles from anon;
grant select, update on public.player_profiles to authenticated;

drop policy if exists "Players read their own profile" on public.player_profiles;
create policy "Players read their own profile"
on public.player_profiles
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Players update their own profile" on public.player_profiles;
create policy "Players update their own profile"
on public.player_profiles
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
