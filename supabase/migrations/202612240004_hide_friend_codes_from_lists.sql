drop function if exists public.list_my_friends();
create function public.list_my_friends()
returns table (user_id uuid, nickname text)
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
    p.nickname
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

drop function if exists public.list_my_friend_requests();
create function public.list_my_friend_requests()
returns table (
  request_id uuid,
  direction text,
  status text,
  user_id uuid,
  nickname text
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
    p.nickname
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

revoke all on function public.list_my_friends() from public, anon;
revoke all on function public.list_my_friend_requests() from public, anon;
grant execute on function public.list_my_friends() to authenticated;
grant execute on function public.list_my_friend_requests() to authenticated;
