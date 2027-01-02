-- Weekly Star Pass: database-backed schedule/rewards/tasks/shop/growth,
-- server-authoritative purchases, claims and gifting. Every mutation is one
-- transaction (the function body) and updates the garden save atomically.

create table if not exists public.star_pass_weeks (
  id text primary key,
  name text not null,
  subtitle text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  normal_price integer not null check (normal_price >= 0),
  premium_price integer not null check (premium_price >= 0),
  upgrade_price integer not null check (upgrade_price >= 0),
  sort_order integer not null,
  check (ends_at > starts_at)
);

create table if not exists public.star_pass_rewards (
  id bigserial primary key,
  level integer not null check (level between 1 and 15),
  track text not null check (track in ('free', 'pass')),
  sort_order integer not null,
  kind text not null check (kind in (
    'coins', 'gems', 'star_tokens', 'carrot_seeds', 'basic_fertilizer',
    'super_fertilizer', 'outfit', 'decor', 'frame'
  )),
  amount bigint check (amount is null or amount >= 0),
  outfit_tier text check (outfit_tier is null or outfit_tier in ('normal', 'deluxe')),
  outfit_slot text check (outfit_slot is null or outfit_slot in ('head', 'dress')),
  requires_tier text check (requires_tier is null or requires_tier = 'premium'),
  unique (level, track, sort_order)
);

create table if not exists public.star_pass_tier_rewards (
  tier text not null check (tier in ('star', 'premium')),
  sort_order integer not null,
  kind text not null,
  amount bigint,
  outfit_tier text,
  outfit_slot text,
  primary key (tier, sort_order)
);

create table if not exists public.star_pass_task_defs (
  id text primary key,
  kind text not null check (kind in ('daily', 'weekly')),
  action text not null,
  target integer not null check (target > 0),
  label text not null,
  min_level integer not null default 1,
  feature text check (feature is null or feature in ('fishing', 'farm_lot'))
);

create table if not exists public.star_pass_shop_items (
  id text primary key,
  label text not null,
  price integer not null check (price >= 0),
  weekly_limit integer not null check (weekly_limit > 0),
  sort_order integer not null,
  reward jsonb not null
);

create table if not exists public.star_pass_growth_rewards (
  level integer primary key check (level > 0),
  rewards jsonb not null
);

create table if not exists public.star_pass_settings (
  id integer primary key check (id = 1),
  level_gem_price integer not null default 150 check (level_gem_price >= 0),
  gift_cutoff_hours integer not null default 24 check (gift_cutoff_hours >= 0),
  star_refreshes_per_day integer not null default 1 check (star_refreshes_per_day >= 0),
  premium_refreshes_per_day integer not null default 3 check (premium_refreshes_per_day >= 0),
  star_point_boost_percent integer not null default 20 check (star_point_boost_percent >= 0),
  premium_point_boost_percent integer not null default 30 check (premium_point_boost_percent >= 0)
);

create table if not exists public.star_pass_players (
  user_id uuid primary key references auth.users (id) on delete cascade,
  star_tokens bigint not null default 0 check (star_tokens >= 0),
  lifetime_levels integer not null default 0 check (lifetime_levels >= 0),
  growth_claimed integer[] not null default '{}',
  owned_frames text[] not null default '{}',
  equipped_frame text,
  seen_week_id text,
  popup_seen_week_id text,
  last_settled_week_id text,
  updated_at timestamptz not null default now()
);

create table if not exists public.star_pass_player_weeks (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_id text not null references public.star_pass_weeks (id),
  points integer not null default 0 check (points between 0 and 1500),
  level integer not null default 0 check (level between 0 and 15),
  tier text not null default 'free' check (tier in ('free', 'star', 'premium')),
  claimed_free integer[] not null default '{}',
  claimed_pass integer[] not null default '{}',
  task_refreshes_used integer not null default 0,
  task_refresh_date date,
  daily_task_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_id)
);

create table if not exists public.star_pass_player_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  week_id text not null references public.star_pass_weeks (id),
  kind text not null check (kind in ('daily', 'weekly')),
  task_def_id text not null references public.star_pass_task_defs (id),
  task_key text not null,
  progress integer not null default 0 check (progress >= 0),
  points integer not null check (points >= 0),
  claimed boolean not null default false,
  assigned_date date,
  created_at timestamptz not null default now()
);

-- Older preview deployments used a globally unique task_key. Task keys are
-- per player (and now include the user id), so scope uniqueness to the owner.
alter table public.star_pass_player_tasks
  drop constraint if exists star_pass_player_tasks_task_key_key;
alter table public.star_pass_player_tasks
  drop constraint if exists star_pass_player_tasks_user_id_task_key_key;
create unique index if not exists star_pass_player_tasks_user_key
  on public.star_pass_player_tasks (user_id, task_key);

create index if not exists star_pass_player_tasks_lookup
  on public.star_pass_player_tasks (user_id, week_id, kind, assigned_date);

create table if not exists public.star_pass_shop_purchases (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_id text not null references public.star_pass_weeks (id),
  item_id text not null references public.star_pass_shop_items (id),
  quantity integer not null default 0 check (quantity >= 0),
  primary key (user_id, week_id, item_id)
);

create table if not exists public.star_pass_gifts (
  id uuid primary key default gen_random_uuid(),
  week_id text not null references public.star_pass_weeks (id),
  sender_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  tier text not null check (tier in ('star', 'premium')),
  sent_at timestamptz not null default now(),
  claimed_at timestamptz,
  check (sender_id <> recipient_id)
);

create index if not exists star_pass_gifts_inbox
  on public.star_pass_gifts (recipient_id, sent_at desc)
  where claimed_at is null;

alter table public.star_pass_weeks enable row level security;
alter table public.star_pass_rewards enable row level security;
alter table public.star_pass_tier_rewards enable row level security;
alter table public.star_pass_task_defs enable row level security;
alter table public.star_pass_shop_items enable row level security;
alter table public.star_pass_growth_rewards enable row level security;
alter table public.star_pass_settings enable row level security;
alter table public.star_pass_players enable row level security;
alter table public.star_pass_player_weeks enable row level security;
alter table public.star_pass_player_tasks enable row level security;
alter table public.star_pass_shop_purchases enable row level security;
alter table public.star_pass_gifts enable row level security;

revoke all on public.star_pass_weeks from anon, authenticated;
revoke all on public.star_pass_rewards from anon, authenticated;
revoke all on public.star_pass_tier_rewards from anon, authenticated;
revoke all on public.star_pass_task_defs from anon, authenticated;
revoke all on public.star_pass_shop_items from anon, authenticated;
revoke all on public.star_pass_growth_rewards from anon, authenticated;
revoke all on public.star_pass_settings from anon, authenticated;
revoke all on public.star_pass_players from anon, authenticated;
revoke all on public.star_pass_player_weeks from anon, authenticated;
revoke all on public.star_pass_player_tasks from anon, authenticated;
revoke all on public.star_pass_shop_purchases from anon, authenticated;
revoke all on public.star_pass_gifts from anon, authenticated;

grant select on public.star_pass_weeks to anon, authenticated;
grant select on public.star_pass_rewards to anon, authenticated;
grant select on public.star_pass_tier_rewards to anon, authenticated;
grant select on public.star_pass_task_defs to anon, authenticated;
grant select on public.star_pass_shop_items to anon, authenticated;
grant select on public.star_pass_growth_rewards to anon, authenticated;
grant select on public.star_pass_settings to anon, authenticated;
grant select on public.star_pass_players to authenticated;
grant select on public.star_pass_player_weeks to authenticated;
grant select on public.star_pass_player_tasks to authenticated;
grant select on public.star_pass_shop_purchases to authenticated;
grant select on public.star_pass_gifts to authenticated;

drop policy if exists "Anyone reads the Star Pass schedule" on public.star_pass_weeks;
create policy "Anyone reads the Star Pass schedule" on public.star_pass_weeks
  for select to anon, authenticated using (true);
drop policy if exists "Anyone reads Star Pass rewards" on public.star_pass_rewards;
create policy "Anyone reads Star Pass rewards" on public.star_pass_rewards
  for select to anon, authenticated using (true);
