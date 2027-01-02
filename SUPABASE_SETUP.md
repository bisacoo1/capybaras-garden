# Supabase account and save setup

Social features require sign-in and the ordered database migrations below.
Verify save transfer and gift delivery with two separate accounts before relying
on cloud social progress.

## Configure the app

1. Create or select a Supabase project.
2. Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_SUPABASE_URL` and
   `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the project's Connect dialog. The
   publishable key is intended for client apps; never put a `service_role` or
   secret key in the app or a `EXPO_PUBLIC_` variable.
3. Run all migrations in order in the Supabase SQL Editor, or apply them using
   the Supabase CLI:
   - `supabase/migrations/202612240001_account_saves.sql`
   - `supabase/migrations/202612240002_player_profiles.sql`
   - `supabase/migrations/202612240003_friendships.sql`
   - `supabase/migrations/202612240004_hide_friend_codes_from_lists.sql`
   - `supabase/migrations/202612240005_nickname_friend_search.sql`
   - `supabase/migrations/202612240006_friend_gifts.sql`
   - `supabase/migrations/202612240007_fix_friend_gift_seed_validation.sql`
   - `supabase/migrations/202612240008_unlimited_friend_gifts.sql`
   - `supabase/migrations/202612240009_guard_dog_visits.sql`
   - `supabase/migrations/202612240010_block_friend_golden_carrot_collection.sql`
   - `supabase/migrations/202612240011_username_sign_in.sql`
   - `supabase/migrations/202612240012_allow_username_claim.sql`
   - `supabase/migrations/202612250004_fireworks_tickets.sql`
   - `supabase/migrations/202701020001_star_pass.sql`
   - `supabase/migrations/202701020002_thunder_moon_hero_draw.sql`
   - `supabase/migrations/202701030001_hero_draw_drop_rates.sql`
4. In Authentication settings, enable email/password sign-in. If email
   confirmation is enabled, configure email delivery and confirm the address
   before signing in. The app tells new players to check their inbox.
5. Deploy the username sign-in function with `supabase functions deploy
   sign-in-with-username`. It uses the project's server-side service role key
   to resolve usernames; never put that key in the app or an `EXPO_PUBLIC_`
   variable.
6. Restart Expo after changing `.env.local`.

The Thunder & Moon Hero Draw schedule starts when its migration first runs and
ends 14 days later, using Supabase server time. For deployment verification,
sign in with a test account, confirm the event timer and ticket/gem balances,
then verify one single draw, one ten-draw, duplicate-request retry behavior,
and the daily single-draw discount across the Asia/Manila date boundary. The
event's ticket spending, reward roll, rewards, and discount use are applied
atomically by the `hero_draw` RPC; do not grant client-side event rewards.
The current roll gives each hero a 0.1% chance; non-hero rewards are scaled
proportionally to keep the total drop rate at 100%.

New accounts use a username, email, and password; sign-in accepts the username
and password. The email is used for account confirmation and recovery, not
shown in-game. Usernames are unique regardless of letter case, and the initial
in-game nickname matches the username. Existing accounts can continue signing
in with their email and password. Native sessions use Expo SecureStore; web
sessions use AsyncStorage.

Guest progress is saved only on that app installation, under a random
installation ID stored locally (not a hardware identifier). It is kept separate
from account progress and is not available on another device or browser profile.
On sign-in, an existing Supabase account progress record replaces the active
local save; if the account has no progress record yet, the current guest save
initializes it. Signing out restores the device's guest save. Signed-in progress
is stored in `player_saves`, keyed to the Supabase user; when another device has
changed it, the account record wins without a manual device/cloud choice.

Players add friends by searching an exact nickname while signed in. The
authenticated server search returns matching nicknames only, excludes blocked
or already-connected players, and may return multiple matches when nicknames
are shared. Emails and real names are never shown. Friend requests, accepted
friends, and blocks are read through authenticated owner-scoped RPCs, while
direct table writes are denied by RLS.

## Fireworks Night tickets

Fireworks Night is one shared show with twelve seats. Seat ownership is decided
on the server (`202612250004_fireworks_tickets.sql`), not on the device:

- `fireworks_tickets` holds one row per seat with a uniqueness constraint, so a
  seat cannot be sold twice even if two players tap Buy at the same time.
  Taken or reserved seats cannot be bought; the seat picker shows the owner's
  nickname and the server double-checks before charging.
- Buying is handled by `buy_fireworks_tickets`: it locks and compares the
  account save (like the other server purchases), charges 150 coins per seat,
  and lets you buy your own seat, a seat as a gift for an accepted friend, or
  both in one purchase ("buy a ticket for 2" costs 300 coins).
- A gifted seat is reserved for the friend, not given to them outright. The
  friend sees it under "Ticket gifts for you" in the Events screen and accepts
  it with `claim_fireworks_gift`; only then does the seat become theirs. Reserved
  seats show as "Gift for you"/"Reserved" and cannot be bought or claimed by
  anyone else.
