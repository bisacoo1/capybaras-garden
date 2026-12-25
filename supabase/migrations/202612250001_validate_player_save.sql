-- Server-side checks for account saves. The client is not trusted: a modified app could otherwise
-- write any balance. These checks reject malformed or out-of-range saves; they do not prove that a
-- particular change was earned (that needs server-side game actions).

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
  if jsonb_array_length(coalesce(p_save -> 'gardenSoilTiles', '[]'::jsonb)) > 128 then
    raise exception 'Too many garden soil tiles.';
  end if;
  for cell in select value from jsonb_array_elements(coalesce(p_save -> 'gardenSoilTiles', '[]'::jsonb)) loop
    if not public.is_bounded_integer(cell -> 'col', 0, 15)
      or not public.is_bounded_integer(cell -> 'row', 0, 8) then
      raise exception 'Invalid garden soil tile.';
    end if;
  end loop;

  if p_save -> 'placedGardenFences' is not null then
    if jsonb_typeof(p_save -> 'placedGardenFences') is distinct from 'array'
      or jsonb_array_length(p_save -> 'placedGardenFences') > 256 then
      raise exception 'Invalid garden fences.';
    end if;
    for cell in select value from jsonb_array_elements(p_save -> 'placedGardenFences') loop
      if not public.is_bounded_integer(cell -> 'col', 0, 15)
        or not public.is_bounded_integer(cell -> 'row', 0, 8)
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
    if item.key !~ '^(0|[1-9]|1[0-5]),[0-8]$' or not (item.key = any (allowed_plot_keys)) then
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
    or not public.is_bounded_number(p_save -> 'player' -> 'col', 0, 16)
    or not public.is_bounded_number(p_save -> 'player' -> 'row', 0, 9) then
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

create or replace function public.sync_player_save(
  p_expected_save jsonb,
  p_new_save jsonb
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  current_save jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;
  if p_new_save is null or jsonb_typeof(p_new_save) <> 'object' then
    raise exception 'A garden save must be a JSON object.';
  end if;
  perform public.validate_player_save(p_new_save);

  if p_expected_save is null then
    insert into public.player_saves (user_id, save, save_version)
    values (auth.uid(), p_new_save, 1)
    on conflict (user_id) do nothing;
    if found then
      return true;
    end if;
  else
    update public.player_saves
    set save = p_new_save, save_version = 1
    where user_id = auth.uid() and save = p_expected_save;
    if found then
      return true;
    end if;
  end if;

  select save into current_save
  from public.player_saves
  where user_id = auth.uid();

  return current_save = p_new_save;
end;
$$;

revoke all on function public.sync_player_save(jsonb, jsonb) from public, anon;
grant execute on function public.sync_player_save(jsonb, jsonb) to authenticated;
