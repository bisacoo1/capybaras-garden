create or replace function public.collect_friend_crop(
  p_owner_id uuid,
  p_plot_key text,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  locked_user uuid;
  locked_save jsonb;
  owner_save jsonb;
  visitor_save jsonb;
  updated_owner_save jsonb;
  updated_visitor_save jsonb;
  owner_plots jsonb;
  plot_value jsonb;
  crop_name text;
  stage_number integer;
  watered_until numeric;
  server_now timestamptz;
  current_harvests bigint;
  updated_harvests bigint;
  dog public.guard_dogs%rowtype;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_owner_id is null or p_owner_id = current_user_id then
    raise exception 'Choose a different friend''s garden.';
  end if;
  if p_plot_key is null or p_plot_key !~ '^(0|[1-9]|1[0-5]),[0-8]$' then
    raise exception 'Choose a garden plot.';
  end if;
  if not exists (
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
  ) then
    raise exception 'You can only collect crops from an accepted friend.';
  end if;

  for locked_user, locked_save in
    select s.user_id, s.save
    from public.player_saves s
    where s.user_id in (p_owner_id, current_user_id)
    order by s.user_id
    for update
  loop
    if locked_user = p_owner_id then
      owner_save := locked_save;
    else
      visitor_save := locked_save;
    end if;
  end loop;
  if owner_save is null then
    raise exception 'This friend has not synced a garden yet.';
  end if;
  if visitor_save is null then
    raise exception 'Sync your garden before collecting a crop.';
  end if;
  if p_expected_save is null or visitor_save <> p_expected_save then
    raise exception 'Your garden save changed. Sync it and try again.';
  end if;

  insert into public.guard_dogs (owner_id)
  values (p_owner_id)
  on conflict (owner_id) do nothing;
  select d.* into dog
  from public.guard_dogs d
  where d.owner_id = p_owner_id
  for update;
  server_now := clock_timestamp();
  if dog.awake_until > server_now then
    return jsonb_build_object(
      'status', 'guarded',
      'dog_status', jsonb_build_object(
        'is_awake', true,
        'awake_until', dog.awake_until,
        'free_feed_available',
          coalesce(dog.free_feed_date is distinct from (server_now at time zone 'UTC')::date, true)
      )
    );
  end if;

  owner_plots := owner_save -> 'plots';
  if jsonb_typeof(owner_plots) <> 'object' or not (owner_plots ? p_plot_key) then
    return jsonb_build_object('status', 'empty');
  end if;
  if p_plot_key not in ('5,4', '6,4', '7,4', '8,4', '5,5', '6,5', '7,5', '8,5')
    and not exists (
      select 1
      from jsonb_array_elements(
        case
          when jsonb_typeof(owner_save -> 'gardenSoilTiles') = 'array'
            then owner_save -> 'gardenSoilTiles'
          else '[]'::jsonb
        end
      ) as soil(cell)
      where soil.cell ->> 'col' = split_part(p_plot_key, ',', 1)
        and soil.cell ->> 'row' = split_part(p_plot_key, ',', 2)
    )
  then
    return jsonb_build_object('status', 'empty');
  end if;
  plot_value := owner_plots -> p_plot_key;
  if coalesce(plot_value ->> 'isGolden', 'false') = 'true' then
    return jsonb_build_object('status', 'not_collectable');
  end if;
  crop_name := plot_value ->> 'crop';
  if crop_name is null or crop_name not in ('carrot', 'daisy', 'strawberry', 'sunflower') then
    return jsonb_build_object('status', 'empty');
  end if;
  if coalesce(plot_value ->> 'stage', '') !~ '^[0-2]$' then
    raise exception 'This garden plot has invalid growth data.';
  end if;
  stage_number := (plot_value ->> 'stage')::integer;
  if stage_number = 1 and coalesce(plot_value ->> 'wateredUntil', '') ~ '^[0-9]+$' then
    watered_until := (plot_value ->> 'wateredUntil')::numeric;
    if watered_until <= extract(epoch from server_now) * 1000 then
      stage_number := 2;
    end if;
  end if;
  if stage_number < 2 then
    return jsonb_build_object('status', 'not_ripe');
  end if;

  if coalesce(visitor_save -> 'harvests' ->> crop_name, '') !~ '^[0-9]+$' then
    raise exception 'Your harvest inventory is invalid.';
  end if;
  current_harvests := (visitor_save -> 'harvests' ->> crop_name)::bigint;
  if current_harvests >= 9007199254740991 then
    raise exception 'Your harvest inventory is full.';
  end if;
  updated_harvests := current_harvests + 1;
  updated_visitor_save := jsonb_set(
    visitor_save,
    array['harvests', crop_name],
    to_jsonb(updated_harvests),
    false
  );
  updated_owner_save := jsonb_set(
    owner_save,
    array['plots', p_plot_key],
    '{"crop":null,"stage":0,"wateredUntil":null}'::jsonb,
    false
  );

  update public.player_saves
  set save = updated_owner_save
  where user_id = p_owner_id;
  update public.player_saves
  set save = updated_visitor_save
  where user_id = current_user_id;
  insert into public.guard_dog_collection_notices (owner_id, visitor_id, crop, plot_key)
  values (p_owner_id, current_user_id, crop_name, p_plot_key);

  return jsonb_build_object(
    'status', 'collected',
    'crop', crop_name,
    'visitor_harvest', updated_harvests,
    'dog_status', jsonb_build_object(
      'is_awake', false,
      'awake_until', dog.awake_until,
      'free_feed_available',
        coalesce(dog.free_feed_date is distinct from (server_now at time zone 'UTC')::date, true)
    )
  );
end;
$$;
