alter table public.player_profiles
  add column if not exists username text;

alter table public.player_profiles
  drop constraint if exists player_profiles_username_format;
alter table public.player_profiles
  add constraint player_profiles_username_format
  check (username is null or username ~ '^[A-Za-z][A-Za-z0-9_]{2,19}$');

create unique index if not exists player_profiles_username_lower_unique
  on public.player_profiles (lower(username))
  where username is not null;

create or replace function public.create_player_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_nickname text;
  requested_username text;
begin
  requested_nickname := btrim(coalesce(new.raw_user_meta_data ->> 'nickname', ''));
  requested_username := btrim(coalesce(new.raw_user_meta_data ->> 'username', ''));

  if requested_nickname !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,18}[A-Za-z0-9]$' then
    requested_nickname := 'Capybara';
  end if;
  if requested_username !~ '^[A-Za-z][A-Za-z0-9_]{2,19}$' then
    requested_username := null;
  end if;

  insert into public.player_profiles (user_id, nickname, username)
  values (new.id, requested_nickname, requested_username)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create or replace function public.lookup_auth_email_for_username(p_username text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email
  from auth.users u
  join public.player_profiles p on p.user_id = u.id
  where lower(p.username) = lower(btrim(coalesce(p_username, '')))
    and p.username is not null
  limit 1;
$$;

revoke all on function public.lookup_auth_email_for_username(text) from public, anon, authenticated;
grant execute on function public.lookup_auth_email_for_username(text) to service_role;
