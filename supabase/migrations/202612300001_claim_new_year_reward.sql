-- One New Year reward claim per player per event year, enforced server-side.
-- The event runs Dec 30 (Philippine time) through Jan 3/4, so the server
-- accepts claims while Manila time is Dec 30-31 or Jan 1-4; the event year is
-- the upcoming January year in December and the current year in January.
-- Returns the updated save, or null when the expected save is stale (the
-- client refreshes its baseline and can retry). Re-claiming within the same
-- event year is idempotent and returns the current save unchanged.

create or replace function public.claim_new_year_reward(
  p_expected_save jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  current_save jsonb;
  new_save jsonb;
  manila_now timestamp;
  event_year text;
  claimed_years jsonb;
  new_claimed_years jsonb;
  owned_outfits jsonb;
  girl_owned_outfits jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;
  if p_expected_save is null or jsonb_typeof(p_expected_save) <> 'object' then
    raise exception 'A garden save must be a JSON object.';
  end if;
  perform public.validate_player_save(p_expected_save);

  select save into current_save
  from public.player_saves
  where user_id = auth.uid()
  for update;

  if current_save is null then
    return null;
  end if;
  if current_save is distinct from p_expected_save then
    return null;
  end if;

  manila_now := clock_timestamp() at time zone 'Asia/Manila';
  if extract(month from manila_now) = 12 then
    if extract(day from manila_now) < 30 then
      raise exception 'The New Year reward is not available yet.';
    end if;
    event_year := to_char(manila_now + interval '1 year', 'YYYY');
  elsif extract(month from manila_now) = 1 then
    if extract(day from manila_now) > 4 then
      raise exception 'The New Year reward has ended.';
    end if;
    event_year := to_char(manila_now, 'YYYY');
  else
    raise exception 'The New Year reward is not available yet.';
  end if;

  claimed_years := coalesce(
    current_save -> 'newYear' -> 'rewardClaimedYears',
    '[]'::jsonb
  );
  if claimed_years @> to_jsonb(event_year) then
    return current_save;
  end if;

  new_claimed_years := claimed_years || to_jsonb(event_year);
  -- The reward ids are registered in both character catalogs, so grant them
  -- to both owned lists regardless of the active capybara; the reward
  -- belongs to the player, not to one character.
  select coalesce(jsonb_agg(distinct elem), '[]'::jsonb)
    into owned_outfits
    from jsonb_array_elements(
      coalesce(current_save -> 'ownedOutfits', '[]'::jsonb)
      || '["gold_crown_2027", "party_hat_blue"]'::jsonb
    ) as elem;
  select coalesce(jsonb_agg(distinct elem), '[]'::jsonb)
    into girl_owned_outfits
    from jsonb_array_elements(
      coalesce(current_save -> 'girlOwnedOutfits', '[]'::jsonb)
      || '["gold_crown_2027", "party_hat_blue"]'::jsonb
    ) as elem;

  new_save := current_save
    || jsonb_build_object(
      'coins',
      coalesce((current_save ->> 'coins')::bigint, 0) + 500
    )
    || jsonb_build_object('ownedOutfits', owned_outfits)
    || jsonb_build_object('girlOwnedOutfits', girl_owned_outfits)
    || jsonb_build_object(
      'newYear',
      coalesce(current_save -> 'newYear', '{}'::jsonb)
        || jsonb_build_object('rewardClaimedYears', new_claimed_years)
    );

  perform public.validate_player_save(new_save);

  update public.player_saves
  set save = new_save, save_version = 1
  where user_id = auth.uid();

  return new_save;
end;
$$;

revoke all on function public.claim_new_year_reward(jsonb) from public, anon;
grant execute on function public.claim_new_year_reward(jsonb) to authenticated;
