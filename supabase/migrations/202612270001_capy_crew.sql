-- Capy Crew: crews (max 20 members), global + crew chat (Supabase Realtime),
-- seed/crop/coin requests with atomic donations, and chat moderation
-- (word filter, reports, blocks reuse player_blocks, developer bans).
-- All writes go through SECURITY DEFINER RPCs that re-validate membership,
-- balances, cooldowns and limits against the authoritative player saves.

create table if not exists public.chat_banned_words (
  word text primary key
);
insert into public.chat_banned_words (word) values
  ('damn'), ('hell'), ('shit'), ('fuck'), ('bitch'), ('asshole'), ('bastard'),
  ('dick'), ('pussy'), ('sex'), ('porn'), ('xxx'), ('nude'), ('naked'),
  ('stupid'), ('idiot'), ('hate'), ('kill'), ('die'), ('shut up'),
  ('buy followers'), ('free coins cheat'), ('hack'), ('scam'), ('password'),
  ('phone number'), ('address'), ('meet me'), ('kidnap')
on conflict (word) do nothing;

create table if not exists public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 24),
  color text not null default 'green',
  flag text not null default 'flag_green',
  badge text not null default 'circle_green',
  emblem text not null default 'emblem_capy',
  leader_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.crew_members (
  crew_id uuid not null references public.crews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('leader', 'co_leader', 'member')),
  joined_at timestamptz not null default now(),
  primary key (crew_id, user_id)
);
-- A player belongs to at most one crew.
create unique index if not exists crew_members_one_per_user
  on public.crew_members (user_id);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('global', 'crew')),
  crew_id uuid references public.crews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now(),
  check ((channel = 'crew' and crew_id is not null) or (channel = 'global' and crew_id is null))
);
create index if not exists chat_messages_global_created_idx
  on public.chat_messages (created_at desc) where channel = 'global';
create index if not exists chat_messages_crew_created_idx
  on public.chat_messages (crew_id, created_at desc) where channel = 'crew';
create index if not exists chat_messages_user_created_idx
  on public.chat_messages (user_id, created_at desc);

create table if not exists public.crew_requests (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews (id) on delete cascade,
  requester_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('seeds', 'crops', 'coins')),
  crop text check (crop is null or crop in ('carrot', 'daisy', 'strawberry', 'sunflower')),
  amount integer not null check (amount between 1 and 100000),
  fulfilled integer not null default 0 check (fulfilled >= 0 and fulfilled <= amount),
  status text not null default 'open' check (status in ('open', 'fulfilled', 'cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  check ((kind = 'coins' and crop is null) or (kind in ('seeds', 'crops') and crop is not null))
);
create index if not exists crew_requests_crew_created_idx
  on public.crew_requests (crew_id, created_at desc);
create index if not exists crew_requests_requester_created_idx
  on public.crew_requests (requester_id, created_at desc);

create table if not exists public.crew_donations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.crew_requests (id) on delete cascade,
  crew_id uuid not null references public.crews (id) on delete cascade,
  donor_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index if not exists crew_donations_donor_created_idx
  on public.crew_donations (donor_id, created_at desc);

create table if not exists public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  message_id uuid references public.chat_messages (id) on delete set null,
  reported_user_id uuid not null references auth.users (id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 200),
  status text not null default 'open' check (status in ('open', 'reviewed', 'actioned')),
  created_at timestamptz not null default now()
);
create index if not exists chat_reports_status_created_idx
  on public.chat_reports (status, created_at desc);

create table if not exists public.chat_bans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason text,
  banned_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.player_profiles
  add column if not exists is_admin boolean not null default false;

-- Helpers ---------------------------------------------------------------
create or replace function public.current_crew_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select crew_id from public.crew_members where user_id = auth.uid()
$$;

create or replace function public.am_chat_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.player_profiles
    where user_id = auth.uid() and is_admin
  )
$$;

