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
    if roll_value <= 10 then
      reward_kind := 'hero';
      hero_id := 'mochi_thunder';
      reward_count := 1;
    elsif roll_value <= 20 then
      reward_kind := 'hero';
      hero_id := 'plum_moonwitch';
      reward_count := 1;
    elsif roll_value <= 2566 then
      reward_kind := 'carrot_seeds';
      reward_count := 3;
    elsif roll_value <= 4806 then
      reward_kind := 'coins';
      reward_count := 500;
    elsif roll_value <= 6843 then
      reward_kind := 'basic_fertilizer';
      reward_count := 5;
    elsif roll_value <= 8370 then
      reward_kind := 'strawberry_seeds';
      reward_count := 3;
    elsif roll_value <= 9185 then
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

revoke all on function public.hero_draw(uuid, integer) from public, anon, authenticated;
grant execute on function public.hero_draw(uuid, integer) to authenticated;