drop policy if exists "Anyone reads Star Pass tier rewards" on public.star_pass_tier_rewards;
create policy "Anyone reads Star Pass tier rewards" on public.star_pass_tier_rewards
  for select to anon, authenticated using (true);
drop policy if exists "Anyone reads Star Pass task definitions" on public.star_pass_task_defs;
create policy "Anyone reads Star Pass task definitions" on public.star_pass_task_defs
  for select to anon, authenticated using (true);
drop policy if exists "Anyone reads Star Pass shop items" on public.star_pass_shop_items;
create policy "Anyone reads Star Pass shop items" on public.star_pass_shop_items
  for select to anon, authenticated using (true);
drop policy if exists "Anyone reads Star Pass growth rewards" on public.star_pass_growth_rewards;
create policy "Anyone reads Star Pass growth rewards" on public.star_pass_growth_rewards
  for select to anon, authenticated using (true);
drop policy if exists "Anyone reads Star Pass settings" on public.star_pass_settings;
create policy "Anyone reads Star Pass settings" on public.star_pass_settings
  for select to anon, authenticated using (true);
drop policy if exists "Players read their Star Pass profile" on public.star_pass_players;
create policy "Players read their Star Pass profile" on public.star_pass_players
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Players read their Star Pass weeks" on public.star_pass_player_weeks;
create policy "Players read their Star Pass weeks" on public.star_pass_player_weeks
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Players read their Star Pass tasks" on public.star_pass_player_tasks;
create policy "Players read their Star Pass tasks" on public.star_pass_player_tasks
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Players read their Star Pass purchases" on public.star_pass_shop_purchases;
create policy "Players read their Star Pass purchases" on public.star_pass_shop_purchases
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Players read their Star Pass gifts" on public.star_pass_gifts;
create policy "Players read their Star Pass gifts" on public.star_pass_gifts
  for select to authenticated
  using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id);

-- Manila midnight boundaries: weeks end Sunday 23:59:59 PHT, so the
-- exclusive end is Monday 00:00 PHT.
insert into public.star_pass_weeks
  (id, name, subtitle, starts_at, ends_at, normal_price, premium_price, upgrade_price, sort_order)
values
  ('w1_starbloom', 'Starbloom', 'Starlight blooms',
   timestamptz '2027-01-01 16:00:00+00', timestamptz '2027-01-10 16:00:00+00',
   5000, 10000, 5000, 1),
  ('w2_sakura', 'Sakura', 'Petal breeze',
   timestamptz '2027-01-10 16:00:00+00', timestamptz '2027-01-17 16:00:00+00',
   5000, 10000, 5000, 2),
  ('w3_ocean', 'Ocean', 'Tidal sparkle',
   timestamptz '2027-01-17 16:00:00+00', timestamptz '2027-01-24 16:00:00+00',
   5000, 10000, 5000, 3),
  ('w4_honey', 'Honey', 'Golden sweetness',
   timestamptz '2027-01-24 16:00:00+00', timestamptz '2027-01-31 16:00:00+00',
   5000, 10000, 5000, 4)
on conflict (id) do update set
  name = excluded.name,
  subtitle = excluded.subtitle,
  starts_at = excluded.starts_at,
  ends_at = excluded.ends_at,
  normal_price = excluded.normal_price,
  premium_price = excluded.premium_price,
  upgrade_price = excluded.upgrade_price,
  sort_order = excluded.sort_order;

insert into public.star_pass_rewards
  (level, track, sort_order, kind, amount, outfit_tier, outfit_slot, requires_tier)
values
  (1, 'free', 1, 'coins', 200, null, null, null),
  (2, 'free', 1, 'carrot_seeds', 2, null, null, null),
  (3, 'free', 1, 'coins', 500, null, null, null),
  (4, 'free', 1, 'basic_fertilizer', 1, null, null, null),
  (5, 'free', 1, 'gems', 10, null, null, null),
  (6, 'free', 1, 'coins', 300, null, null, null),
  (7, 'free', 1, 'star_tokens', 10, null, null, null),
  (8, 'free', 1, 'carrot_seeds', 3, null, null, null),
  (9, 'free', 1, 'coins', 500, null, null, null),
  (10, 'free', 1, 'star_tokens', 20, null, null, null),
  (11, 'free', 1, 'basic_fertilizer', 2, null, null, null),
  (12, 'free', 1, 'gems', 15, null, null, null),
  (13, 'free', 1, 'coins', 800, null, null, null),
  (14, 'free', 1, 'star_tokens', 20, null, null, null),
  (15, 'free', 1, 'coins', 2000, null, null, null),
  (1, 'pass', 1, 'outfit', null, 'normal', 'head', null),
  (1, 'pass', 2, 'outfit', null, 'deluxe', 'head', 'premium'),
  (2, 'pass', 1, 'coins', 500, null, null, null),
  (3, 'pass', 1, 'basic_fertilizer', 3, null, null, null),
  (4, 'pass', 1, 'star_tokens', 30, null, null, null),
  (5, 'pass', 1, 'gems', 50, null, null, null),
  (6, 'pass', 1, 'coins', 1000, null, null, null),
  (7, 'pass', 1, 'basic_fertilizer', 3, null, null, null),
  (8, 'pass', 1, 'star_tokens', 30, null, null, null),
  (9, 'pass', 1, 'coins', 1000, null, null, null),
  (10, 'pass', 1, 'gems', 100, null, null, null),
  (10, 'pass', 2, 'decor', null, null, null, 'premium'),
  (11, 'pass', 1, 'coins', 1000, null, null, null),
  (12, 'pass', 1, 'star_tokens', 40, null, null, null),
  (13, 'pass', 1, 'coins', 2000, null, null, null),
  (14, 'pass', 1, 'super_fertilizer', 1, null, null, null),
  (15, 'pass', 1, 'outfit', null, 'normal', 'dress', null),
  (15, 'pass', 2, 'gems', 200, null, null, null),
  (15, 'pass', 3, 'star_tokens', 50, null, null, null),
  (15, 'pass', 4, 'outfit', null, 'deluxe', 'dress', 'premium'),
  (15, 'pass', 5, 'frame', null, null, null, 'premium')
on conflict (level, track, sort_order) do update set
  kind = excluded.kind,
  amount = excluded.amount,
  outfit_tier = excluded.outfit_tier,
  outfit_slot = excluded.outfit_slot,
  requires_tier = excluded.requires_tier;

insert into public.star_pass_tier_rewards (tier, sort_order, kind, amount, outfit_tier, outfit_slot)
values
  ('star', 1, 'outfit', null, 'normal', 'head'),
  ('premium', 1, 'outfit', null, 'normal', 'head'),
  ('premium', 2, 'outfit', null, 'deluxe', 'head')
on conflict (tier, sort_order) do update set
  kind = excluded.kind,
  amount = excluded.amount,
  outfit_tier = excluded.outfit_tier,
  outfit_slot = excluded.outfit_slot;

insert into public.star_pass_task_defs (id, kind, action, target, label, min_level, feature)
values
  ('daily_water', 'daily', 'water', 5, 'Water 5 crops', 1, null),
  ('daily_harvest', 'daily', 'harvest', 4, 'Harvest 4 crops', 1, null),
  ('daily_plant', 'daily', 'plant', 4, 'Plant 4 seeds', 1, null),
  ('daily_care', 'daily', 'care', 3, 'Care for Cappy 3 times', 1, null),
  ('daily_fertilize', 'daily', 'fertilize', 2, 'Fertilize 2 crops', 2, null),
  ('daily_fish', 'daily', 'fish', 2, 'Catch 2 fish', 1, 'fishing'),
  ('daily_market', 'daily', 'sell', 3, 'Sell 3 crops at the market', 1, null),
  ('daily_animal', 'daily', 'animal', 1, 'Complete an animal request', 1, null),
  ('daily_farm_water', 'daily', 'farm_water', 4, 'Water 4 farm crops', 1, 'farm_lot'),
  ('weekly_water', 'weekly', 'water', 30, 'Water 30 crops', 1, null),
  ('weekly_harvest', 'weekly', 'harvest', 25, 'Harvest 25 crops', 1, null),
  ('weekly_plant', 'weekly', 'plant', 25, 'Plant 25 seeds', 1, null),
  ('weekly_fish', 'weekly', 'fish', 10, 'Catch 10 fish', 1, 'fishing'),
  ('weekly_market', 'weekly', 'sell', 20, 'Sell 20 crops', 1, null),
  ('weekly_care', 'weekly', 'care', 12, 'Care for Cappy 12 times', 1, null),
  ('weekly_farm_harvest', 'weekly', 'farm_harvest', 15, 'Harvest 15 farm crops', 1, 'farm_lot'),
  ('weekly_animal', 'weekly', 'animal', 4, 'Complete 4 animal requests', 1, null)
