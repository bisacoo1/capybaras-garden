alter table public.player_profiles
  add column if not exists friend_code text;

alter table public.player_profiles
  alter column friend_code set default
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

update public.player_profiles
set friend_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
where friend_code is null;

alter table public.player_profiles
  alter column friend_code set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'player_profiles_friend_code_format'
      and conrelid = 'public.player_profiles'::regclass
  ) then
    alter table public.player_profiles
      add constraint player_profiles_friend_code_format
      check (friend_code ~ '^[0-9A-F]{12}$');
  end if;
end;
$$;

create unique index if not exists player_profiles_friend_code_unique
  on public.player_profiles (friend_code);

revoke update on public.player_profiles from authenticated;
grant update (nickname) on public.player_profiles to authenticated;

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (sender_id <> recipient_id)
);

create unique index if not exists friend_requests_one_active_pair
  on public.friend_requests (
    least(sender_id, recipient_id),
    greatest(sender_id, recipient_id)
  )
  where status in ('pending', 'accepted');

create table if not exists public.player_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.friend_requests enable row level security;
alter table public.player_blocks enable row level security;

revoke all on public.friend_requests from anon, authenticated;
revoke all on public.player_blocks from anon, authenticated;
grant select on public.friend_requests, public.player_blocks to authenticated;

drop policy if exists "Players read their own friend requests" on public.friend_requests;
create policy "Players read their own friend requests"
on public.friend_requests
for select
to authenticated
using (
  (select auth.uid()) = sender_id
  or (select auth.uid()) = recipient_id
);

drop policy if exists "Players read their own blocks" on public.player_blocks;
create policy "Players read their own blocks"
on public.player_blocks
for select
to authenticated
using ((select auth.uid()) = blocker_id);

