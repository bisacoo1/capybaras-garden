create table if not exists public.hero_draw_events (
  id text primary key,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);

insert into public.hero_draw_events (id, starts_at, ends_at)
values ('thunder_moon', now(), now() + interval '14 days')
on conflict (id) do nothing;

create table if not exists public.hero_draw_players (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tickets integer not null default 0 check (tickets between 0 and 1000000),
  owned_heroes text[] not null default '{}',
  discounted_draw_date date,
  updated_at timestamptz not null default now(),
  check (owned_heroes <@ array['mochi_thunder', 'plum_moonwitch']::text[])
);

create table if not exists public.hero_draw_requests (
  user_id uuid not null references auth.users (id) on delete cascade,
  request_id uuid not null,
  action text not null check (action in ('buy_tickets', 'draw')),
  request jsonb not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

alter table public.hero_draw_events enable row level security;
alter table public.hero_draw_players enable row level security;
alter table public.hero_draw_requests enable row level security;
revoke all on public.hero_draw_events, public.hero_draw_players, public.hero_draw_requests
  from public, anon, authenticated;

create or replace function public.hero_draw_ensure_player(p_user uuid, p_save jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.hero_draw_players (user_id, owned_heroes)
  select p_user, coalesce(
    array(
      select distinct value
      from jsonb_array_elements_text(coalesce(p_save -> 'ownedHeroes', '[]'::jsonb)) as e(value)
      where value = any(array['mochi_thunder', 'plum_moonwitch']::text[])
    ),
    '{}'::text[]
  )
  on conflict (user_id) do nothing;
end;
$$;

create or replace function public.hero_draw_add_reward(
  p_save jsonb,
  p_kind text,
  p_quantity integer
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  result jsonb := p_save;
  field_name text;
  current_count bigint;
  ceiling bigint;
begin
  if p_kind = 'coins' then
    field_name := 'coins';
    ceiling := 1000000000000;
  elsif p_kind = 'carrot_seeds' then
    field_name := 'seeds';
    current_count := coalesce((result -> 'seeds' ->> 'carrot')::bigint, 0);
    result := jsonb_set(result, '{seeds,carrot}',
      to_jsonb(least(1000000000::bigint, current_count + p_quantity)), true);
    return result;
  elsif p_kind = 'strawberry_seeds' then
    field_name := 'seeds';
    current_count := coalesce((result -> 'seeds' ->> 'strawberry')::bigint, 0);
    result := jsonb_set(result, '{seeds,strawberry}',
      to_jsonb(least(1000000000::bigint, current_count + p_quantity)), true);
    return result;
  elsif p_kind = 'basic_fertilizer' then
    if jsonb_typeof(result -> 'fertilizerInventory') is distinct from 'object' then
      result := jsonb_set(result, '{fertilizerInventory}', '{}'::jsonb, true);
    end if;
    current_count := coalesce((result -> 'fertilizerInventory' ->> 'basic')::bigint, 0);
    return jsonb_set(result, '{fertilizerInventory,basic}',
      to_jsonb(least(1000000::bigint, current_count + p_quantity)), true);
  elsif p_kind = 'super_fertilizer' then
    if jsonb_typeof(result -> 'fertilizerInventory') is distinct from 'object' then
      result := jsonb_set(result, '{fertilizerInventory}', '{}'::jsonb, true);
    end if;
    current_count := coalesce((result -> 'fertilizerInventory' ->> 'super')::bigint, 0);
    return jsonb_set(result, '{fertilizerInventory,super}',
      to_jsonb(least(1000000::bigint, current_count + p_quantity)), true);
  else
    raise exception 'Unknown hero draw reward.';
  end if;

  current_count := coalesce((result ->> field_name)::bigint, 0);
  return jsonb_set(result, array[field_name],
    to_jsonb(least(ceiling, current_count + p_quantity)), true);
end;
$$;

create or replace function public.hero_draw_info()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_save jsonb;
  player public.hero_draw_players;
  event_row public.hero_draw_events;
  v_now timestamptz := clock_timestamp();
begin
  if current_user_id is null then raise exception 'Sign in to enter the Hero Draw.'; end if;
  select * into event_row from public.hero_draw_events where id = 'thunder_moon';
  if not found then raise exception 'The Hero Draw event is not configured.'; end if;
  select save into current_save from public.player_saves where user_id = current_user_id;
  if current_save is null then raise exception 'Sync your garden save before using the Hero Draw.'; end if;
  perform public.hero_draw_ensure_player(current_user_id, current_save);
  select * into player from public.hero_draw_players where user_id = current_user_id;
  return jsonb_build_object(
    'server_time', v_now,
    'starts_at', event_row.starts_at,
    'ends_at', event_row.ends_at,
    'is_live', v_now >= event_row.starts_at and v_now < event_row.ends_at,
    'tickets', player.tickets,
    'owned_heroes', to_jsonb(player.owned_heroes),
    'discount_available', player.discounted_draw_date is distinct from
      (v_now at time zone 'Asia/Manila')::date,
    'save', current_save
  );
end;
$$;

create or replace function public.hero_draw_buy_tickets(
  p_request_id uuid,
  p_bundle integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  current_save jsonb;
  event_row public.hero_draw_events;
  player public.hero_draw_players;
  request_data jsonb := jsonb_build_object('bundle', p_bundle);
  previous_request public.hero_draw_requests;
  ticket_amount integer;
  gem_price integer;
  response jsonb;
begin
  if current_user_id is null then raise exception 'Sign in to buy Hero Tickets.'; end if;
  if p_request_id is null or p_bundle is null or p_bundle not in (1, 10) then
    raise exception 'Choose a valid ticket bundle.';
  end if;
  select save into current_save from public.player_saves where user_id = current_user_id for update;
  if current_save is null then raise exception 'Sync your garden save before buying Hero Tickets.'; end if;
  select * into event_row from public.hero_draw_events where id = 'thunder_moon';
  perform public.hero_draw_ensure_player(current_user_id, current_save);
  select * into player from public.hero_draw_players where user_id = current_user_id for update;
  select * into previous_request from public.hero_draw_requests
    where user_id = current_user_id and request_id = p_request_id;
  if found then
    if previous_request.action <> 'buy_tickets' or previous_request.request <> request_data then
      raise exception 'This request key was already used for a different action.';
    end if;
    return previous_request.response;
  end if;
  if v_now < event_row.starts_at or v_now >= event_row.ends_at then
    raise exception 'The Hero Draw is not currently running.';
  end if;

  ticket_amount := p_bundle;
  gem_price := case when p_bundle = 1 then 150 else 1350 end;
  if player.tickets > 1000000 - ticket_amount then raise exception 'Hero Ticket storage is full.'; end if;
  if coalesce((current_save ->> 'gems')::bigint, 0) < gem_price then
    raise exception 'Not enough gems to buy that ticket bundle.';
  end if;
  current_save := jsonb_set(current_save, '{gems}',
    to_jsonb(coalesce((current_save ->> 'gems')::bigint, 0) - gem_price), true);
  update public.hero_draw_players
    set tickets = least(1000000, tickets + ticket_amount), updated_at = v_now
    where user_id = current_user_id
    returning * into player;
  perform public.star_pass_write_save(current_user_id, current_save);
  response := jsonb_build_object(
    'tickets', player.tickets,
    'save', current_save
  );
  insert into public.hero_draw_requests (user_id, request_id, action, request, response)
    values (current_user_id, p_request_id, 'buy_tickets', request_data, response);
  return response;
end;
$$;

create or replace function public.hero_draw(
  p_request_id uuid,
  p_draw_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  current_day date := (v_now at time zone 'Asia/Manila')::date;
  current_save jsonb;
  event_row public.hero_draw_events;
  player public.hero_draw_players;
  previous_request public.hero_draw_requests;
  request_data jsonb := jsonb_build_object('draw_count', p_draw_count);
  results jsonb := '[]'::jsonb;
  result_item jsonb;
  owned text[];
  draws_from_tickets integer;
  gem_draws integer;
  gem_cost integer;
  use_discount boolean := false;
  roll_value integer;
  reward_kind text;
  reward_count integer;
  hero_id text;
  was_new boolean;
  index integer;
  response jsonb;
begin
  if current_user_id is null then raise exception 'Sign in to draw.'; end if;
  if p_request_id is null or p_draw_count is null or p_draw_count not in (1, 10) then
    raise exception 'Choose one or ten draws.';
  end if;
  select save into current_save from public.player_saves where user_id = current_user_id for update;
  if current_save is null then raise exception 'Sync your garden save before drawing.'; end if;
  select * into event_row from public.hero_draw_events where id = 'thunder_moon';
  perform public.hero_draw_ensure_player(current_user_id, current_save);
  select * into player from public.hero_draw_players where user_id = current_user_id for update;
  select * into previous_request from public.hero_draw_requests
    where user_id = current_user_id and request_id = p_request_id;
  if found then
    if previous_request.action <> 'draw' or previous_request.request <> request_data then
      raise exception 'This request key was already used for a different action.';
    end if;
    return previous_request.response;
  end if;
  if v_now < event_row.starts_at or v_now >= event_row.ends_at then
    raise exception 'The Hero Draw is not currently running.';
  end if;

  owned := player.owned_heroes;
  draws_from_tickets := least(player.tickets, p_draw_count);
  gem_draws := p_draw_count - draws_from_tickets;
  use_discount := p_draw_count = 1 and gem_draws = 1
    and player.discounted_draw_date is distinct from current_day;
  gem_cost := gem_draws * case when p_draw_count = 10 then 135 else 150 end
    - case when use_discount then 75 else 0 end;
  if coalesce((current_save ->> 'gems')::bigint, 0) < gem_cost then
    raise exception 'Not enough gems for the remaining draws.';
  end if;

  current_save := jsonb_set(current_save, '{gems}',
    to_jsonb(coalesce((current_save ->> 'gems')::bigint, 0) - gem_cost), true);
  for index in 1..p_draw_count loop
    roll_value := floor(random() * 10000)::integer + 1;
    hero_id := null;
    was_new := false;
    if roll_value <= 100 then
      reward_kind := 'hero';
      hero_id := 'mochi_thunder';
      reward_count := 1;
    elsif roll_value <= 200 then
      reward_kind := 'hero';
      hero_id := 'plum_moonwitch';
      reward_count := 1;
    elsif roll_value <= 2700 then
      reward_kind := 'carrot_seeds';
      reward_count := 3;
    elsif roll_value <= 4900 then
      reward_kind := 'coins';
      reward_count := 500;
    elsif roll_value <= 6900 then
      reward_kind := 'basic_fertilizer';
      reward_count := 5;
    elsif roll_value <= 8400 then
      reward_kind := 'strawberry_seeds';
      reward_count := 3;
    elsif roll_value <= 9200 then
      reward_kind := 'super_fertilizer';
      reward_count := 2;
    else
      reward_kind := 'coins';
      reward_count := 2000;
    end if;

    if reward_kind = 'hero' then
      was_new := not (hero_id = any(owned));
      if was_new then
        owned := array_append(owned, hero_id);
        current_save := jsonb_set(current_save, '{ownedHeroes}', to_jsonb(owned), true);
      else
        reward_kind := 'coins';
        reward_count := 20000;
        hero_id := null;
        current_save := public.hero_draw_add_reward(current_save, reward_kind, reward_count);
      end if;
    else
      current_save := public.hero_draw_add_reward(current_save, reward_kind, reward_count);
    end if;
    result_item := jsonb_build_object(
      'kind', reward_kind,
      'quantity', reward_count,
      'hero', hero_id,
      'is_new', was_new
    );
    results := results || jsonb_build_array(result_item);
  end loop;

  update public.hero_draw_players
    set tickets = tickets - draws_from_tickets,
        owned_heroes = owned,
        discounted_draw_date = case when use_discount then current_day else discounted_draw_date end,
        updated_at = v_now
    where user_id = current_user_id
    returning * into player;
  perform public.star_pass_write_save(current_user_id, current_save);
  response := jsonb_build_object(
    'rewards', results,
    'tickets', player.tickets,
    'tickets_used', draws_from_tickets,
    'gems_spent', gem_cost,
    'discount_used', use_discount,
    'owned_heroes', to_jsonb(player.owned_heroes),
    'save', current_save
  );
  insert into public.hero_draw_requests (user_id, request_id, action, request, response)
    values (current_user_id, p_request_id, 'draw', request_data, response);
  return response;
end;
$$;

revoke all on function public.hero_draw_ensure_player(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.hero_draw_add_reward(jsonb, text, integer) from public, anon, authenticated;
revoke all on function public.hero_draw_info() from public, anon, authenticated;
revoke all on function public.hero_draw_buy_tickets(uuid, integer) from public, anon, authenticated;
revoke all on function public.hero_draw(uuid, integer) from public, anon, authenticated;
grant execute on function public.hero_draw_info() to authenticated;
grant execute on function public.hero_draw_buy_tickets(uuid, integer) to authenticated;
grant execute on function public.hero_draw(uuid, integer) to authenticated;
