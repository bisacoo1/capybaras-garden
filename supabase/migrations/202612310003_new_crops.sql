-- Six new crops (cabbage, corn, eggplant, pumpkin, watermelon, pineapple).
-- Widens every server-side crop registry that hardcoded the original four:
-- player-save validation, friend-garden crop collection (guard dog notices),
-- friend-gift seed amounts, and crew seed/crop requests. Function bodies are
-- the latest deployed versions with only the crop lists extended.

create or replace function public.validate_player_save(p_save jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  crops text[] := array['carrot', 'daisy', 'strawberry', 'sunflower', 'cabbage', 'corn', 'eggplant', 'pumpkin', 'watermelon', 'pineapple'];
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
  if jsonb_array_length(coalesce(p_save -> 'gardenSoilTiles', '[]'::jsonb)) > 128 then
    raise exception 'Too many garden soil tiles.';
  end if;
  for cell in select value from jsonb_array_elements(coalesce(p_save -> 'gardenSoilTiles', '[]'::jsonb)) loop
    if not public.is_bounded_integer(cell -> 'col', 0, 23)
      or not public.is_bounded_integer(cell -> 'row', 0, 17) then
      raise exception 'Invalid garden soil tile.';
    end if;
  end loop;

  if p_save -> 'placedGardenFences' is not null then
    if jsonb_typeof(p_save -> 'placedGardenFences') is distinct from 'array'
      or jsonb_array_length(p_save -> 'placedGardenFences') > 256 then
      raise exception 'Invalid garden fences.';
    end if;
    for cell in select value from jsonb_array_elements(p_save -> 'placedGardenFences') loop
      if not public.is_bounded_integer(cell -> 'col', 0, 23)
        or not public.is_bounded_integer(cell -> 'row', 0, 17)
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
    if item.key !~ '^(0|[1-9]|1[0-9]|2[0-3]),(0|[1-9]|1[0-7])$' or not (item.key = any (allowed_plot_keys)) then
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
    or not public.is_bounded_number(p_save -> 'player' -> 'col', 0, 24)
    or not public.is_bounded_number(p_save -> 'player' -> 'row', 0, 18) then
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
  if p_plot_key is null or p_plot_key !~ '^(0|[1-9]|1[0-9]|2[0-3]),(0|[1-9]|1[0-7])$' then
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
  if crop_name is null or crop_name not in ('carrot', 'daisy', 'strawberry', 'sunflower', 'cabbage', 'corn', 'eggplant', 'pumpkin', 'watermelon', 'pineapple') then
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

create or replace function public.send_friend_gift(
  p_recipient_id uuid,
  p_coins bigint,
  p_gems bigint,
  p_seeds jsonb,
  p_message_id text,
  p_expected_save jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  server_now timestamptz := now();
  current_save jsonb;
  updated_save jsonb;
  current_seeds jsonb;
  updated_seeds jsonb;
  current_coins bigint;
  current_gems bigint;
  carrot_seeds bigint;
  daisy_seeds bigint;
  strawberry_seeds bigint;
  sunflower_seeds bigint;
  cabbage_seeds bigint;
  corn_seeds bigint;
  eggplant_seeds bigint;
  pumpkin_seeds bigint;
  watermelon_seeds bigint;
  pineapple_seeds bigint;
  carrot_gift bigint;
  daisy_gift bigint;
  strawberry_gift bigint;
  sunflower_gift bigint;
  cabbage_gift bigint;
  corn_gift bigint;
  eggplant_gift bigint;
  pumpkin_gift bigint;
  watermelon_gift bigint;
  pineapple_gift bigint;
  new_gift_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_recipient_id is null or p_recipient_id = current_user_id then
    raise exception 'Choose a different friend to receive this gift.';
  end if;
  if p_coins is null or p_gems is null or p_coins < 0 or p_gems < 0 then
    raise exception 'Gift amounts must be zero or more.';
  end if;
  if p_message_id is null or p_message_id not in (
    'thinking_of_you',
    'happy_holidays',
    'merry_christmas',
    'happy_new_year'
  ) then
    raise exception 'Choose a valid gift message.';
  end if;
  if p_seeds is null or jsonb_typeof(p_seeds) <> 'object' then
    raise exception 'Gift seed amounts are invalid.';
  end if;
  if not (p_seeds ?& array['carrot', 'daisy', 'strawberry', 'sunflower', 'cabbage', 'corn', 'eggplant', 'pumpkin', 'watermelon', 'pineapple'])
    or (p_seeds - array['carrot', 'daisy', 'strawberry', 'sunflower', 'cabbage', 'corn', 'eggplant', 'pumpkin', 'watermelon', 'pineapple']) <> '{}'::jsonb
  then
    raise exception 'Gift seed amounts are invalid.';
  end if;
  if coalesce(p_seeds ->> 'carrot', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'daisy', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'strawberry', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'sunflower', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'cabbage', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'corn', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'eggplant', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'pumpkin', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'watermelon', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'pineapple', '') !~ '^[0-9]+$'
  then
    raise exception 'Gift seed amounts must be whole numbers.';
  end if;

  carrot_gift := (p_seeds ->> 'carrot')::bigint;
  daisy_gift := (p_seeds ->> 'daisy')::bigint;
  strawberry_gift := (p_seeds ->> 'strawberry')::bigint;
  sunflower_gift := (p_seeds ->> 'sunflower')::bigint;
  cabbage_gift := (p_seeds ->> 'cabbage')::bigint;
  corn_gift := (p_seeds ->> 'corn')::bigint;
  eggplant_gift := (p_seeds ->> 'eggplant')::bigint;
  pumpkin_gift := (p_seeds ->> 'pumpkin')::bigint;
  watermelon_gift := (p_seeds ->> 'watermelon')::bigint;
  pineapple_gift := (p_seeds ->> 'pineapple')::bigint;
  if p_coins > 9007199254740991
    or p_gems > 9007199254740991
    or carrot_gift > 9007199254740991
    or daisy_gift > 9007199254740991
    or strawberry_gift > 9007199254740991
    or sunflower_gift > 9007199254740991
    or cabbage_gift > 9007199254740991
    or corn_gift > 9007199254740991
    or eggplant_gift > 9007199254740991
    or pumpkin_gift > 9007199254740991
    or watermelon_gift > 9007199254740991
    or pineapple_gift > 9007199254740991
  then
    raise exception 'Gift amounts exceed the supported limit.';
  end if;
  if p_coins::numeric + p_gems::numeric + carrot_gift::numeric + daisy_gift::numeric
    + strawberry_gift::numeric + sunflower_gift::numeric
    + cabbage_gift::numeric + corn_gift::numeric + eggplant_gift::numeric
    + pumpkin_gift::numeric + watermelon_gift::numeric + pineapple_gift::numeric <= 0 then
    raise exception 'Choose at least one item to send.';
  end if;
  if not exists (
    select 1
    from public.friend_requests f
    where f.status = 'accepted'
      and (
        (f.sender_id = current_user_id and f.recipient_id = p_recipient_id)
        or (f.sender_id = p_recipient_id and f.recipient_id = current_user_id)
      )
  ) or exists (
    select 1
    from public.player_blocks b
    where (b.blocker_id = current_user_id and b.blocked_id = p_recipient_id)
       or (b.blocker_id = p_recipient_id and b.blocked_id = current_user_id)
  ) then
    raise exception 'Gifts can only be sent to an accepted friend.';
  end if;

  select s.save
    into current_save
  from public.player_saves s
  where s.user_id = current_user_id
  for update;

  if current_save is null then
    raise exception 'Sync your garden save before sending a gift.';
  end if;
  if p_expected_save is null or current_save <> p_expected_save then
    raise exception 'Your garden save changed. Sync it and try again.';
  end if;
  if coalesce(current_save ->> 'coins', '') !~ '^[0-9]+$'
    or coalesce(current_save ->> 'gems', '') !~ '^[0-9]+$'
    or jsonb_typeof(current_save -> 'seeds') <> 'object'
    or coalesce(current_save -> 'seeds' ->> 'carrot', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'daisy', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'strawberry', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'sunflower', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'cabbage', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'corn', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'eggplant', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'pumpkin', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'watermelon', '') !~ '^[0-9]+$'
    or coalesce(current_save -> 'seeds' ->> 'pineapple', '') !~ '^[0-9]+$'
  then
    raise exception 'Your garden save has invalid gift balances.';
  end if;

  current_coins := (current_save ->> 'coins')::bigint;
  current_gems := (current_save ->> 'gems')::bigint;
  current_seeds := current_save -> 'seeds';
  carrot_seeds := (current_seeds ->> 'carrot')::bigint;
  daisy_seeds := (current_seeds ->> 'daisy')::bigint;
  strawberry_seeds := (current_seeds ->> 'strawberry')::bigint;
  sunflower_seeds := (current_seeds ->> 'sunflower')::bigint;
  cabbage_seeds := (current_seeds ->> 'cabbage')::bigint;
  corn_seeds := (current_seeds ->> 'corn')::bigint;
  eggplant_seeds := (current_seeds ->> 'eggplant')::bigint;
  pumpkin_seeds := (current_seeds ->> 'pumpkin')::bigint;
  watermelon_seeds := (current_seeds ->> 'watermelon')::bigint;
  pineapple_seeds := (current_seeds ->> 'pineapple')::bigint;

  if current_coins < p_coins
    or current_gems < p_gems
    or carrot_seeds < carrot_gift
    or daisy_seeds < daisy_gift
    or strawberry_seeds < strawberry_gift
    or sunflower_seeds < sunflower_gift
    or cabbage_seeds < cabbage_gift
    or corn_seeds < corn_gift
    or eggplant_seeds < eggplant_gift
    or pumpkin_seeds < pumpkin_gift
    or watermelon_seeds < watermelon_gift
    or pineapple_seeds < pineapple_gift
  then
    raise exception 'You do not have enough coins, gems, or seeds for this gift.';
  end if;

  updated_seeds := jsonb_set(current_seeds, '{carrot}', to_jsonb(carrot_seeds - carrot_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{daisy}', to_jsonb(daisy_seeds - daisy_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{strawberry}', to_jsonb(strawberry_seeds - strawberry_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{sunflower}', to_jsonb(sunflower_seeds - sunflower_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{cabbage}', to_jsonb(cabbage_seeds - cabbage_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{corn}', to_jsonb(corn_seeds - corn_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{eggplant}', to_jsonb(eggplant_seeds - eggplant_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{pumpkin}', to_jsonb(pumpkin_seeds - pumpkin_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{watermelon}', to_jsonb(watermelon_seeds - watermelon_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{pineapple}', to_jsonb(pineapple_seeds - pineapple_gift), true);
  updated_save := jsonb_set(current_save, '{coins}', to_jsonb(current_coins - p_coins), true);
  updated_save := jsonb_set(updated_save, '{gems}', to_jsonb(current_gems - p_gems), true);
  updated_save := jsonb_set(updated_save, '{seeds}', updated_seeds, true);

  update public.player_saves
  set save = updated_save
  where user_id = current_user_id;

  insert into public.friend_gifts (
    sender_id,
    recipient_id,
    coins,
    gems,
    seeds,
    message_id,
    sent_date,
    sent_at
  )
  values (
    current_user_id,
    p_recipient_id,
    p_coins,
    p_gems,
    p_seeds,
    p_message_id,
    (server_now at time zone 'UTC')::date,
    server_now
  )
  returning id into new_gift_id;

  return new_gift_id;
exception
  when unique_violation then
    raise exception 'You already sent a gift to this friend today.';
end;
$$;

revoke all on function public.send_friend_gift(uuid, bigint, bigint, jsonb, text, jsonb) from public, anon;
grant execute on function public.send_friend_gift(uuid, bigint, bigint, jsonb, text, jsonb) to authenticated;

create or replace function public.create_crew_request(
  p_kind text, p_crop text, p_amount integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  crew_id uuid := public.current_crew_id();
  new_request_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if crew_id is null then
    raise exception 'Join a crew before posting a request.';
  end if;
  if p_kind = 'coins' then
    if p_crop is not null then
      raise exception 'Coin requests do not have a crop.';
    end if;
    if p_amount is null or p_amount < 1 or p_amount > 10000 then
      raise exception 'Coin requests must be between 1 and 10000.';
    end if;
  elsif p_kind in ('seeds', 'crops') then
    if p_crop not in ('carrot', 'daisy', 'strawberry', 'sunflower', 'cabbage', 'corn', 'eggplant', 'pumpkin', 'watermelon', 'pineapple') then
      raise exception 'Choose a crop for seed and crop requests.';
    end if;
    if p_amount is null or p_amount < 1 or p_amount > 50 then
      raise exception 'Seed and crop requests must be between 1 and 50.';
    end if;
  else
    raise exception 'Requests can be for seeds, crops, or coins.';
  end if;
  -- One request every 30 minutes per player.
  if exists (
    select 1 from public.crew_requests
    where requester_id = current_user_id
      and created_at > now() - interval '30 minutes'
  ) then
    raise exception 'You can post a new request every 30 minutes.';
  end if;
  insert into public.crew_requests (crew_id, requester_id, kind, crop, amount)
  values (crew_id, current_user_id, p_kind, p_crop, p_amount)
  returning id into new_request_id;
  return new_request_id;
end;
$$;

alter table public.crew_requests drop constraint if exists crew_requests_crop_check;
alter table public.crew_requests
  add constraint crew_requests_crop_check
  check (crop is null or crop in ('carrot', 'daisy', 'strawberry', 'sunflower', 'cabbage', 'corn', 'eggplant', 'pumpkin', 'watermelon', 'pineapple'));

alter table public.guard_dog_collection_notices drop constraint if exists guard_dog_collection_notices_crop_check;
alter table public.guard_dog_collection_notices
  add constraint guard_dog_collection_notices_crop_check
  check (crop in ('carrot', 'daisy', 'strawberry', 'sunflower', 'cabbage', 'corn', 'eggplant', 'pumpkin', 'watermelon', 'pineapple'));
