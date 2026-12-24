drop function if exists public.get_my_friend_code();
drop function if exists public.send_friend_request(text);

alter table public.player_profiles
  drop constraint if exists player_profiles_friend_code_format;

drop index if exists public.player_profiles_friend_code_unique;

alter table public.player_profiles
  drop column if exists friend_code;

create index if not exists player_profiles_nickname_lower_idx
  on public.player_profiles (lower(nickname));

create function public.search_players_by_nickname(p_nickname text)
returns table (user_id uuid, nickname text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  nickname_query text := btrim(coalesce(p_nickname, ''));
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if nickname_query !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{0,18}[A-Za-z0-9]$' then
    raise exception 'Enter a valid nickname.';
  end if;

  return query
  select p.user_id, p.nickname
  from public.player_profiles p
  where lower(p.nickname) = lower(nickname_query)
    and p.user_id <> current_user_id
    and not exists (
      select 1
      from public.player_blocks b
      where (b.blocker_id = current_user_id and b.blocked_id = p.user_id)
         or (b.blocker_id = p.user_id and b.blocked_id = current_user_id)
    )
    and not exists (
      select 1
      from public.friend_requests f
      where least(f.sender_id, f.recipient_id) = least(current_user_id, p.user_id)
        and greatest(f.sender_id, f.recipient_id) = greatest(current_user_id, p.user_id)
        and f.status in ('pending', 'accepted')
    )
  order by p.user_id;
end;
$$;

create function public.send_friend_request(p_target_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_user_id uuid := p_target_user_id;
  existing_status text;
  existing_sender_id uuid;
  new_request_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if target_user_id is null or target_user_id = current_user_id then
    raise exception 'Choose another player.';
  end if;
  if not exists (
    select 1
    from public.player_profiles p
    where p.user_id = target_user_id
  ) then
    raise exception 'This player is no longer available.';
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

revoke all on function public.search_players_by_nickname(text) from public, anon;
revoke all on function public.send_friend_request(uuid) from public, anon;
grant execute on function public.search_players_by_nickname(text) to authenticated;
grant execute on function public.send_friend_request(uuid) to authenticated;