on conflict (id) do update set
  kind = excluded.kind,
  action = excluded.action,
  target = excluded.target,
  label = excluded.label,
  min_level = excluded.min_level,
  feature = excluded.feature;

insert into public.star_pass_shop_items (id, label, price, weekly_limit, sort_order, reward)
values
  ('super_fertilizer', 'Super fertilizer', 30, 3, 1,
   '{"kind":"super_fertilizer","amount":1}'::jsonb),
  ('carrot_seeds', '5 carrot seeds', 10, 10, 2,
   '{"kind":"carrot_seeds","amount":5}'::jsonb),
  ('coins', '1,000 coins', 40, 5, 3,
   '{"kind":"coins","amount":1000}'::jsonb),
  ('gems', '50 gems', 80, 2, 4,
   '{"kind":"gems","amount":50}'::jsonb),
  ('decor', 'This week''s garden decor', 250, 1, 5,
   '{"kind":"decor"}'::jsonb),
  ('fertilizer', '5 basic fertilizer', 25, 5, 6,
   '{"kind":"basic_fertilizer","amount":5}'::jsonb)
on conflict (id) do update set
  label = excluded.label,
  price = excluded.price,
  weekly_limit = excluded.weekly_limit,
  sort_order = excluded.sort_order,
  reward = excluded.reward;

insert into public.star_pass_growth_rewards (level, rewards)
values
  (15, '[{"kind":"coins","amount":2000}]'::jsonb),
  (30, '[{"kind":"gems","amount":100}]'::jsonb),
  (60, '[{"kind":"super_fertilizer","amount":5}]'::jsonb),
  (100, '[{"kind":"gems","amount":500}]'::jsonb)
on conflict (level) do update set rewards = excluded.rewards;

insert into public.star_pass_settings (
  id,
  level_gem_price,
  gift_cutoff_hours,
  star_refreshes_per_day,
  premium_refreshes_per_day,
  star_point_boost_percent,
  premium_point_boost_percent
)
values (1, 150, 24, 1, 3, 20, 30)
on conflict (id) do update set
  level_gem_price = excluded.level_gem_price,
  gift_cutoff_hours = excluded.gift_cutoff_hours,
  star_refreshes_per_day = excluded.star_refreshes_per_day,
  premium_refreshes_per_day = excluded.premium_refreshes_per_day,
  star_point_boost_percent = excluded.star_point_boost_percent,
  premium_point_boost_percent = excluded.premium_point_boost_percent;

create or replace function public.star_pass_current_week(p_now timestamptz default now())
returns public.star_pass_weeks
language sql
stable
set search_path = ''
as $$
  select * from public.star_pass_weeks
  where starts_at <= p_now and ends_at > p_now
  order by starts_at desc
  limit 1;
$$;

