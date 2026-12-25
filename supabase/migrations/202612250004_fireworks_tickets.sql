-- Fireworks Night tickets: one shared show, twelve seats.
-- Tickets are server-owned so the unique-seat rule holds across devices and sessions,
-- and so a ticket can be handed to a friend as a gift. Realtime presence for who is
-- watching right now is ephemeral and uses Supabase Realtime channels instead, so it
-- needs no tables here.
--
-- The 150-coin price must match FIREWORKS_TICKET_PRICE in gameRules.ts.
-- Fireworks Night is a single event. If the game ever runs a second show, add an
-- event_key column and scope the seats and uniqueness to it.

create table if not exists public.fireworks_tickets (
  id uuid primary key default gen_random_uuid(),
  seat integer not null check (seat between 1 and 12),
  owner_id uuid references auth.users (id) on delete cascade,
  gifted_by uuid references auth.users (id) on delete set null,
  reserved_for uuid references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'gift_pending')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  constraint fireworks_tickets_holder_check check (
    (status = 'active' and owner_id is not null and reserved_for is null)
    or (status = 'gift_pending' and owner_id is null and reserved_for is not null and gifted_by is not null)
  )
);

-- The whole point of the feature: a seat belongs to exactly one holder.
create unique index if not exists fireworks_tickets_unique_seat
  on public.fireworks_tickets (seat);
create index if not exists fireworks_tickets_owner
  on public.fireworks_tickets (owner_id)
  where status = 'active';
create index if not exists fireworks_tickets_reserved
  on public.fireworks_tickets (reserved_for)
  where status = 'gift_pending';

alter table public.fireworks_tickets enable row level security;
revoke all on public.fireworks_tickets from anon, authenticated;

