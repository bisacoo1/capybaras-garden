-- Limits password guessing for username sign-in. The edge function records every failed attempt
-- against both the username and the caller's IP, and refuses sign-in while a key is locked.

create table if not exists public.sign_in_attempts (
  attempt_key text primary key,
  failed_count integer not null default 0 check (failed_count >= 0),
  window_started_at timestamptz not null default clock_timestamp(),
  locked_until timestamptz
);

alter table public.sign_in_attempts enable row level security;
revoke all on public.sign_in_attempts from public, anon, authenticated;

create or replace function public.is_sign_in_allowed(p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_attempt public.sign_in_attempts%rowtype;
begin
  select * into current_attempt
  from public.sign_in_attempts a
  where a.attempt_key = p_key;
  if found and current_attempt.locked_until is not null
    and current_attempt.locked_until > clock_timestamp() then
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.record_sign_in_failure(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  now_ts timestamptz := clock_timestamp();
  current_attempt public.sign_in_attempts%rowtype;
  window_length interval := interval '15 minutes';
  max_failures integer := 5;
begin
  select * into current_attempt
  from public.sign_in_attempts a
  where a.attempt_key = p_key
  for update;

  if not found or current_attempt.window_started_at < now_ts - window_length then
    insert into public.sign_in_attempts (attempt_key, failed_count, window_started_at, locked_until)
    values (p_key, 1, now_ts, null)
    on conflict (attempt_key) do update
      set failed_count = 1,
          window_started_at = now_ts,
          locked_until = null;
  else
    update public.sign_in_attempts
    set failed_count = current_attempt.failed_count + 1,
        locked_until = case
          when current_attempt.failed_count + 1 >= max_failures then now_ts + window_length
          else current_attempt.locked_until
        end
    where attempt_key = p_key;
  end if;
end;
$$;

create or replace function public.clear_sign_in_failures(p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.sign_in_attempts where attempt_key = p_key;
$$;

revoke all on function public.is_sign_in_allowed(text) from public, anon, authenticated;
revoke all on function public.record_sign_in_failure(text) from public, anon, authenticated;
revoke all on function public.clear_sign_in_failures(text) from public, anon, authenticated;
grant execute on function public.is_sign_in_allowed(text) to service_role;
grant execute on function public.record_sign_in_failure(text) to service_role;
grant execute on function public.clear_sign_in_failures(text) to service_role;
