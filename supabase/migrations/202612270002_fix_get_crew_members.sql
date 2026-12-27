create or replace function public.get_crew_members(p_crew_id uuid)
returns table (
  user_id uuid, nickname text, role text, joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if not exists (
    select 1
    from public.crew_members as cm
    where cm.crew_id = p_crew_id
      and cm.user_id = current_user_id
  ) then
    raise exception 'You can only view members of your own crew.';
  end if;
  return query
  select cm.user_id, pp.nickname, cm.role, cm.joined_at
  from public.crew_members as cm
  join public.player_profiles as pp on pp.user_id = cm.user_id
  where cm.crew_id = p_crew_id
  order by cm.joined_at;
end;
$$;