create or replace function public.star_pass_manila_date(p_now timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select (p_now at time zone 'Asia/Manila')::date;
$$;

create or replace function public.star_pass_ensure_player(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.star_pass_players (user_id)
  values (p_user)
  on conflict (user_id) do nothing;
end;
$$;

-- Applies one reward to the garden save JSON. Star Tokens and frames live in
-- star_pass_players and are handled by star_pass_apply_reward_list.
create or replace function public.star_pass_apply_save_reward(
  p_save jsonb,
  p_week_id text,
  p_reward jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  result jsonb := p_save;
  reward_kind text := p_reward ->> 'kind';
  reward_amount bigint := coalesce((p_reward ->> 'amount')::bigint, 0);
  item_id text;
  owned jsonb;
begin
  if reward_kind = 'coins' then
    result := jsonb_set(result, '{coins}', to_jsonb(least(1000000000000::bigint,
      coalesce((result ->> 'coins')::bigint, 0) + reward_amount)), true);
  elsif reward_kind = 'gems' then
    result := jsonb_set(result, '{gems}', to_jsonb(least(1000000000::bigint,
      coalesce((result ->> 'gems')::bigint, 0) + reward_amount)), true);
  elsif reward_kind = 'carrot_seeds' then
    result := jsonb_set(result, '{seeds,carrot}', to_jsonb(least(1000000000::bigint,
      coalesce((result -> 'seeds' ->> 'carrot')::bigint, 0) + reward_amount)), true);
  elsif reward_kind in ('basic_fertilizer', 'super_fertilizer') then
    if jsonb_typeof(result -> 'fertilizerInventory') is distinct from 'object' then
      result := jsonb_set(result, '{fertilizerInventory}', '{}'::jsonb, true);
    end if;
    if reward_kind = 'basic_fertilizer' then
      result := jsonb_set(result, '{fertilizerInventory,basic}', to_jsonb(least(1000000::bigint,
        coalesce((result -> 'fertilizerInventory' ->> 'basic')::bigint, 0) + reward_amount)), true);
    else
      result := jsonb_set(result, '{fertilizerInventory,super}', to_jsonb(least(1000000::bigint,
        coalesce((result -> 'fertilizerInventory' ->> 'super')::bigint, 0) + reward_amount)), true);
    end if;
  elsif reward_kind = 'outfit' then
    item_id := 'starpass_' || p_week_id || '_' ||
      (p_reward ->> 'outfit_tier') || '_' || (p_reward ->> 'outfit_slot');
    select coalesce(jsonb_agg(distinct element), '[]'::jsonb) into owned
      from jsonb_array_elements(
        coalesce(result -> 'ownedOutfits', '[]'::jsonb) || to_jsonb(item_id)
      ) as elements(element);
    result := jsonb_set(result, '{ownedOutfits}', owned, true);
    select coalesce(jsonb_agg(distinct element), '[]'::jsonb) into owned
      from jsonb_array_elements(
        coalesce(result -> 'girlOwnedOutfits', '[]'::jsonb) || to_jsonb(item_id)
      ) as elements(element);
    result := jsonb_set(result, '{girlOwnedOutfits}', owned, true);
  elsif reward_kind = 'decor' then
    item_id := 'starpass_' || p_week_id || '_decor';
    select coalesce(jsonb_agg(distinct element), '[]'::jsonb) into owned
      from jsonb_array_elements(
        coalesce(result -> 'ownedDecorations', '[]'::jsonb) || to_jsonb(item_id)
      ) as elements(element);
    result := jsonb_set(result, '{ownedDecorations}', owned, true);
  end if;
  return result;
end;
$$;

create or replace function public.star_pass_apply_reward_list(
  p_user uuid,
  p_save jsonb,
  p_week_id text,
  p_rewards jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  reward jsonb;
  reward_kind text;
  frame_id text;
begin
  for reward in select value from jsonb_array_elements(coalesce(p_rewards, '[]'::jsonb)) loop
    reward_kind := reward ->> 'kind';
    if reward_kind = 'star_tokens' then
      update public.star_pass_players
      set star_tokens = star_tokens + coalesce((reward ->> 'amount')::bigint, 0),
          updated_at = now()
      where user_id = p_user;
    elsif reward_kind = 'frame' then
      frame_id := 'starpass_' || p_week_id || '_frame';
      update public.star_pass_players
      set owned_frames = (
            select array_agg(distinct frame_value)
            from unnest(owned_frames || array[frame_id]) as frame_value
          ),
          equipped_frame = coalesce(equipped_frame, frame_id),
          updated_at = now()
      where user_id = p_user;
    else
      p_save := public.star_pass_apply_save_reward(p_save, p_week_id, reward);
    end if;
  end loop;
  return p_save;
end;
$$;

create or replace function public.star_pass_level_rewards(
  p_level integer,
  p_track text,
  p_tier text
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', kind,
    'amount', amount,
    'outfit_tier', outfit_tier,
    'outfit_slot', outfit_slot
  ) order by sort_order), '[]'::jsonb)
  from public.star_pass_rewards
  where level = p_level
    and track = p_track
    and (requires_tier is null or (requires_tier = 'premium' and p_tier = 'premium'));
$$;

create or replace function public.star_pass_apply_level_rewards(
  p_user uuid,
  p_save jsonb,
  p_week_id text,
  p_level integer,
  p_track text,
  p_tier text
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.star_pass_apply_reward_list(
    p_user, p_save, p_week_id,
    public.star_pass_level_rewards(p_level, p_track, p_tier)
  );
$$;

create or replace function public.star_pass_apply_tier_rewards(
  p_user uuid,
  p_save jsonb,
  p_week_id text,
  p_tier text
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.star_pass_apply_reward_list(
    p_user, p_save, p_week_id,
    (select coalesce(jsonb_agg(jsonb_build_object(
      'kind', kind,
      'amount', amount,
      'outfit_tier', outfit_tier,
      'outfit_slot', outfit_slot
    ) order by sort_order), '[]'::jsonb)
     from public.star_pass_tier_rewards where tier = p_tier)
  );
$$;

create or replace function public.star_pass_write_save(p_user uuid, p_save jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.validate_player_save(p_save);
  update public.player_saves
  set save = p_save, save_version = 1, updated_at = now()
  where user_id = p_user;
  if not found then
    raise exception 'Sync your garden save before using the Star Pass.';
  end if;
end;
$$;

create or replace function public.star_pass_save_for_update(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_save jsonb;
begin
  select save into current_save
  from public.player_saves
  where user_id = p_user
  for update;
  if current_save is null then
    raise exception 'Sync your garden save before using the Star Pass.';
  end if;
  return current_save;
end;
$$;

create or replace function public.star_pass_task_eligible(
  p_def public.star_pass_task_defs,
  p_save jsonb,
  p_now timestamptz
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_def.min_level <= coalesce((p_save ->> 'level')::integer, 1)
    and (
      p_def.feature is null
      or (
        p_def.feature = 'farm_lot'
        and coalesce((p_save -> 'farmLot' ->> 'owned')::boolean, false)
      )
      or (
        p_def.feature = 'fishing'
        and p_now >= timestamptz '2026-12-30 12:00:00+00'
      )
    );
$$;

create or replace function public.star_pass_pick_tasks(
  p_user uuid,
  p_kind text,
  p_seed text,
  p_save jsonb,
  p_now timestamptz,
  p_limit integer
)
returns setof public.star_pass_task_defs
language sql
stable
set search_path = ''
as $$
  with eligible as (
    select d.* from public.star_pass_task_defs d
    where d.kind = p_kind and public.star_pass_task_eligible(d, p_save, p_now)
  ),
  fallback as (
    select d.* from public.star_pass_task_defs d
    where d.kind = p_kind
      and d.feature is null
      and d.min_level <= coalesce((p_save ->> 'level')::integer, 1)
  ),
  pool as (
    select * from eligible where (select count(*) from eligible) >= 3
    union all
    select * from fallback where (select count(*) from eligible) < 3
  )
  select * from pool
  order by md5(p_user::text || p_seed || id)
  limit p_limit;
$$;

create or replace function public.star_pass_catalog_json()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'settings', (
      select jsonb_build_object(
        'level_gem_price', level_gem_price,
        'gift_cutoff_hours', gift_cutoff_hours,
        'star_refreshes_per_day', star_refreshes_per_day,
        'premium_refreshes_per_day', premium_refreshes_per_day,
        'star_point_boost_percent', star_point_boost_percent,
        'premium_point_boost_percent', premium_point_boost_percent
      )
      from public.star_pass_settings
      where id = 1
    ),
    'weeks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'name', name,
        'subtitle', subtitle,
        'starts_at', starts_at,
        'ends_at', ends_at,
        'normal_price', normal_price,
        'premium_price', premium_price,
        'upgrade_price', upgrade_price,
        'sort_order', sort_order
      ) order by sort_order)
      from public.star_pass_weeks
    ), '[]'::jsonb),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'level', level,
        'track', track,
        'sort_order', sort_order,
        'kind', kind,
        'amount', amount,
        'outfit_tier', outfit_tier,
        'outfit_slot', outfit_slot,
        'requires_tier', requires_tier
      ) order by level, track, sort_order)
      from public.star_pass_rewards
    ), '[]'::jsonb),
    'tier_rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tier', tier,
        'sort_order', sort_order,
        'kind', kind,
        'amount', amount,
        'outfit_tier', outfit_tier,
        'outfit_slot', outfit_slot
      ) order by tier, sort_order)
      from public.star_pass_tier_rewards
    ), '[]'::jsonb),
    'task_defs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'kind', kind,
        'action', action,
        'target', target,
        'label', label,
        'min_level', min_level,
        'feature', feature
      ) order by kind, id)
      from public.star_pass_task_defs
    ), '[]'::jsonb),
    'shop_items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'label', label,
        'price', price,
        'weekly_limit', weekly_limit,
        'sort_order', sort_order,
        'reward', reward
      ) order by sort_order)
      from public.star_pass_shop_items
    ), '[]'::jsonb),
    'growth_rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'level', level,
        'rewards', rewards
      ) order by level)
      from public.star_pass_growth_rewards
    ), '[]'::jsonb)
  );
$$;

create or replace function public.star_pass_state_json(p_user uuid, p_now timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_week public.star_pass_weeks%rowtype;
  manila_date date := public.star_pass_manila_date(p_now);
  result jsonb;
begin
  current_week := public.star_pass_current_week(p_now);
  select jsonb_build_object(
    'week_id', current_week.id,
    'week_name', current_week.name,
    'week_subtitle', current_week.subtitle,
    'week_starts_at', current_week.starts_at,
    'week_ends_at', current_week.ends_at,
    'normal_price', current_week.normal_price,
    'premium_price', current_week.premium_price,
    'upgrade_price', current_week.upgrade_price,
    'points', coalesce(pw.points, 0),
    'level', coalesce(pw.level, 0),
    'tier', coalesce(pw.tier, 'free'),
    'claimed_free', coalesce(to_jsonb(pw.claimed_free), '[]'::jsonb),
    'claimed_pass', coalesce(to_jsonb(pw.claimed_pass), '[]'::jsonb),
    'task_refreshes_used', case
      when pw.task_refresh_date = manila_date then coalesce(pw.task_refreshes_used, 0)
      else 0
    end,
    'task_date', manila_date,
    'tokens', p.star_tokens,
    'lifetime_levels', p.lifetime_levels,
    'growth_claimed', to_jsonb(p.growth_claimed),
    'owned_frames', to_jsonb(p.owned_frames),
    'equipped_frame', p.equipped_frame,
    'seen_week_id', p.seen_week_id,
    'popup_seen_week_id', p.popup_seen_week_id,
    'last_settled_week_id', p.last_settled_week_id,
    'shop_purchases', coalesce((
      select jsonb_object_agg(sp.item_id, sp.quantity)
      from public.star_pass_shop_purchases sp
      where sp.user_id = p_user and sp.week_id = current_week.id
    ), '{}'::jsonb),
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', t.task_key,
        'def_id', t.task_def_id,
        'kind', t.kind,
        'progress', t.progress,
        'points', t.points,
        'claimed', t.claimed
      ) order by t.kind, t.created_at)
      from public.star_pass_player_tasks t
      where t.user_id = p_user
        and t.week_id = current_week.id
        and (t.kind = 'weekly' or t.assigned_date = manila_date)
    ), '[]'::jsonb)
  )
  into result
  from public.star_pass_players p
  left join public.star_pass_player_weeks pw
    on pw.user_id = p.user_id and pw.week_id = current_week.id
  where p.user_id = p_user;
  return coalesce(result, jsonb_build_object(
    'week_id', current_week.id,
    'points', 0,
    'level', 0,
    'tier', 'free',
    'claimed_free', '[]'::jsonb,
    'claimed_pass', '[]'::jsonb,
    'tasks', '[]'::jsonb,
    'tokens', 0,
    'lifetime_levels', 0,
    'growth_claimed', '[]'::jsonb,
    'owned_frames', '[]'::jsonb,
    'shop_purchases', '{}'::jsonb
  ));
end;
$$;