create or replace function public.censor_chat_text(p_text text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  result text := p_text;
  banned record;
begin
  for banned in select word from public.chat_banned_words loop
    result := regexp_replace(result, '\y' || banned.word || '\y', '***', 'gi');
  end loop;
  return result;
end;
$$;

create or replace function public.validate_crew_appearance(
  p_color text, p_flag text, p_badge text, p_emblem text
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  colors constant text[] := array['red','orange','yellow','green','blue','purple','pink','teal'];
  emblems constant text[] := array[
    'emblem_capy','emblem_carrot','emblem_crown','emblem_flower','emblem_heart','emblem_leaf','emblem_star'
  ];
begin
  if not (p_color = any (colors)) then
    raise exception 'Choose a crew color.';
  end if;
  if p_flag is not null and not exists (
    select 1 from unnest(colors) as c where p_flag = 'flag_' || c
  ) then
    raise exception 'Choose a crew flag.';
  end if;
  if p_badge is not null and not exists (
    select 1 from unnest(colors) as c
    where p_badge = 'circle_' || c or p_badge = 'shield_' || c
  ) then
    raise exception 'Choose a crew badge.';
  end if;
  if p_flag is null and p_badge is null then
    raise exception 'Choose a crew flag or badge.';
  end if;
  if not (p_emblem = any (emblems)) then
    raise exception 'Choose a crew emblem.';
  end if;
end;
$$;

-- Row Level Security: reads are scoped; all writes happen through RPCs below.
alter table public.crews enable row level security;
alter table public.crew_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.crew_requests enable row level security;
alter table public.crew_donations enable row level security;
alter table public.chat_reports enable row level security;
alter table public.chat_bans enable row level security;
alter table public.chat_banned_words enable row level security;
revoke all on public.crews, public.crew_members, public.chat_messages,
  public.crew_requests, public.crew_donations, public.chat_reports,
  public.chat_bans, public.chat_banned_words from anon;
grant select on public.crews, public.chat_banned_words to authenticated;
grant select on public.crew_members, public.chat_messages, public.crew_requests,
  public.crew_donations to authenticated;
grant select, insert on public.chat_reports to authenticated;
grant select on public.chat_bans to authenticated;

drop policy if exists "Crews are readable by signed-in players" on public.crews;
create policy "Crews are readable by signed-in players"
on public.crews for select to authenticated using (true);

drop policy if exists "Members read own crew memberships" on public.crew_members;
create policy "Members read own crew memberships"
on public.crew_members for select to authenticated
using (
  user_id = (select auth.uid())
  or crew_id = (select public.current_crew_id())
);

drop policy if exists "Members read chat messages" on public.chat_messages;
create policy "Members read chat messages"
on public.chat_messages for select to authenticated
using (
  channel = 'global'
  or exists (
    select 1 from public.crew_members m
    where m.crew_id = chat_messages.crew_id
      and m.user_id = (select auth.uid())
  )
);

drop policy if exists "Crew members read requests" on public.crew_requests;
create policy "Crew members read requests"
on public.crew_requests for select to authenticated
using (
  exists (
    select 1 from public.crew_members m
    where m.crew_id = crew_requests.crew_id
      and m.user_id = (select auth.uid())
  )
);

drop policy if exists "Crew members read donations" on public.crew_donations;
create policy "Crew members read donations"
on public.crew_donations for select to authenticated
using (
  donor_id = (select auth.uid())
  or exists (
    select 1 from public.crew_members m
    where m.crew_id = crew_donations.crew_id
      and m.user_id = (select auth.uid())
  )
);

drop policy if exists "Reporters read own reports" on public.chat_reports;
create policy "Reporters read own reports"
on public.chat_reports for select to authenticated
using (reporter_id = (select auth.uid()));

drop policy if exists "Reporters insert own reports" on public.chat_reports;
create policy "Reporters insert own reports"
on public.chat_reports for insert to authenticated
with check (reporter_id = (select auth.uid()));

drop policy if exists "Players read own ban status" on public.chat_bans;
create policy "Players read own ban status"
on public.chat_bans for select to authenticated
using (user_id = (select auth.uid()));

-- Realtime: chat + crew changes stream to subscribed members (RLS still applies).
do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.crew_requests;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.crew_donations;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.crews;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.crew_members;
exception when duplicate_object then null;
end $$;

-- Crew CRUD -------------------------------------------------------------
create or replace function public.create_crew(
  p_name text, p_color text, p_flag text, p_badge text, p_emblem text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  crew_name text := btrim(coalesce(p_name, ''));
  new_crew_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if char_length(crew_name) < 2 or char_length(crew_name) > 24 then
    raise exception 'Crew names must be 2 to 24 characters.';
  end if;
  perform public.validate_crew_appearance(p_color, p_flag, p_badge, p_emblem);
  if exists (select 1 from public.crew_members where user_id = current_user_id) then
    raise exception 'You are already in a crew. Leave it before creating a new one.';
  end if;
  insert into public.crews (name, color, flag, badge, emblem, leader_id)
  values (
    crew_name, p_color,
    coalesce(p_flag, 'flag_' || p_color),
    coalesce(p_badge, 'circle_' || p_color),
    p_emblem, current_user_id
  )
  returning id into new_crew_id;
  insert into public.crew_members (crew_id, user_id, role)
  values (new_crew_id, current_user_id, 'leader');
  return new_crew_id;
end;
$$;

create or replace function public.join_crew(p_crew_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  member_count integer;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_crew_id is null then
    raise exception 'Choose a crew to join.';
  end if;
  if exists (select 1 from public.crew_members where user_id = current_user_id) then
    raise exception 'You are already in a crew. Leave it before joining another.';
  end if;
  -- Lock the crew row so concurrent joins cannot exceed the 20-member cap.
  perform 1 from public.crews where id = p_crew_id for update;
  if not found then
    raise exception 'That crew no longer exists.';
  end if;
  select count(*) into member_count from public.crew_members where crew_id = p_crew_id;
  if member_count >= 20 then
    raise exception 'That crew is full.';
  end if;
  insert into public.crew_members (crew_id, user_id, role)
  values (p_crew_id, current_user_id, 'member');
  return true;
end;
$$;

create or replace function public.leave_crew()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  membership record;
  successor_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  select * into membership from public.crew_members where user_id = current_user_id;
  if not found then
    raise exception 'You are not in a crew.';
  end if;
  delete from public.crew_members
  where crew_id = membership.crew_id and user_id = current_user_id;
  if membership.role = 'leader' then
    -- Pass leadership to the longest-serving co-leader, else longest-serving member.
    select user_id into successor_id
    from public.crew_members
    where crew_id = membership.crew_id
    order by (role <> 'co_leader'), joined_at
    limit 1;
    if successor_id is null then
      delete from public.crews where id = membership.crew_id;
    else
      update public.crew_members set role = 'leader'
      where crew_id = membership.crew_id and user_id = successor_id;
      update public.crews set leader_id = successor_id
      where id = membership.crew_id;
    end if;
  end if;
  return true;
end;
$$;

create or replace function public.update_crew(
  p_name text, p_color text, p_flag text, p_badge text, p_emblem text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  crew_name text := btrim(coalesce(p_name, ''));
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if not exists (
    select 1 from public.crew_members
    where user_id = current_user_id and role = 'leader'
  ) then
    raise exception 'Only the crew leader can change crew details.';
  end if;
  if char_length(crew_name) < 2 or char_length(crew_name) > 24 then
    raise exception 'Crew names must be 2 to 24 characters.';
  end if;
  perform public.validate_crew_appearance(p_color, p_flag, p_badge, p_emblem);
  update public.crews
  set name = crew_name, color = p_color,
      flag = coalesce(p_flag, 'flag_' || p_color),
      badge = coalesce(p_badge, 'circle_' || p_color),
      emblem = p_emblem
  where id = public.current_crew_id();
  return true;
end;
$$;

create or replace function public.set_crew_member_role(p_user_id uuid, p_role text)
returns boolean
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
  if p_role not in ('co_leader', 'member') then
    raise exception 'Role must be co-leader or member.';
  end if;
  if not exists (
    select 1 from public.crew_members
    where user_id = current_user_id and role = 'leader'
  ) then
    raise exception 'Only the crew leader can change roles.';
  end if;
  update public.crew_members set role = p_role
  where crew_id = public.current_crew_id() and user_id = p_user_id;
  if not found then
    raise exception 'That player is not in your crew.';
  end if;
  return true;
end;
$$;

create or replace function public.list_crews()
returns table (
  crew_id uuid, name text, color text, flag text, badge text, emblem text,
  member_count integer, leader_nickname text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;
  return query
  select c.id, c.name, c.color, c.flag, c.badge, c.emblem,
         (select count(*)::integer from public.crew_members m where m.crew_id = c.id),
         p.nickname
  from public.crews c
  join public.player_profiles p on p.user_id = c.leader_id
  order by c.created_at desc
  limit 100;
end;
$$;

create or replace function public.get_my_crew()
returns table (
  crew_id uuid, name text, color text, flag text, badge text, emblem text,
  my_role text, joined_at timestamptz, member_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  return query
  select c.id, c.name, c.color, c.flag, c.badge, c.emblem, m.role, m.joined_at,
         (select count(*)::integer from public.crew_members mm where mm.crew_id = c.id)
  from public.crew_members m
  join public.crews c on c.id = m.crew_id
  where m.user_id = current_user_id;
end;
$$;

create or replace function public.get_crew_members(p_crew_id uuid)
returns table (
  user_id uuid, nickname text, role text, joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if not exists (
    select 1 from public.crew_members
    where crew_id = p_crew_id and user_id = current_user_id
  ) then
    raise exception 'You can only view members of your own crew.';
  end if;
  return query
  select m.user_id, p.nickname, m.role, m.joined_at
  from public.crew_members m
  join public.player_profiles p on p.user_id = m.user_id
  where m.crew_id = p_crew_id
  order by m.joined_at;
end;
$$;

-- Chat ------------------------------------------------------------------
create or replace function public.get_player_nicknames(p_user_ids uuid[])
returns table (user_id uuid, nickname text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.';
  end if;
  return query
  select p.user_id, p.nickname
  from public.player_profiles p
  where p.user_id = any (p_user_ids);
end;
$$;

create or replace function public.post_chat_message(
  p_channel text, p_crew_id uuid, p_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  body text := btrim(coalesce(p_body, ''));
  new_message_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if exists (select 1 from public.chat_bans where user_id = current_user_id) then
    raise exception 'Your chat access has been suspended. Contact support.';
  end if;
  if char_length(body) < 1 or char_length(body) > 200 then
    raise exception 'Messages must be 1 to 200 characters.';
  end if;
  if p_channel = 'crew' then
    if p_crew_id is null or p_crew_id <> public.current_crew_id() then
      raise exception 'You can only chat in your own crew.';
    end if;
  elsif p_channel = 'global' then
    p_crew_id := null;
  else
    raise exception 'Unknown chat channel.';
  end if;
  -- Send cooldown: at most one message every 2 seconds.
  if exists (
    select 1 from public.chat_messages
    where user_id = current_user_id and created_at > now() - interval '2 seconds'
  ) then
    raise exception 'Please wait a moment before sending again.';
  end if;
  insert into public.chat_messages (channel, crew_id, user_id, body)
  values (p_channel, p_crew_id, current_user_id, public.censor_chat_text(body))
  returning id into new_message_id;
  return new_message_id;
end;
$$;

create or replace function public.report_chat_message(p_message_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  reported_user_id uuid;
  new_report_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  select m.user_id into reported_user_id
  from public.chat_messages m
  where m.id = p_message_id;
  if reported_user_id is null then
    raise exception 'That message no longer exists.';
  end if;
  if reported_user_id = current_user_id then
    raise exception 'You cannot report your own message.';
  end if;
  insert into public.chat_reports (reporter_id, message_id, reported_user_id, reason)
  values (
    current_user_id, p_message_id, reported_user_id,
    nullif(left(btrim(coalesce(p_reason, '')), 200), '')
  )
  returning id into new_report_id;
  return new_report_id;
end;
$$;

-- Requests & donations ---------------------------------------------------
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
    if p_crop not in ('carrot', 'daisy', 'strawberry', 'sunflower') then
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

create or replace function public.cancel_crew_request(p_request_id uuid)
returns boolean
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
  update public.crew_requests set status = 'cancelled'
  where id = p_request_id and requester_id = current_user_id and status = 'open';
  if not found then
    raise exception 'That request cannot be cancelled.';
  end if;
  return true;
end;
$$;

create or replace function public.donate_to_request(p_request_id uuid, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  request_row public.crew_requests%rowtype;
  donor_save jsonb;
  requester_save jsonb;
  donor_balance bigint;
  actual_amount integer;
  donations_today integer;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_amount is null or p_amount < 1 then
    raise exception 'Choose an amount to donate.';
  end if;
  select * into request_row from public.crew_requests
  where id = p_request_id for update;
  if not found then
    raise exception 'That request no longer exists.';
  end if;
  if request_row.status <> 'open' then
    raise exception 'That request is no longer open.';
  end if;
  if request_row.expires_at <= now() then
    raise exception 'That request has expired.';
  end if;
  if request_row.requester_id = current_user_id then
    raise exception 'You cannot donate to your own request.';
  end if;
  if not exists (
    select 1 from public.crew_members
    where crew_id = request_row.crew_id and user_id = current_user_id
  ) then
    raise exception 'Only crew members can donate.';
  end if;
  select count(*) into donations_today from public.crew_donations
  where donor_id = current_user_id
    and created_at >= date_trunc('day', now());
  if donations_today >= 10 then
    raise exception 'You have reached the limit of 10 donations today.';
  end if;

  actual_amount := least(p_amount, request_row.amount - request_row.fulfilled);
  if actual_amount < 1 then
    raise exception 'That request is already fulfilled.';
  end if;

  -- Lock both saves (in user-id order to avoid deadlocks) and move the items.
  perform 1 from public.player_saves where user_id in (current_user_id, request_row.requester_id)
  order by user_id for update;
  select save into donor_save from public.player_saves where user_id = current_user_id;
  select save into requester_save from public.player_saves where user_id = request_row.requester_id;
  if donor_save is null or requester_save is null then
    raise exception 'A player save is missing.';
  end if;

  if request_row.kind = 'coins' then
    donor_balance := coalesce((donor_save ->> 'coins')::bigint, 0);
    if donor_balance < actual_amount then
      raise exception 'You do not have enough coins.';
    end if;
    donor_save := jsonb_set(donor_save, '{coins}', to_jsonb(donor_balance - actual_amount));
    requester_save := jsonb_set(
      requester_save, '{coins}',
      to_jsonb(coalesce((requester_save ->> 'coins')::bigint, 0) + actual_amount)
    );
  elsif request_row.kind = 'seeds' then
    donor_balance := coalesce((donor_save #>> array['seeds', request_row.crop])::bigint, 0);
    if donor_balance < actual_amount then
      raise exception 'You do not have enough seeds to donate.';
    end if;
    donor_save := jsonb_set(
      donor_save, array['seeds', request_row.crop], to_jsonb(donor_balance - actual_amount)
    );
    requester_save := jsonb_set(
      requester_save, array['seeds', request_row.crop],
      to_jsonb(coalesce((requester_save #>> array['seeds', request_row.crop])::bigint, 0) + actual_amount)
    );
  else
    donor_balance := coalesce((donor_save #>> array['harvests', request_row.crop])::bigint, 0);
    if donor_balance < actual_amount then
      raise exception 'You do not have enough harvested crops to donate.';
    end if;
    donor_save := jsonb_set(
      donor_save, array['harvests', request_row.crop], to_jsonb(donor_balance - actual_amount)
    );
    requester_save := jsonb_set(
      requester_save, array['harvests', request_row.crop],
      to_jsonb(coalesce((requester_save #>> array['harvests', request_row.crop])::bigint, 0) + actual_amount)
    );
  end if;

  update public.player_saves set save = donor_save, updated_at = now()
  where user_id = current_user_id;
  update public.player_saves set save = requester_save, updated_at = now()
  where user_id = request_row.requester_id;

  insert into public.crew_donations (request_id, crew_id, donor_id, amount)
  values (request_row.id, request_row.crew_id, current_user_id, actual_amount);

  update public.crew_requests
  set fulfilled = fulfilled + actual_amount,
      status = case
        when fulfilled + actual_amount >= amount then 'fulfilled'
        else 'open'
      end
  where id = request_row.id;

  return jsonb_build_object(
    'donated', actual_amount,
    'remaining', request_row.amount - request_row.fulfilled - actual_amount,
    'donor_save', donor_save
  );
end;
$$;

-- Developer moderation -----------------------------------------------------
create or replace function public.admin_list_reports()
returns table (
  report_id uuid, reporter_nickname text, reported_nickname text, reported_user_id uuid,
  message_id uuid, message_body text, reason text, status text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.am_chat_admin() then
    raise exception 'Only the developer can review reports.';
  end if;
  return query
  select r.id, rp.nickname, up.nickname, r.reported_user_id, r.message_id, m.body, r.reason, r.status, r.created_at
  from public.chat_reports r
  join public.player_profiles rp on rp.user_id = r.reporter_id
  join public.player_profiles up on up.user_id = r.reported_user_id
  left join public.chat_messages m on m.id = r.message_id
  where r.status = 'open'
  order by r.created_at
  limit 50;
end;
$$;

create or replace function public.admin_resolve_report(p_report_id uuid, p_action text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  report_row public.chat_reports%rowtype;
begin
  if not public.am_chat_admin() then
    raise exception 'Only the developer can resolve reports.';
  end if;
  select * into report_row from public.chat_reports where id = p_report_id;
  if not found then
    raise exception 'That report no longer exists.';
  end if;
  if p_action = 'delete_message' then
    if report_row.message_id is not null then
      delete from public.chat_messages where id = report_row.message_id;
    end if;
    update public.chat_reports set status = 'actioned' where id = p_report_id;
  elsif p_action = 'reviewed' then
    update public.chat_reports set status = 'reviewed' where id = p_report_id;
  else
    raise exception 'Choose an action: delete_message or reviewed.';
  end if;
  return true;
end;
$$;

create or replace function public.admin_ban_user(p_user_id uuid, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if not public.am_chat_admin() then
    raise exception 'Only the developer can ban users from chat.';
  end if;
  if p_user_id is null or p_user_id = current_user_id then
    raise exception 'Choose a different user to ban.';
  end if;
  insert into public.chat_bans (user_id, reason, banned_by)
  values (p_user_id, nullif(left(btrim(coalesce(p_reason, '')), 200), ''), current_user_id)
  on conflict (user_id) do update
    set reason = excluded.reason, banned_by = excluded.banned_by, created_at = now();
  return true;
end;
$$;

create or replace function public.admin_unban_user(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.am_chat_admin() then
    raise exception 'Only the developer can unban users from chat.';
  end if;
  delete from public.chat_bans where user_id = p_user_id;
  return true;
end;
$$;

-- Grants -------------------------------------------------------------------
revoke all on function public.create_crew(text, text, text, text, text) from public, anon;
revoke all on function public.join_crew(uuid) from public, anon;
revoke all on function public.leave_crew() from public, anon;
revoke all on function public.update_crew(text, text, text, text, text) from public, anon;
revoke all on function public.set_crew_member_role(uuid, text) from public, anon;
revoke all on function public.list_crews() from public, anon;
revoke all on function public.get_my_crew() from public, anon;
revoke all on function public.get_crew_members(uuid) from public, anon;
revoke all on function public.get_player_nicknames(uuid[]) from public, anon;
revoke all on function public.post_chat_message(text, uuid, text) from public, anon;
revoke all on function public.report_chat_message(uuid, text) from public, anon;
revoke all on function public.create_crew_request(text, text, integer) from public, anon;
revoke all on function public.cancel_crew_request(uuid) from public, anon;
revoke all on function public.donate_to_request(uuid, integer) from public, anon;
revoke all on function public.admin_list_reports() from public, anon;
revoke all on function public.admin_resolve_report(uuid, text) from public, anon;
revoke all on function public.admin_ban_user(uuid, text) from public, anon;
revoke all on function public.admin_unban_user(uuid) from public, anon;
revoke all on function public.current_crew_id() from public, anon;
revoke all on function public.am_chat_admin() from public, anon;
grant execute on function public.current_crew_id() to authenticated;
grant execute on function public.create_crew(text, text, text, text, text) to authenticated;
grant execute on function public.join_crew(uuid) to authenticated;
grant execute on function public.leave_crew() to authenticated;
grant execute on function public.update_crew(text, text, text, text, text) to authenticated;
grant execute on function public.set_crew_member_role(uuid, text) to authenticated;
grant execute on function public.list_crews() to authenticated;
grant execute on function public.get_my_crew() to authenticated;
grant execute on function public.get_crew_members(uuid) to authenticated;
grant execute on function public.get_player_nicknames(uuid[]) to authenticated;
grant execute on function public.post_chat_message(text, uuid, text) to authenticated;
grant execute on function public.report_chat_message(uuid, text) to authenticated;
grant execute on function public.create_crew_request(text, text, integer) to authenticated;
grant execute on function public.cancel_crew_request(uuid) to authenticated;
grant execute on function public.donate_to_request(uuid, integer) to authenticated;
grant execute on function public.admin_list_reports() to authenticated;
grant execute on function public.admin_resolve_report(uuid, text) to authenticated;
grant execute on function public.admin_ban_user(uuid, text) to authenticated;
grant execute on function public.admin_unban_user(uuid) to authenticated;