-- Everyone signed in can see whether a seat is free, taken, or reserved. Owner
-- nicknames are shown so friends can find each other in the venue.
create or replace function public.list_fireworks_seats()
returns table (
  seat integer,
  nickname text,
  is_mine boolean,
  is_reserved boolean,
  is_reserved_for_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    seat_numbers.seat,
    case
      when t.status = 'active' then p.nickname
      else null
    end,
    coalesce(
      (t.owner_id = (select auth.uid()))
        or (t.reserved_for = (select auth.uid()) and t.status = 'gift_pending'),
      false
    ),
    coalesce(t.status = 'gift_pending', false),
    coalesce(t.reserved_for = (select auth.uid()) and t.status = 'gift_pending', false)
  from generate_series(1, 12) as seat_numbers(seat)
  left join public.fireworks_tickets t on t.seat = seat_numbers.seat
  left join public.player_profiles p on p.user_id = t.owner_id
  order by seat_numbers.seat;
$$;

create or replace function public.list_my_fireworks_tickets()
returns table (seat integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.seat
  from public.fireworks_tickets t
  where t.owner_id = (select auth.uid())
    and t.status = 'active'
  order by t.seat;
$$;

create or replace function public.list_my_fireworks_gifts()
returns table (
  gift_id uuid,
  sender_nickname text,
  seat integer,
  sent_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id,
    p.nickname,
    t.seat,
    t.created_at
  from public.fireworks_tickets t
  join public.player_profiles p on p.user_id = t.gifted_by
  where t.reserved_for = (select auth.uid())
    and t.status = 'gift_pending'
  order by t.created_at desc;
$$;

-- Buy your own seat, a seat as a gift for an accepted friend, or both in one purchase.
-- The save row is locked and compared like other server purchases so stale clients
-- are rejected, and a unique-violation anywhere becomes a friendly "seat taken" error.
create or replace function public.buy_fireworks_tickets(
  p_seat_for_me integer default null,
  p_gift_seat integer default null,
  p_gift_recipient_id uuid default null,
  p_expected_save jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  ticket_count integer := 0;
  total_cost bigint;
  current_save jsonb;
  current_coins bigint;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if p_seat_for_me is null and p_gift_seat is null then
    raise exception 'Choose a seat to buy.';
  end if;
  if p_seat_for_me is not null and (p_seat_for_me < 1 or p_seat_for_me > 12) then
    raise exception 'Choose a valid seat for yourself.';
  end if;
  if p_gift_seat is not null and (p_gift_seat < 1 or p_gift_seat > 12) then
    raise exception 'Choose a valid seat for your friend.';
  end if;
  if p_seat_for_me is not null and p_seat_for_me = p_gift_seat then
    raise exception 'Choose two different seats.';
  end if;
  ticket_count :=
    (p_seat_for_me is not null)::integer + (p_gift_seat is not null)::integer;
  total_cost := 150::bigint * ticket_count;

  if p_gift_seat is not null then
    if p_gift_recipient_id is null then
      raise exception 'Choose which friend receives the gift ticket.';
    end if;
    if p_gift_recipient_id = current_user_id then
      raise exception 'Choose a different friend to receive this gift.';
    end if;
    if not exists (
        select 1
        from public.friend_requests f
        where f.status = 'accepted'
          and (
            (f.sender_id = current_user_id and f.recipient_id = p_gift_recipient_id)
            or (f.sender_id = p_gift_recipient_id and f.recipient_id = current_user_id)
          )
      )
      or exists (
        select 1
        from public.player_blocks b
        where (b.blocker_id = current_user_id and b.blocked_id = p_gift_recipient_id)
           or (b.blocker_id = p_gift_recipient_id and b.blocked_id = current_user_id)
      ) then
      raise exception 'Ticket gifts can only be sent to an accepted friend.';
    end if;
  end if;

  select s.save
    into current_save
  from public.player_saves s
  where s.user_id = current_user_id
  for update;

  if current_save is null then
    raise exception 'Sync your garden save before buying tickets.';
  end if;
  if p_expected_save is null or current_save <> p_expected_save then
    raise exception 'Your garden save changed. Sync it and try again.';
  end if;
  if coalesce(current_save ->> 'coins', '') !~ '^[0-9]+$' then
    raise exception 'Your garden save has an invalid coin balance.';
  end if;
  current_coins := (current_save ->> 'coins')::bigint;
  if current_coins < total_cost or current_coins > 9007199254740991 then
    raise exception 'You do not have enough coins for this ticket.';
  end if;

  if exists (
    select 1
    from public.fireworks_tickets t
    where t.seat = p_seat_for_me
       or (p_gift_seat is not null and t.seat = p_gift_seat)
  ) then
    raise exception 'That seat is already taken. Choose another.';
  end if;

  update public.player_saves
  set save = jsonb_set(current_save, '{coins}', to_jsonb(current_coins - total_cost), true)
  where user_id = current_user_id;

  if p_seat_for_me is not null then
    insert into public.fireworks_tickets (seat, owner_id, status)
    values (p_seat_for_me, current_user_id, 'active');
  end if;
  if p_gift_seat is not null then
    insert into public.fireworks_tickets (seat, owner_id, gifted_by, reserved_for, status)
    values (p_gift_seat, null, current_user_id, p_gift_recipient_id, 'gift_pending');
  end if;

  return jsonb_build_object(
    'spent', total_cost,
    'own_seat', p_seat_for_me,
    'gift_seat', p_gift_seat
  );
exception
  when unique_violation then
    raise exception 'That seat is already taken. Choose another.';
end;
$$;

-- The friend accepts their seat. No coins move here; the gifter already paid.
create or replace function public.claim_fireworks_gift(p_gift_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  selected public.fireworks_tickets%rowtype;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  select *
    into selected
  from public.fireworks_tickets
  where id = p_gift_id
  for update;
  if not found
    or selected.status <> 'gift_pending'
    or selected.reserved_for is distinct from current_user_id then
    raise exception 'This gift is no longer available.';
  end if;
  update public.fireworks_tickets
  set owner_id = current_user_id,
      reserved_for = null,
      status = 'active',
      claimed_at = now()
  where id = selected.id;
  return selected.seat;
end;
$$;

-- Players who bought tickets before seats existed hold local passes with no seat.
-- This converts each pass into a real seat chosen by the player, one pass per seat.
create or replace function public.convert_local_tickets(
  p_seats integer[],
  p_expected_save jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  seat_count integer := coalesce(array_length(p_seats, 1), 0);
  local_passes bigint;
  current_save jsonb;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if seat_count < 1 or seat_count > 12 then
    raise exception 'Choose between one and twelve seats.';
  end if;
  if exists (
    select 1
    from (
      select seat
      from unnest(p_seats) as s(seat)
      group by seat
      having count(*) > 1
    ) as duplicates
  ) then
    raise exception 'Choose each seat once.';
  end if;
  if exists (select 1 from unnest(p_seats) as s(seat) where seat < 1 or seat > 12) then
    raise exception 'Choose valid seats.';
  end if;

  select s.save
    into current_save
  from public.player_saves s
  where s.user_id = current_user_id
  for update;

  if current_save is null then
    raise exception 'Sync your garden save before converting passes.';
  end if;
  if p_expected_save is null or current_save <> p_expected_save then
    raise exception 'Your garden save changed. Sync it and try again.';
  end if;
  if current_save ? 'eventTickets' and coalesce(current_save ->> 'eventTickets', '') !~ '^[0-9]+$' then
    raise exception 'Your garden save has an invalid pass count.';
  end if;
  local_passes := coalesce((current_save ->> 'eventTickets')::bigint, 0);
  if seat_count <> local_passes then
    raise exception 'You hold % pass(es) on this save. Choose exactly that many seats.', local_passes;
  end if;

  if exists (
    select 1
    from public.fireworks_tickets t
    where t.seat = any (p_seats)
  ) then
    raise exception 'That seat is already taken. Choose another.';
  end if;

  insert into public.fireworks_tickets (seat, owner_id, status)
  select seat, current_user_id, 'active' from unnest(p_seats) as s(seat);

  update public.player_saves
  set save = jsonb_set(current_save, '{eventTickets}', '0'::jsonb, true)
  where user_id = current_user_id;

  return jsonb_build_object('seats', to_jsonb(p_seats));
exception
  when unique_violation then
    raise exception 'That seat is already taken. Choose another.';
end;
$$;

revoke all on function public.list_fireworks_seats() from public, anon;
revoke all on function public.list_my_fireworks_tickets() from public, anon;
revoke all on function public.list_my_fireworks_gifts() from public, anon;
revoke all on function public.buy_fireworks_tickets(integer, integer, uuid, jsonb) from public, anon;
revoke all on function public.claim_fireworks_gift(uuid) from public, anon;
revoke all on function public.convert_local_tickets(integer[], jsonb) from public, anon;

grant execute on function public.list_fireworks_seats() to authenticated;
grant execute on function public.list_my_fireworks_tickets() to authenticated;
grant execute on function public.list_my_fireworks_gifts() to authenticated;
grant execute on function public.buy_fireworks_tickets(integer, integer, uuid, jsonb) to authenticated;
grant execute on function public.claim_fireworks_gift(uuid) to authenticated;
grant execute on function public.convert_local_tickets(integer[], jsonb) to authenticated;