create or replace function public.star_pass_settle_previous(
  p_user uuid,
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous public.star_pass_player_weeks%rowtype;
  player public.star_pass_players%rowtype;
  current_save jsonb;
  level_value integer;
  free_levels integer[];
  pass_levels integer[];
  settled_any boolean := false;
  latest_settled text;
begin
  select * into player from public.star_pass_players where user_id = p_user for update;
  if player.user_id is null then return null; end if;

  for previous in
    select pw.*
    from public.star_pass_player_weeks pw
    join public.star_pass_weeks w on w.id = pw.week_id
    where pw.user_id = p_user
      and w.ends_at <= p_now
      and (
        player.last_settled_week_id is null
        or w.ends_at > (
          select settled.ends_at from public.star_pass_weeks settled
          where settled.id = player.last_settled_week_id
        )
      )
    order by w.ends_at
  loop
    current_save := public.star_pass_save_for_update(p_user);
    free_levels := '{}';
    pass_levels := '{}';
    for level_value in 1..previous.level loop
      if not (level_value = any(previous.claimed_free)) then
        current_save := public.star_pass_apply_level_rewards(
          p_user, current_save, previous.week_id, level_value, 'free', previous.tier
        );
        free_levels := array_append(free_levels, level_value);
      end if;
      if previous.tier <> 'free' and not (level_value = any(previous.claimed_pass)) then
        current_save := public.star_pass_apply_level_rewards(
          p_user, current_save, previous.week_id, level_value, 'pass', previous.tier
        );
        pass_levels := array_append(pass_levels, level_value);
      end if;
    end loop;
    perform public.star_pass_write_save(p_user, current_save);

    update public.star_pass_player_weeks
    set claimed_free = (
          select coalesce(array_agg(distinct level_entry), '{}'::integer[]) from unnest(claimed_free || free_levels) as level_entry
        ),
        claimed_pass = (
          select coalesce(array_agg(distinct level_entry), '{}'::integer[]) from unnest(claimed_pass || pass_levels) as level_entry
        ),
        updated_at = now()
    where user_id = p_user and week_id = previous.week_id;
    latest_settled := previous.week_id;
    settled_any := true;
  end loop;

  if settled_any then
    update public.star_pass_players
    set last_settled_week_id = latest_settled, updated_at = now()
    where user_id = p_user;
    return current_save;
  end if;
  return null;
end;
$$;

create or replace function public.star_pass_ensure_state(
  p_user uuid,
  p_now timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_week public.star_pass_weeks%rowtype;
  settled_save jsonb;
  current_save jsonb;
  manila_date date := public.star_pass_manila_date(p_now);
  week_seed text;
  daily_seed text;
  def public.star_pass_task_defs%rowtype;
  slot integer;
begin
  perform public.star_pass_ensure_player(p_user);
  current_week := public.star_pass_current_week(p_now);
  settled_save := public.star_pass_settle_previous(p_user, p_now);

  if current_week.id is not null then
    insert into public.star_pass_player_weeks (user_id, week_id)
    values (p_user, current_week.id)
    on conflict (user_id, week_id) do nothing;

    if not exists (
      select 1 from public.star_pass_player_tasks
      where user_id = p_user and week_id = current_week.id and kind = 'weekly'
    ) then
      week_seed := p_user::text || current_week.id;
      select save into current_save from public.player_saves where user_id = p_user;
      slot := 0;
      for def in
        select * from public.star_pass_pick_tasks(
          p_user, 'weekly', week_seed, coalesce(current_save, '{}'::jsonb), p_now, 3
        )
      loop
        slot := slot + 1;
        insert into public.star_pass_player_tasks (
          user_id, week_id, kind, task_def_id, task_key, points
        ) values (
          p_user, current_week.id, 'weekly', def.id,
          'weekly:' || p_user::text || ':' || current_week.id || ':' || def.id, 300
        );
      end loop;
    end if;

    if not exists (
      select 1 from public.star_pass_player_tasks
      where user_id = p_user
        and week_id = current_week.id
        and kind = 'daily'
        and assigned_date = manila_date
    ) then
      daily_seed := p_user::text || manila_date::text;
      select save into current_save from public.player_saves where user_id = p_user;
      slot := 0;
      for def in
        select * from public.star_pass_pick_tasks(
          p_user, 'daily', daily_seed, coalesce(current_save, '{}'::jsonb), p_now, 3
        )
      loop
        slot := slot + 1;
        insert into public.star_pass_player_tasks (
          user_id, week_id, kind, task_def_id, task_key, points, assigned_date
        ) values (
          p_user, current_week.id, 'daily', def.id,
          'daily:' || p_user::text || ':' || current_week.id || ':' || manila_date::text || ':' || def.id,
          case when slot = 1 then 40 else 30 end, manila_date
        );
      end loop;
    end if;
  end if;

  return jsonb_build_object(
    'state', public.star_pass_state_json(p_user, p_now),
    'save', settled_save,
    'catalog', public.star_pass_catalog_json()
  );
end;
$$;

create or replace function public.star_pass_envelope(
  p_user uuid,
  p_now timestamptz,
  p_save jsonb
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'state', public.star_pass_state_json(p_user, p_now),
    'save', p_save
  );
$$;

create or replace function public.star_pass_get_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  return public.star_pass_ensure_state(current_user_id, now());
end;
$$;

create or replace function public.star_pass_mark_seen(p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_kind not in ('week', 'popup') then
    raise exception 'Unknown Star Pass marker.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  current_week := public.star_pass_current_week(now());
  if p_kind = 'week' then
    update public.star_pass_players
    set seen_week_id = current_week.id, updated_at = now()
    where user_id = current_user_id;
  else
    update public.star_pass_players
    set popup_seen_week_id = current_week.id, updated_at = now()
    where user_id = current_user_id;
  end if;
  return public.star_pass_envelope(current_user_id, now(), null);
end;
$$;

create or replace function public.star_pass_bump_level(
  p_user uuid,
  p_week_id text,
  p_points integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_level integer;
  new_level integer;
  capped_points integer := greatest(0, least(1500, p_points));
begin
  select level into old_level
  from public.star_pass_player_weeks
  where user_id = p_user and week_id = p_week_id
  for update;
  new_level := least(15, floor(capped_points / 100)::integer);
  update public.star_pass_player_weeks
  set points = capped_points, level = new_level, updated_at = now()
  where user_id = p_user and week_id = p_week_id;
  if new_level > old_level then
    update public.star_pass_players
    set lifetime_levels = lifetime_levels + (new_level - old_level),
        updated_at = now()
    where user_id = p_user;
  end if;
end;
$$;

create or replace function public.star_pass_buy(
  p_tier text,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  player_week public.star_pass_player_weeks%rowtype;
  current_save jsonb;
  price integer;
  target_level integer;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_tier not in ('star', 'premium') then
    raise exception 'Choose a valid Star Pass tier.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    raise exception 'New Star Pass coming soon.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  select * into player_week
  from public.star_pass_player_weeks
  where user_id = current_user_id and week_id = current_week.id
  for update;
  if player_week.tier = 'premium' then
    raise exception 'You already own Premium Star Pass.';
  end if;
  if p_tier = 'star' and player_week.tier = 'star' then
    raise exception 'You already own Star Pass.';
  end if;
  if p_tier = 'star' then
    price := current_week.normal_price;
  elsif player_week.tier = 'star' then
    price := current_week.upgrade_price;
  else
    price := current_week.premium_price;
  end if;
  current_save := public.star_pass_save_for_update(current_user_id);
  if p_expected_save is not null and current_save is distinct from p_expected_save then
    return null;
  end if;
  if coalesce((current_save ->> 'gems')::bigint, 0) < price then
    raise exception 'Not enough gems';
  end if;

  current_save := jsonb_set(current_save, '{gems}',
    to_jsonb(coalesce((current_save ->> 'gems')::bigint, 0) - price), true);
  current_save := public.star_pass_apply_tier_rewards(
    current_user_id, current_save, current_week.id, p_tier
  );
  perform public.star_pass_write_save(current_user_id, current_save);

  update public.star_pass_player_weeks
  set tier = p_tier, updated_at = now()
  where user_id = current_user_id and week_id = current_week.id;

  if p_tier = 'premium' then
    target_level := least(15, player_week.level + 5);
    perform public.star_pass_bump_level(
      current_user_id, current_week.id,
      least(1500, target_level * 100 + (player_week.points % 100))
    );
  end if;
  return public.star_pass_envelope(current_user_id, now(), current_save);
end;
$$;

create or replace function public.star_pass_buy_level(p_expected_save jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  player_week public.star_pass_player_weeks%rowtype;
  current_save jsonb;
  price integer;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    raise exception 'New Star Pass coming soon.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  select * into player_week
  from public.star_pass_player_weeks
  where user_id = current_user_id and week_id = current_week.id
  for update;
  if player_week.level >= 15 then
    raise exception 'The pass is already at max level.';
  end if;
  current_save := public.star_pass_save_for_update(current_user_id);
  if p_expected_save is not null and current_save is distinct from p_expected_save then
    return null;
  end if;
  select level_gem_price into price from public.star_pass_settings where id = 1;
  price := coalesce(price, 150);
  if coalesce((current_save ->> 'gems')::bigint, 0) < price then
    raise exception 'Not enough gems';
  end if;
  current_save := jsonb_set(current_save, '{gems}',
    to_jsonb(coalesce((current_save ->> 'gems')::bigint, 0) - price), true);
  perform public.star_pass_write_save(current_user_id, current_save);
  perform public.star_pass_bump_level(
    current_user_id, current_week.id, player_week.points + 100
  );
  return public.star_pass_envelope(current_user_id, now(), current_save);
end;
$$;

create or replace function public.star_pass_claim(
  p_level integer,
  p_track text,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  player_week public.star_pass_player_weeks%rowtype;
  current_save jsonb;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_track not in ('free', 'pass') then
    raise exception 'Choose a valid reward track.';
  end if;
  if p_level < 1 or p_level > 15 then
    raise exception 'Choose a valid pass level.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    raise exception 'New Star Pass coming soon.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  select * into player_week
  from public.star_pass_player_weeks
  where user_id = current_user_id and week_id = current_week.id
  for update;
  if p_level > player_week.level then
    raise exception 'Reach this level first.';
  end if;
  if p_track = 'pass' and player_week.tier = 'free' then
    raise exception 'Unlock the Star Pass to claim this reward.';
  end if;
  if p_track = 'free' and p_level = any(player_week.claimed_free) then
    raise exception 'Already claimed.';
  end if;
  if p_track = 'pass' and p_level = any(player_week.claimed_pass) then
    raise exception 'Already claimed.';
  end if;
  current_save := public.star_pass_save_for_update(current_user_id);
  if p_expected_save is not null and current_save is distinct from p_expected_save then
    return null;
  end if;
  current_save := public.star_pass_apply_level_rewards(
    current_user_id, current_save, current_week.id, p_level, p_track, player_week.tier
  );
  perform public.star_pass_write_save(current_user_id, current_save);
  update public.star_pass_player_weeks
  set claimed_free = case when p_track = 'free'
        then (select coalesce(array_agg(distinct level_entry), '{}'::integer[]) from unnest(claimed_free || array[p_level]) as level_entry)
        else claimed_free end,
      claimed_pass = case when p_track = 'pass'
        then (select coalesce(array_agg(distinct level_entry), '{}'::integer[]) from unnest(claimed_pass || array[p_level]) as level_entry)
        else claimed_pass end,
      updated_at = now()
  where user_id = current_user_id and week_id = current_week.id;
  return public.star_pass_envelope(current_user_id, now(), current_save);
end;
$$;

create or replace function public.star_pass_claim_all(p_expected_save jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  player_week public.star_pass_player_weeks%rowtype;
  current_save jsonb;
  level_value integer;
  free_levels integer[] := '{}';
  pass_levels integer[] := '{}';
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    raise exception 'New Star Pass coming soon.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  select * into player_week
  from public.star_pass_player_weeks
  where user_id = current_user_id and week_id = current_week.id
  for update;
  current_save := public.star_pass_save_for_update(current_user_id);
  if p_expected_save is not null and current_save is distinct from p_expected_save then
    return null;
  end if;
  for level_value in 1..player_week.level loop
    if not (level_value = any(player_week.claimed_free)) then
      current_save := public.star_pass_apply_level_rewards(
        current_user_id, current_save, current_week.id, level_value, 'free', player_week.tier
      );
      free_levels := array_append(free_levels, level_value);
    end if;
    if player_week.tier <> 'free' and not (level_value = any(player_week.claimed_pass)) then
      current_save := public.star_pass_apply_level_rewards(
        current_user_id, current_save, current_week.id, level_value, 'pass', player_week.tier
      );
      pass_levels := array_append(pass_levels, level_value);
    end if;
  end loop;
  if array_length(free_levels, 1) is null and array_length(pass_levels, 1) is null then
    raise exception 'No rewards to claim yet.';
  end if;
  perform public.star_pass_write_save(current_user_id, current_save);
  update public.star_pass_player_weeks
  set claimed_free = (
        select coalesce(array_agg(distinct level_entry), '{}'::integer[]) from unnest(claimed_free || free_levels) as level_entry
      ),
      claimed_pass = (
        select coalesce(array_agg(distinct level_entry), '{}'::integer[]) from unnest(claimed_pass || pass_levels) as level_entry
      ),
      updated_at = now()
  where user_id = current_user_id and week_id = current_week.id;
  return public.star_pass_envelope(current_user_id, now(), current_save);
end;
$$;

create or replace function public.star_pass_record_action(
  p_action text,
  p_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  manila_date date := public.star_pass_manila_date(now());
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_action not in (
    'water', 'harvest', 'plant', 'care', 'fertilize',
    'fish', 'sell', 'animal', 'farm_water', 'farm_harvest'
  ) then
    raise exception 'Unknown Star Pass action.';
  end if;
  if p_count is null or p_count < 1 or p_count > 100 then
    raise exception 'Invalid action count.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    return public.star_pass_envelope(current_user_id, now(), null);
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  update public.star_pass_player_tasks t
  set progress = least(d.target, t.progress + p_count)
  from public.star_pass_task_defs d
  where t.task_def_id = d.id
    and t.user_id = current_user_id
    and t.week_id = current_week.id
    and t.claimed = false
    and d.action = p_action
    and (t.kind = 'weekly' or t.assigned_date = manila_date);
  return public.star_pass_envelope(current_user_id, now(), null);
end;
$$;

create or replace function public.star_pass_claim_task(
  p_task_key text,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  player_week public.star_pass_player_weeks%rowtype;
  task public.star_pass_player_tasks%rowtype;
  boosted integer;
  boost_percent integer;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    raise exception 'New Star Pass coming soon.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  select * into task
  from public.star_pass_player_tasks
  where user_id = current_user_id
    and week_id = current_week.id
    and task_key = p_task_key
    and (kind = 'weekly' or assigned_date = public.star_pass_manila_date(now()))
  for update;
  if task.id is null then
    raise exception 'That task is no longer available.';
  end if;
  if task.claimed then
    raise exception 'Task already claimed.';
  end if;
  if task.progress < (select target from public.star_pass_task_defs where id = task.task_def_id) then
    raise exception 'Finish the task first.';
  end if;
  select * into player_week
  from public.star_pass_player_weeks
  where user_id = current_user_id and week_id = current_week.id
  for update;
  select case player_week.tier
    when 'premium' then premium_point_boost_percent
    when 'star' then star_point_boost_percent
    else 0
  end
  into boost_percent
  from public.star_pass_settings
  where id = 1;
  boost_percent := coalesce(
    boost_percent,
    case player_week.tier when 'premium' then 30 when 'star' then 20 else 0 end
  );
  boosted := floor(task.points * (100 + boost_percent) / 100)::integer;
  update public.star_pass_player_tasks set claimed = true where id = task.id;
  perform public.star_pass_bump_level(
    current_user_id, current_week.id, player_week.points + boosted
  );
  return public.star_pass_envelope(current_user_id, now(), null);
end;
$$;

create or replace function public.star_pass_refresh_task(
  p_task_key text,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  player_week public.star_pass_player_weeks%rowtype;
  task public.star_pass_player_tasks%rowtype;
  current_save jsonb;
  manila_date date := public.star_pass_manila_date(now());
  refresh_limit integer;
  used_today integer;
  replacement public.star_pass_task_defs%rowtype;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    raise exception 'New Star Pass coming soon.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  select * into player_week
  from public.star_pass_player_weeks
  where user_id = current_user_id and week_id = current_week.id
  for update;
  select * into task
  from public.star_pass_player_tasks
  where user_id = current_user_id
    and week_id = current_week.id
    and task_key = p_task_key
    and assigned_date = manila_date
  for update;
  if task.id is null or task.kind <> 'daily' then
    raise exception 'Only daily tasks can be refreshed.';
  end if;
  if task.claimed or task.progress >= (
    select target from public.star_pass_task_defs where id = task.task_def_id
  ) then
    raise exception 'Only unfinished tasks can be refreshed.';
  end if;
  select case player_week.tier
    when 'premium' then premium_refreshes_per_day
    when 'star' then star_refreshes_per_day
    else 0
  end
  into refresh_limit
  from public.star_pass_settings
  where id = 1;
  refresh_limit := coalesce(
    refresh_limit,
    case player_week.tier when 'premium' then 3 when 'star' then 1 else 0 end
  );
  used_today := case when player_week.task_refresh_date = manila_date
    then player_week.task_refreshes_used else 0 end;
  if used_today >= refresh_limit then
    raise exception 'No task refreshes left today.';
  end if;
  select save into current_save from public.player_saves where user_id = current_user_id;
  select d.* into replacement
  from public.star_pass_task_defs d
  where d.kind = 'daily'
    and public.star_pass_task_eligible(d, coalesce(current_save, '{}'::jsonb), now())
    and d.id not in (
      select task_def_id from public.star_pass_player_tasks
      where user_id = current_user_id
        and week_id = current_week.id
        and kind = 'daily'
        and assigned_date = manila_date
    )
  order by md5(current_user_id::text || p_task_key || now()::text)
  limit 1;
  if replacement.id is null then
    raise exception 'No replacement task available.';
  end if;
  update public.star_pass_player_tasks
  set task_def_id = replacement.id,
      task_key = 'daily:' || current_user_id::text || ':' || player_week.week_id || ':' || manila_date::text || ':' || replacement.id || ':' ||
        substr(gen_random_uuid()::text, 1, 8),
      progress = 0,
      claimed = false
  where id = task.id;
  update public.star_pass_player_weeks
  set task_refreshes_used = used_today + 1,
      task_refresh_date = manila_date,
      updated_at = now()
  where user_id = current_user_id and week_id = current_week.id;
  return public.star_pass_envelope(current_user_id, now(), null);
end;
$$;

create or replace function public.star_pass_buy_shop(
  p_item_id text,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  item public.star_pass_shop_items%rowtype;
  bought integer;
  current_save jsonb;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    raise exception 'New Star Pass coming soon.';
  end if;
  select * into item from public.star_pass_shop_items where id = p_item_id;
  if item.id is null then
    raise exception 'That shop item is unavailable.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  insert into public.star_pass_shop_purchases (user_id, week_id, item_id, quantity)
  values (current_user_id, current_week.id, p_item_id, 0)
  on conflict (user_id, week_id, item_id) do nothing;
  select quantity into bought
  from public.star_pass_shop_purchases
  where user_id = current_user_id and week_id = current_week.id and item_id = p_item_id
  for update;
  bought := coalesce(bought, 0);
  if bought >= item.weekly_limit then
    raise exception 'Weekly limit reached.';
  end if;
  if (select star_tokens from public.star_pass_players where user_id = current_user_id) < item.price then
    raise exception 'Not enough Star Tokens.';
  end if;
  current_save := public.star_pass_save_for_update(current_user_id);
  if p_expected_save is not null and current_save is distinct from p_expected_save then
    return null;
  end if;
  update public.star_pass_players
  set star_tokens = star_tokens - item.price, updated_at = now()
  where user_id = current_user_id;
  current_save := public.star_pass_apply_reward_list(
    current_user_id, current_save, current_week.id, jsonb_build_array(item.reward)
  );
  perform public.star_pass_write_save(current_user_id, current_save);
  insert into public.star_pass_shop_purchases (user_id, week_id, item_id, quantity)
  values (current_user_id, current_week.id, p_item_id, 1)
  on conflict (user_id, week_id, item_id) do update
    set quantity = public.star_pass_shop_purchases.quantity + 1;
  return public.star_pass_envelope(current_user_id, now(), current_save);
end;
$$;

create or replace function public.star_pass_claim_growth(
  p_level integer,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  player public.star_pass_players%rowtype;
  growth public.star_pass_growth_rewards%rowtype;
  current_save jsonb;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform public.star_pass_ensure_state(current_user_id, now());
  select * into player from public.star_pass_players
  where user_id = current_user_id for update;
  select * into growth from public.star_pass_growth_rewards where level = p_level;
  if growth.level is null then
    raise exception 'Unknown growth reward.';
  end if;
  if player.lifetime_levels < p_level then
    raise exception 'Keep leveling your pass to unlock this.';
  end if;
  if p_level = any(player.growth_claimed) then
    raise exception 'Already claimed.';
  end if;
  current_save := public.star_pass_save_for_update(current_user_id);
  if p_expected_save is not null and current_save is distinct from p_expected_save then
    return null;
  end if;
  current_save := public.star_pass_apply_reward_list(
    current_user_id, current_save, coalesce(player.last_settled_week_id, 'w1_starbloom'), growth.rewards
  );
  perform public.star_pass_write_save(current_user_id, current_save);
  update public.star_pass_players
  set growth_claimed = (
        select coalesce(array_agg(distinct level_entry), '{}'::integer[]) from unnest(growth_claimed || array[p_level]) as level_entry
      ),
      updated_at = now()
  where user_id = current_user_id;
  return public.star_pass_envelope(current_user_id, now(), current_save);
end;
$$;

create or replace function public.star_pass_equip_frame(p_frame_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  if p_frame_id is not null and not exists (
    select 1 from public.star_pass_players
    where user_id = current_user_id and p_frame_id = any(owned_frames)
  ) then
    raise exception 'You do not own that frame.';
  end if;
  update public.star_pass_players
  set equipped_frame = p_frame_id, updated_at = now()
  where user_id = current_user_id;
  return public.star_pass_envelope(current_user_id, now(), null);
end;
$$;

create or replace function public.star_pass_gift(
  p_recipient_id uuid,
  p_tier text,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_week public.star_pass_weeks%rowtype;
  recipient_tier text;
  price integer;
  current_save jsonb;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_recipient_id is null or p_recipient_id = current_user_id then
    raise exception 'Choose a friend to receive the gift.';
  end if;
  if p_tier not in ('star', 'premium') then
    raise exception 'Choose a valid Star Pass tier.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null then
    raise exception 'New Star Pass coming soon.';
  end if;
  if current_week.ends_at - now() < (
    coalesce(
      (select gift_cutoff_hours from public.star_pass_settings where id = 1),
      24
    ) * interval '1 hour'
  ) then
    raise exception 'Gifting closes during the final 24 hours of a Star Pass week.';
  end if;
  if not exists (
    select 1 from public.friend_requests f
    where f.status = 'accepted'
      and (
        (f.sender_id = current_user_id and f.recipient_id = p_recipient_id)
        or (f.sender_id = p_recipient_id and f.recipient_id = current_user_id)
      )
  ) or exists (
    select 1 from public.player_blocks b
    where (b.blocker_id = current_user_id and b.blocked_id = p_recipient_id)
       or (b.blocker_id = p_recipient_id and b.blocked_id = current_user_id)
  ) then
    raise exception 'Gifts can only be sent to an accepted friend.';
  end if;
  perform public.star_pass_ensure_player(p_recipient_id);
  select tier into recipient_tier
  from public.star_pass_player_weeks
  where user_id = p_recipient_id and week_id = current_week.id;
  if (p_tier = 'star' and recipient_tier in ('star', 'premium'))
    or (p_tier = 'premium' and recipient_tier = 'premium') then
    raise exception 'Your friend already owns that Star Pass tier.';
  end if;
  price := case p_tier when 'star' then current_week.normal_price else current_week.premium_price end;
  current_save := public.star_pass_save_for_update(current_user_id);
  if p_expected_save is not null and current_save is distinct from p_expected_save then
    return null;
  end if;
  if coalesce((current_save ->> 'gems')::bigint, 0) < price then
    raise exception 'Not enough gems';
  end if;
  current_save := jsonb_set(current_save, '{gems}',
    to_jsonb(coalesce((current_save ->> 'gems')::bigint, 0) - price), true);
  perform public.star_pass_write_save(current_user_id, current_save);
  insert into public.star_pass_gifts (week_id, sender_id, recipient_id, tier)
  values (current_week.id, current_user_id, p_recipient_id, p_tier);
  return public.star_pass_envelope(current_user_id, now(), current_save);
end;
$$;

create or replace function public.star_pass_list_gifts()
returns table (
  gift_id uuid,
  sender_nickname text,
  tier text,
  week_id text,
  sent_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, p.nickname, g.tier, g.week_id, g.sent_at
  from public.star_pass_gifts g
  join public.player_profiles p on p.user_id = g.sender_id
  join public.star_pass_weeks w on w.id = g.week_id
  where g.recipient_id = (select auth.uid())
    and g.claimed_at is null
    and w.starts_at <= now()
    and w.ends_at > now()
  order by g.sent_at desc;
$$;

create or replace function public.star_pass_claim_gift(
  p_gift_id uuid,
  p_expected_save jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  gift public.star_pass_gifts%rowtype;
  current_week public.star_pass_weeks%rowtype;
  player_week public.star_pass_player_weeks%rowtype;
  current_save jsonb;
  target_level integer;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  select * into gift from public.star_pass_gifts where id = p_gift_id for update;
  if gift.id is null or gift.recipient_id <> current_user_id then
    raise exception 'This Star Pass gift is not available.';
  end if;
  if gift.claimed_at is not null then
    raise exception 'This Star Pass gift was already claimed.';
  end if;
  current_week := public.star_pass_current_week(now());
  if current_week.id is null or current_week.id <> gift.week_id then
    raise exception 'This Star Pass gift has expired.';
  end if;
  perform public.star_pass_ensure_player(current_user_id);
  perform 1 from public.star_pass_players where user_id = current_user_id for update;
  perform public.star_pass_ensure_state(current_user_id, now());
  select * into player_week
  from public.star_pass_player_weeks
  where user_id = current_user_id and week_id = current_week.id
  for update;
  if (gift.tier = 'star' and player_week.tier in ('star', 'premium'))
    or (gift.tier = 'premium' and player_week.tier = 'premium') then
    raise exception 'You already own that Star Pass tier.';
  end if;
  current_save := public.star_pass_save_for_update(current_user_id);
  if p_expected_save is not null and current_save is distinct from p_expected_save then
    return null;
  end if;
  current_save := public.star_pass_apply_tier_rewards(
    current_user_id, current_save, current_week.id, gift.tier
  );
  perform public.star_pass_write_save(current_user_id, current_save);
  update public.star_pass_player_weeks
  set tier = gift.tier, updated_at = now()
  where user_id = current_user_id and week_id = current_week.id;
  if gift.tier = 'premium' then
    target_level := least(15, player_week.level + 5);
    perform public.star_pass_bump_level(
      current_user_id, current_week.id,
      least(1500, target_level * 100 + (player_week.points % 100))
    );
  end if;
  update public.star_pass_gifts set claimed_at = now() where id = gift.id;
  return public.star_pass_envelope(current_user_id, now(), current_save);
end;
$$;

create or replace function public.star_pass_leaderboard(p_week_id text)
returns table (
  user_id uuid,
  nickname text,
  points integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with friends as (
    select case when f.sender_id = (select auth.uid()) then f.recipient_id else f.sender_id end as friend_id
    from public.friend_requests f
    where f.status = 'accepted'
      and ((select auth.uid()) in (f.sender_id, f.recipient_id))
    union
    select (select auth.uid())
  )
  select p.user_id, p.nickname, coalesce(pw.points, 0)::integer as points
  from friends f
  join public.player_profiles p on p.user_id = f.friend_id
  left join public.star_pass_player_weeks pw
    on pw.user_id = f.friend_id and pw.week_id = p_week_id
  where not exists (
    select 1 from public.player_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = f.friend_id)
       or (b.blocker_id = f.friend_id and b.blocked_id = (select auth.uid()))
  )
  order by points desc, p.nickname asc
  limit 50;
$$;

revoke all on function public.star_pass_current_week(timestamptz) from public, anon, authenticated;
revoke all on function public.star_pass_manila_date(timestamptz) from public, anon, authenticated;
revoke all on function public.star_pass_ensure_player(uuid) from public, anon, authenticated;
revoke all on function public.star_pass_apply_save_reward(jsonb, text, jsonb) from public, anon, authenticated;
revoke all on function public.star_pass_apply_reward_list(uuid, jsonb, text, jsonb) from public, anon, authenticated;
revoke all on function public.star_pass_level_rewards(integer, text, text) from public, anon, authenticated;
revoke all on function public.star_pass_apply_level_rewards(uuid, jsonb, text, integer, text, text) from public, anon, authenticated;
revoke all on function public.star_pass_apply_tier_rewards(uuid, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.star_pass_write_save(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.star_pass_save_for_update(uuid) from public, anon, authenticated;
revoke all on function public.star_pass_task_eligible(public.star_pass_task_defs, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.star_pass_pick_tasks(uuid, text, text, jsonb, timestamptz, integer) from public, anon, authenticated;
revoke all on function public.star_pass_state_json(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.star_pass_catalog_json() from public, anon, authenticated;
revoke all on function public.star_pass_settle_previous(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.star_pass_ensure_state(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.star_pass_envelope(uuid, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.star_pass_bump_level(uuid, text, integer) from public, anon, authenticated;

revoke all on function public.star_pass_get_state() from public, anon;
grant execute on function public.star_pass_get_state() to authenticated;
revoke all on function public.star_pass_mark_seen(text) from public, anon;
grant execute on function public.star_pass_mark_seen(text) to authenticated;
revoke all on function public.star_pass_buy(text, jsonb) from public, anon;
grant execute on function public.star_pass_buy(text, jsonb) to authenticated;
revoke all on function public.star_pass_buy_level(jsonb) from public, anon;
grant execute on function public.star_pass_buy_level(jsonb) to authenticated;
revoke all on function public.star_pass_claim(integer, text, jsonb) from public, anon;
grant execute on function public.star_pass_claim(integer, text, jsonb) to authenticated;
revoke all on function public.star_pass_claim_all(jsonb) from public, anon;
grant execute on function public.star_pass_claim_all(jsonb) to authenticated;
revoke all on function public.star_pass_record_action(text, integer) from public, anon;
grant execute on function public.star_pass_record_action(text, integer) to authenticated;
revoke all on function public.star_pass_claim_task(text, jsonb) from public, anon;
grant execute on function public.star_pass_claim_task(text, jsonb) to authenticated;
revoke all on function public.star_pass_refresh_task(text, jsonb) from public, anon;
grant execute on function public.star_pass_refresh_task(text, jsonb) to authenticated;
revoke all on function public.star_pass_buy_shop(text, jsonb) from public, anon;
grant execute on function public.star_pass_buy_shop(text, jsonb) to authenticated;
revoke all on function public.star_pass_claim_growth(integer, jsonb) from public, anon;
grant execute on function public.star_pass_claim_growth(integer, jsonb) to authenticated;
revoke all on function public.star_pass_equip_frame(text) from public, anon;
grant execute on function public.star_pass_equip_frame(text) to authenticated;
revoke all on function public.star_pass_gift(uuid, text, jsonb) from public, anon;
grant execute on function public.star_pass_gift(uuid, text, jsonb) to authenticated;
revoke all on function public.star_pass_list_gifts() from public, anon;
grant execute on function public.star_pass_list_gifts() to authenticated;
revoke all on function public.star_pass_claim_gift(uuid, jsonb) from public, anon;
grant execute on function public.star_pass_claim_gift(uuid, jsonb) to authenticated;
revoke all on function public.star_pass_leaderboard(text) from public, anon;
grant execute on function public.star_pass_leaderboard(text) to authenticated;