create or replace function public.get_my_friend_code()
returns table (nickname text, friend_code text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.nickname, p.friend_code
  from public.player_profiles p
  where p.user_id = (select auth.uid());
$$;

create or replace function public.list_my_friends()
returns table (user_id uuid, nickname text, friend_code text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when f.sender_id = (select auth.uid()) then f.recipient_id
      else f.sender_id
    end,
    p.nickname,
    p.friend_code
  from public.friend_requests f
  join public.player_profiles p
    on p.user_id = case
      when f.sender_id = (select auth.uid()) then f.recipient_id
      else f.sender_id
    end
  where f.status = 'accepted'
    and (
      f.sender_id = (select auth.uid())
      or f.recipient_id = (select auth.uid())
    )
    and not exists (
      select 1
      from public.player_blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.user_id)
         or (b.blocker_id = p.user_id and b.blocked_id = (select auth.uid()))
    )
  order by p.nickname;
$$;

create or replace function public.list_my_friend_requests()
returns table (
  request_id uuid,
  direction text,
  status text,
  user_id uuid,
  nickname text,
  friend_code text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    f.id,
    case when f.recipient_id = (select auth.uid()) then 'incoming' else 'outgoing' end,
    f.status,
    p.user_id,
    p.nickname,
    p.friend_code
  from public.friend_requests f
  join public.player_profiles p
    on p.user_id = case
      when f.recipient_id = (select auth.uid()) then f.sender_id
      else f.recipient_id
    end
  where f.status = 'pending'
    and (
      f.sender_id = (select auth.uid())
      or f.recipient_id = (select auth.uid())
    )
  order by f.created_at desc;
$$;

create or replace function public.list_my_blocked_players()
returns table (user_id uuid, nickname text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, p.nickname
  from public.player_blocks b
  join public.player_profiles p on p.user_id = b.blocked_id
  where b.blocker_id = (select auth.uid())
  order by p.nickname;
$$;

create or replace function public.send_friend_request(p_friend_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_user_id uuid;
  existing_status text;
  existing_sender_id uuid;
  new_request_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_friend_code is null or btrim(p_friend_code) !~ '^[0-9A-Fa-f]{12}$' then
    raise exception 'Enter a valid 12-character friend code.';
  end if;

  select p.user_id into target_user_id
  from public.player_profiles p
  where p.friend_code = upper(btrim(p_friend_code));

  if target_user_id is null then
    raise exception 'Friend code not found.';
  end if;
  if target_user_id = current_user_id then
    raise exception 'You cannot add your own friend code.';
  end if;
  if exists (
    select 1
    from public.player_blocks b
    where (b.blocker_id = current_user_id and b.blocked_id = target_user_id)
       or (b.blocker_id = target_user_id and b.blocked_id = current_user_id)
  ) then
    raise exception 'A friend request cannot be sent for this player.';
  end if;

  select f.status, f.sender_id
  into existing_status, existing_sender_id
  from public.friend_requests f
  where least(f.sender_id, f.recipient_id) = least(current_user_id, target_user_id)
    and greatest(f.sender_id, f.recipient_id) = greatest(current_user_id, target_user_id)
    and f.status in ('pending', 'accepted');

  if existing_status = 'accepted' then
    raise exception 'You are already friends.';
  elsif existing_status = 'pending' and existing_sender_id = current_user_id then
    raise exception 'Your friend request is already pending.';
  elsif existing_status = 'pending' then
    raise exception 'This player already sent you a request. Accept it from Incoming requests.';
  end if;

  insert into public.friend_requests (sender_id, recipient_id)
  values (current_user_id, target_user_id)
  returning id into new_request_id;

  return new_request_id;
exception
  when unique_violation then
    raise exception 'A friend request already exists. Refresh your list.';
end;
$$;

create or replace function public.accept_friend_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  request_sender_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  select f.sender_id into request_sender_id
  from public.friend_requests f
  where f.id = p_request_id
    and f.recipient_id = current_user_id
    and f.status = 'pending'
  for update;

  if request_sender_id is null then
    raise exception 'This friend request is no longer available.';
  end if;
  if exists (
    select 1
    from public.player_blocks b
    where (b.blocker_id = current_user_id and b.blocked_id = request_sender_id)
       or (b.blocker_id = request_sender_id and b.blocked_id = current_user_id)
  ) then
    raise exception 'This friend request cannot be accepted.';
  end if;

  update public.friend_requests
  set status = 'accepted', responded_at = now()
  where id = p_request_id;
  return true;
end;
$$;

create or replace function public.decline_friend_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  update public.friend_requests
  set status = 'declined', responded_at = now()
  where id = p_request_id
    and recipient_id = current_user_id
    and status = 'pending';

  if not found then
    raise exception 'This friend request is no longer available.';
  end if;
  return true;
end;
$$;

create or replace function public.remove_friend(p_friend_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  delete from public.friend_requests
  where status = 'accepted'
    and (
      (sender_id = current_user_id and recipient_id = p_friend_id)
      or (sender_id = p_friend_id and recipient_id = current_user_id)
    );

  if not found then
    raise exception 'This friend is no longer on your list.';
  end if;
  return true;
end;
$$;

create or replace function public.block_player(p_blocked_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_blocked_user_id = current_user_id then
    raise exception 'You cannot block yourself.';
  end if;
  if not exists (
    select 1 from public.player_profiles p where p.user_id = p_blocked_user_id
  ) then
    raise exception 'Player not found.';
  end if;

  insert into public.player_blocks (blocker_id, blocked_id)
  values (current_user_id, p_blocked_user_id)
  on conflict do nothing;

  delete from public.friend_requests
  where (sender_id = current_user_id and recipient_id = p_blocked_user_id)
     or (sender_id = p_blocked_user_id and recipient_id = current_user_id);
  return true;
end;
$$;

create or replace function public.unblock_player(p_blocked_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;

  delete from public.player_blocks
  where blocker_id = current_user_id
    and blocked_id = p_blocked_user_id;
  if not found then
    raise exception 'This player is not on your blocked list.';
  end if;
  return true;
end;
$$;

revoke all on function public.get_my_friend_code() from public, anon;
revoke all on function public.list_my_friends() from public, anon;
revoke all on function public.list_my_friend_requests() from public, anon;
revoke all on function public.list_my_blocked_players() from public, anon;
revoke all on function public.send_friend_request(text) from public, anon;
revoke all on function public.accept_friend_request(uuid) from public, anon;
revoke all on function public.decline_friend_request(uuid) from public, anon;
revoke all on function public.remove_friend(uuid) from public, anon;
revoke all on function public.block_player(uuid) from public, anon;
revoke all on function public.unblock_player(uuid) from public, anon;

grant execute on function public.get_my_friend_code() to authenticated;
grant execute on function public.list_my_friends() to authenticated;
grant execute on function public.list_my_friend_requests() to authenticated;
grant execute on function public.list_my_blocked_players() to authenticated;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.accept_friend_request(uuid) to authenticated;
grant execute on function public.decline_friend_request(uuid) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.block_player(uuid) to authenticated;
grant execute on function public.unblock_player(uuid) to authenticated;