- Seats are row A (front, 1-4), row B (5-8) and row C (9-12). Friends who buy
  consecutive numbers sit side by side.
- `list_fireworks_seats`, `list_my_fireworks_tickets` and
  `list_my_fireworks_gifts` power the picker and the ticket inbox. All run as
  authenticated RPCs; the table itself is not readable by clients.
- Presence in the venue (who is watching right now) uses a Supabase Realtime
  presence channel named `fireworks-night`. It is ephemeral: viewers appear as
  seated capybaras with their nickname while they are in the show and disappear
  shortly after they leave. Realtime must be enabled for the project (it is on
  by default); no SQL is needed for presence, and signed-out guests watch alone.
  While watching, players also broadcast their equipped wardrobe ids, so everyone
  sees each other's capybaras dressed in-game outfits, live.
- Players who bought tickets before seats existed hold local passes. After
  signing in they are offered "Claim seats for them" once; converting spends no
  coins and uses `convert_local_tickets`.

Two-account check: A buys seat 1 and a gifted seat 2 for B; B sees "From A:
seat 2" in Events, accepts it, and both sit beside each other in the show. A
second account signed in as C sees A and B in their seats and cannot buy an
already-taken seat.

## Two-account save and friends checks

Verify both accounts in separate browser profiles or on separate devices:

1. Start as a guest, make a recognizable change, close and reopen the app, and
   confirm that the guest save returns on that same installation. Create
   account A with a username, email, and password; when A has no progress record
   yet, confirm the guest progress initializes the account record and survives an app
   restart.
2. Sign out only after the cloud status says the save is up to date. Sign in as
   account B and confirm account A's progress is not shown or copied into B.
3. Sign back in as account A on a device with a different local guest save and
   verify A's existing account progress loads while that device's guest save remains
   available after signing out.
4. Make progress offline, restore connectivity, and confirm the account save
   syncs. If another device changed the account save meanwhile, confirm the
   cloud version is restored automatically.

The game persists guest progress locally and, for signed-in accounts, saves
account progress in Supabase. Online actions reconcile with the account record
before their server-side transaction. Progress rows are protected by owner-only
RLS. Concurrent writes use an authenticated, owner-scoped compare-and-set RPC;
if another device has changed the save, the newer account record is restored
automatically rather than presenting a manual save-selection prompt.

1. Account A can find B by exact nickname and send a request; an invalid or
   self nickname is rejected without exposing emails or real names. If multiple
   players share a nickname, all available exact matches are listed.
2. B can accept and decline incoming requests; A and B each see only their own
   incoming/outgoing request state and accepted friends.
3. Removing a friend removes the relationship for both players. Blocking either
   a pending contact or a friend removes the relationship and prevents new
   requests until unblocked.
4. Restart both app sessions and confirm friend lists still reflect the server.

## Gift-mail checks

Gift sending and claiming require migrations `202612240006_friend_gifts.sql`,
`202612240007_fix_friend_gift_seed_validation.sql`, and
`202612240008_unlimited_friend_gifts.sql`.
Use the same two accounts to verify:

1. A can send B a gift containing any combination of coins, gems, and the four
   seed types, with one preset message. The chosen resources are deducted from
   A's account progress, and B sees the sender nickname, message, and exact contents
   in the in-game mailbox.
2. A can send B multiple gifts without a daily cap. The server still checks
   friendship status, valid amounts, and sender balances; stale account progress
   must be synced before sending.
3. B claims the gift, restarts the app, and confirms the reward is applied
   exactly once. The mailbox indicator changes when an unclaimed gift arrives.
4. A gift remains available if B loses connection during claiming. After
   restoring connectivity, B can finish syncing the reward and clear the gift.

## Guard dog and friend-garden visit checks

Guard dog feeding and friend crop collection require
`supabase/migrations/202612240009_guard_dog_visits.sql` and
`supabase/migrations/202612240010_block_friend_golden_carrot_collection.sql`.
The server tracks the dog's awake timer and the once-per-UTC-day free bone.
Later feeds cost 100 coins. Only accepted, unblocked friends can visit; when
the dog is asleep, each ripe regular crop can be collected only once. Golden
carrots remain visible but cannot be collected by visitors.

Run `npm run test:game` for the local game and guard-dog parsing/reconciliation
tests. These tests do not execute the Supabase migration, so apply it before
running the two-account checks below.

With two signed-in friends, verify:

1. The owner feeds the dog. Both accounts see the awake icon; crop collection
   is blocked while the dog is awake, and tapping a crop makes it bark.
2. The first feed each UTC day is free. A later feed charges 100 coins and
   starts another one-hour awake period.
3. After the server timer expires, both accounts see the asleep icon and `zzz`.
   The visitor can collect ripe regular crops, but cannot collect unripe or
   golden crops; golden carrots remain visible in the friend's garden.
4. Two visitors attempt to collect the same ripe plot at nearly the same time.
   Exactly one receives the crop; the owner receives a friendly notice naming
   the visitor and crop. The notice remains until the owner dismisses it, even
   if another screen is open when it arrives.
