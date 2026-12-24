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
  carrot_gift bigint;
  daisy_gift bigint;
  strawberry_gift bigint;
  sunflower_gift bigint;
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
  if not (p_seeds ?& array['carrot', 'daisy', 'strawberry', 'sunflower'])
    or (p_seeds - array['carrot', 'daisy', 'strawberry', 'sunflower']) <> '{}'::jsonb
  then
    raise exception 'Gift seed amounts are invalid.';
  end if;
  if coalesce(p_seeds ->> 'carrot', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'daisy', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'strawberry', '') !~ '^[0-9]+$'
    or coalesce(p_seeds ->> 'sunflower', '') !~ '^[0-9]+$'
  then
    raise exception 'Gift seed amounts must be whole numbers.';
  end if;

  carrot_gift := (p_seeds ->> 'carrot')::bigint;
  daisy_gift := (p_seeds ->> 'daisy')::bigint;
  strawberry_gift := (p_seeds ->> 'strawberry')::bigint;
  sunflower_gift := (p_seeds ->> 'sunflower')::bigint;
  if p_coins > 9007199254740991
    or p_gems > 9007199254740991
    or carrot_gift > 9007199254740991
    or daisy_gift > 9007199254740991
    or strawberry_gift > 9007199254740991
    or sunflower_gift > 9007199254740991
  then
    raise exception 'Gift amounts exceed the supported limit.';
  end if;
  if p_coins::numeric + p_gems::numeric + carrot_gift::numeric + daisy_gift::numeric
    + strawberry_gift::numeric + sunflower_gift::numeric <= 0 then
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

  if current_coins < p_coins
    or current_gems < p_gems
    or carrot_seeds < carrot_gift
    or daisy_seeds < daisy_gift
    or strawberry_seeds < strawberry_gift
    or sunflower_seeds < sunflower_gift
  then
    raise exception 'You do not have enough coins, gems, or seeds for this gift.';
  end if;

  updated_seeds := jsonb_set(current_seeds, '{carrot}', to_jsonb(carrot_seeds - carrot_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{daisy}', to_jsonb(daisy_seeds - daisy_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{strawberry}', to_jsonb(strawberry_seeds - strawberry_gift), true);
  updated_seeds := jsonb_set(updated_seeds, '{sunflower}', to_jsonb(sunflower_seeds - sunflower_gift), true);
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
