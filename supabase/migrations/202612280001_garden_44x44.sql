-- Garden expansion to the CoC-size 44x44 village (1,936 playable tiles,
-- 2,500 tiles including the decorative border). Supersedes
-- validate_player_save from 202612250001 and collect_friend_crop from
-- 202612240010: plot/soil/fence bounds widen from the legacy 16x9 (cols
-- 0-15, rows 0-8) to cols/rows 0-43, the player may stand anywhere in the
-- 44x44 area (0-44 on either axis), and the soil/fence caps rise to 512.
-- Everything else is unchanged. The two bounded-value helpers from
-- 202612250001 are repeated here so this migration also works standalone on
-- a project where that migration was never applied.

create or replace function public.is_bounded_integer(value jsonb, min_value bigint, max_value bigint)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(value) = 'number'
      and (value #>> '{}')::numeric = trunc((value #>> '{}')::numeric)
      and (value #>> '{}')::numeric between min_value and max_value,
    false
  );
$$;

create or replace function public.is_bounded_number(value jsonb, min_value numeric, max_value numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(value) = 'number'
      and (value #>> '{}')::numeric between min_value and max_value,
    false
  );
$$;

create or replace function public.validate_player_save(p_save jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  crops text[] := array['carrot', 'daisy', 'strawberry', 'sunflower'];
  base_plot_keys text[] := array['5,4', '6,4', '7,4', '8,4', '5,5', '6,5', '7,5', '8,5'];
  allowed_plot_keys text[];
  item record;
  cell jsonb;
  plot_key text;
  plot jsonb;
begin
  if jsonb_typeof(p_save) is distinct from 'object' then
    raise exception 'A garden save must be a JSON object.';
  end if;
  if octet_length(p_save::text) > 1000000 then
    raise exception 'The garden save is too large.';
  end if;

  if not public.is_bounded_integer(p_save -> 'coins', 0, 1000000000000) then
    raise exception 'Invalid coin balance.';
  end if;
  if not public.is_bounded_integer(p_save -> 'gems', 0, 1000000000) then
    raise exception 'Invalid gem balance.';
  end if;
  if not public.is_bounded_integer(p_save -> 'level', 1, 999) then
    raise exception 'Invalid player level.';
  end if;
  if not public.is_bounded_integer(p_save -> 'xp', 0, 1000000000) then
    raise exception 'Invalid experience.';
  end if;
  if p_save -> 'goldenCarrots' is not null
    and not public.is_bounded_integer(p_save -> 'goldenCarrots', 0, 1000000000) then
    raise exception 'Invalid golden carrot count.';
  end if;
  foreach plot_key in array array['soilInventory', 'fenceInventory'] loop
    if p_save -> plot_key is not null
      and not public.is_bounded_integer(p_save -> plot_key, 0, 1000000) then
      raise exception 'Invalid garden inventory.';
    end if;
  end loop;

  -- Seeds and harvests: only known crops, whole non-negative counts.
  foreach plot_key in array array['seeds', 'harvests'] loop
    if jsonb_typeof(p_save -> plot_key) is distinct from 'object' then
      raise exception 'Invalid % inventory.', plot_key;
    end if;
    for item in select key, value from jsonb_each(p_save -> plot_key) loop
      if item.key <> all (crops)
        or not public.is_bounded_integer(item.value, 0, 1000000000) then
        raise exception 'Invalid % inventory.', plot_key;
      end if;
    end loop;
  end loop;

  if p_save -> 'fertilizerInventory' is not null then
    if jsonb_typeof(p_save -> 'fertilizerInventory') is distinct from 'object' then
      raise exception 'Invalid fertilizer inventory.';
    end if;
    for item in select key, value from jsonb_each(p_save -> 'fertilizerInventory') loop
      if item.key not in ('basic', 'super')
        or not public.is_bounded_integer(item.value, 0, 1000000) then
        raise exception 'Invalid fertilizer inventory.';
      end if;
    end loop;
  end if;

  if jsonb_typeof(p_save -> 'gardenSoilTiles') is distinct from 'array'
    and p_save -> 'gardenSoilTiles' is not null then
    raise exception 'Invalid garden soil tiles.';
  end if;
  if jsonb_array_length(coalesce(p_save -> 'gardenSoilTiles', '[]'::jsonb)) > 512 then
    raise exception 'Too many garden soil tiles.';
  end if;
  for cell in select value from jsonb_array_elements(coalesce(p_save -> 'gardenSoilTiles', '[]'::jsonb)) loop
    if not public.is_bounded_integer(cell -> 'col', 0, 43)
      or not public.is_bounded_integer(cell -> 'row', 0, 43) then
      raise exception 'Invalid garden soil tile.';
    end if;
  end loop;

  if p_save -> 'placedGardenFences' is not null then
    if jsonb_typeof(p_save -> 'placedGardenFences') is distinct from 'array'
      or jsonb_array_length(p_save -> 'placedGardenFences') > 512 then
      raise exception 'Invalid garden fences.';
    end if;
    for cell in select value from jsonb_array_elements(p_save -> 'placedGardenFences') loop
      if not public.is_bounded_integer(cell -> 'col', 0, 43)
        or not public.is_bounded_integer(cell -> 'row', 0, 43)
        or cell ->> 'orientation' not in ('horizontal', 'vertical') then
        raise exception 'Invalid garden fence.';
      end if;
    end loop;
  end if;

  -- Plots may only exist on the fixed garden cells or on soil tiles the player owns.
  select coalesce(array_agg(format('%s,%s', c ->> 'col', c ->> 'row')), '{}'::text[])
    into allowed_plot_keys
  from jsonb_array_elements(coalesce(p_save -> 'gardenSoilTiles', '[]'::jsonb)) as c;
  allowed_plot_keys := base_plot_keys || allowed_plot_keys;

  if jsonb_typeof(p_save -> 'plots') is distinct from 'object' then
    raise exception 'Invalid garden plots.';
  end if;
  for item in select key, value from jsonb_each(p_save -> 'plots') loop
    plot := item.value;
    if item.key !~ '^([0-9]|[12][0-9]|3[0-9]|4[0-3]),([0-9]|[12][0-9]|3[0-9]|4[0-3])$' or not (item.key = any (allowed_plot_keys)) then
      raise exception 'A garden plot is on an invalid cell.';
    end if;
    if jsonb_typeof(plot) is distinct from 'object'
      or not (plot ->> 'crop' is null or plot ->> 'crop' = any (crops))
      or not public.is_bounded_integer(plot -> 'stage', 0, 2)
      or not (plot ? 'wateredUntil')
      or not (plot -> 'wateredUntil' = 'null'::jsonb
        or public.is_bounded_number(plot -> 'wateredUntil', 0, 1e15))
      or not (coalesce(plot -> 'growthDuration', 'null'::jsonb) = 'null'::jsonb
        or public.is_bounded_number(plot -> 'growthDuration', 0, 1e15))
      or not (coalesce(plot ->> 'fertilizer', 'none') in ('none', 'basic', 'super'))
      or not (plot -> 'isGolden' is null or jsonb_typeof(plot -> 'isGolden') = 'boolean')
    then
      raise exception 'A garden plot has invalid data.';
    end if;
  end loop;

  if jsonb_typeof(p_save -> 'player') is distinct from 'object'
    or not public.is_bounded_number(p_save -> 'player' -> 'col', 0, 44)
    or not public.is_bounded_number(p_save -> 'player' -> 'row', 0, 44) then
    raise exception 'Invalid player position.';
  end if;
  if coalesce(p_save ->> 'facing', '') not in ('up', 'down', 'left', 'right')
    or not (coalesce(p_save ->> 'selectedSeed', '') = any (crops)) then
    raise exception 'Invalid player settings.';
  end if;
  if jsonb_typeof(p_save -> 'settings') is distinct from 'object'
    or jsonb_typeof(p_save -> 'settings' -> 'musicEnabled') is distinct from 'boolean'
    or jsonb_typeof(p_save -> 'settings' -> 'soundEnabled') is distinct from 'boolean' then
    raise exception 'Invalid settings.';
  end if;

  if p_save -> 'petCare' is not null then
    foreach plot_key in array array['hunger', 'cleanliness', 'energy', 'mood'] loop
      if not public.is_bounded_number(p_save -> 'petCare' -> plot_key, 0, 100) then
        raise exception 'Invalid pet care state.';
      end if;
    end loop;
    if not public.is_bounded_number(p_save -> 'petCare' -> 'updatedAt', 0, 1e15) then
      raise exception 'Invalid pet care state.';
    end if;
  end if;

  if p_save -> 'animalRequests' is not null then
    foreach plot_key in array array['bunny', 'duck'] loop
      if jsonb_typeof(p_save -> 'animalRequests' -> plot_key) is distinct from 'object'
        or not (
          coalesce(p_save -> 'animalRequests' -> plot_key -> 'quantity', 'null'::jsonb) = 'null'::jsonb
          or public.is_bounded_integer(p_save -> 'animalRequests' -> plot_key -> 'quantity', 1, 5)
        )
        or not (
          coalesce(p_save -> 'animalRequests' -> plot_key -> 'nextRequestAt', 'null'::jsonb) = 'null'::jsonb
          or public.is_bounded_number(p_save -> 'animalRequests' -> plot_key -> 'nextRequestAt', 0, 1e15)
        ) then
        raise exception 'Invalid animal requests.';
      end if;
    end loop;
  end if;

  if p_save -> 'ownedOutfits' is not null and (
      jsonb_typeof(p_save -> 'ownedOutfits') is distinct from 'array'
      or jsonb_array_length(p_save -> 'ownedOutfits') > 500) then
    raise exception 'Invalid owned outfits.';
  end if;
  if p_save -> 'ownedDecorations' is not null and (
      jsonb_typeof(p_save -> 'ownedDecorations') is distinct from 'array'
      or jsonb_array_length(p_save -> 'ownedDecorations') > 500) then
    raise exception 'Invalid owned decorations.';
  end if;
  if p_save -> 'appliedFriendGiftIds' is not null and (
      jsonb_typeof(p_save -> 'appliedFriendGiftIds') is distinct from 'array'
      or jsonb_array_length(p_save -> 'appliedFriendGiftIds') > 100000) then
    raise exception 'Invalid applied gift list.';
  end if;
end;
$$;

revoke all on function public.is_bounded_integer(jsonb, bigint, bigint) from public, anon;
revoke all on function public.is_bounded_number(jsonb, numeric, numeric) from public, anon;
revoke all on function public.validate_player_save(jsonb) from public, anon;
grant execute on function public.is_bounded_integer(jsonb, bigint, bigint) to authenticated;
grant execute on function public.is_bounded_number(jsonb, numeric, numeric) to authenticated;
grant execute on function public.validate_player_save(jsonb) to authenticated;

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
  if p_plot_key is null or p_plot_key !~ '^([0-9]|[12][0-9]|3[0-9]|4[0-3]),([0-9]|[12][0-9]|3[0-9]|4[0-3])$' then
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
