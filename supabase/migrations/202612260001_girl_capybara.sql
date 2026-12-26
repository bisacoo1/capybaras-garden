create or replace function public.get_friend_garden(p_owner_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  server_now timestamptz := clock_timestamp();
  owner_save jsonb;
  plots_for_view jsonb;
  dog public.guard_dogs%rowtype;
  owner_nickname text;
  plot_key text;
  plot_value jsonb;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_owner_id is null then
    raise exception 'Choose a garden.';
  end if;
  if p_owner_id <> current_user_id and (
    not exists (
      select 1
      from public.friend_requests f
      where f.status = 'accepted'
        and (
          (f.sender_id = current_user_id and f.recipient_id = p_owner_id)
          or (f.sender_id = p_owner_id and f.recipient_id = current_user_id)
        )
    ) or exists (
      select 1
      from public.player_blocks b
      where (b.blocker_id = current_user_id and b.blocked_id = p_owner_id)
         or (b.blocker_id = p_owner_id and b.blocked_id = current_user_id)
    )
  ) then
    raise exception 'You can only visit an accepted friend.';
  end if;

  select s.save into owner_save
  from public.player_saves s
  where s.user_id = p_owner_id;
  if owner_save is null then
    raise exception 'This friend has not synced a garden yet.';
  end if;
  select p.nickname into owner_nickname
  from public.player_profiles p
  where p.user_id = p_owner_id;
  if owner_nickname is null then
    raise exception 'This garden owner is unavailable.';
  end if;

  select d.* into dog
  from public.guard_dogs d
  where d.owner_id = p_owner_id;

  plots_for_view := owner_save -> 'plots';
  if jsonb_typeof(plots_for_view) = 'object' then
    for plot_key, plot_value in
      select key, value from jsonb_each(plots_for_view)
    loop
      if plot_value ->> 'stage' = '1'
        and coalesce(plot_value ->> 'wateredUntil', '') ~ '^[0-9]+$'
        and (plot_value ->> 'wateredUntil')::numeric
          <= extract(epoch from server_now) * 1000
      then
        plots_for_view := jsonb_set(
          plots_for_view,
          array[plot_key, 'stage'],
          '2'::jsonb,
          false
        );
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'owner_id', p_owner_id,
    'owner_nickname', owner_nickname,
    'plots', coalesce(plots_for_view, '{}'::jsonb),
    'garden_soil_tiles', coalesce(owner_save -> 'gardenSoilTiles', '[]'::jsonb),
    'placed_garden_fences', coalesce(owner_save -> 'placedGardenFences', '[]'::jsonb),
    'player', coalesce(owner_save -> 'player', '{"col":7,"row":6}'::jsonb),
    'facing', coalesce(owner_save -> 'facing', '"up"'::jsonb),
    'equipped_outfits',
      coalesce(owner_save -> 'equippedOutfits', '{"body":null,"neck":null,"face":null,"head":null}'::jsonb),
    'capybara_type', coalesce(owner_save -> 'selectedCapybara', '"boy"'::jsonb),
    'girl_equipped_outfits',
      coalesce(owner_save -> 'girlEquippedOutfits', '{"dress":null,"accessory":null,"head":null}'::jsonb),
    'dog_status', jsonb_build_object(
      'is_awake', coalesce(dog.awake_until > server_now, false),
      'awake_until', dog.awake_until,
      'free_feed_available',
        coalesce(dog.free_feed_date is distinct from (server_now at time zone 'UTC')::date, true)
    )
  );
end;
$$;
