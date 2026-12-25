import { useEffect, useState } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { getSyncedCloudSave, refreshSyncedSaveBaseline } from './accountSave';
import { isValidSeat } from './fireworksSeatRules';
import { sanitizeEquippedOutfits, type EquippedOutfits } from './wardrobe';
import type { Json } from './supabaseDatabase';

export type FireworksSession = {
  configured: boolean;
  authReady: boolean;
  user: { id: string } | null;
};

// Shared sign-in probe. Guests stay on the local ticket counter; signed-in
// players use the server seat chart, gifts, and live presence.
export function useSupabaseSession(): FireworksSession {
  const configured = isSupabaseConfigured();
  // Guests (no Supabase or not signed in) render with these defaults.
  const [authReady, setAuthReady] = useState(!configured);
  const [user, setUser] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (!configured) return undefined;
    let mounted = true;
    const client = getSupabaseClient();
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUser(session?.user ? { id: session.user.id } : null);
      setAuthReady(true);
    });
    client.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setUser(data.session?.user ? { id: data.session.user.id } : null);
        setAuthReady(true);
      })
      .catch(() => {
        if (mounted) setAuthReady(true);
      });
    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [configured]);

  return { configured, authReady, user };
}

export type FireworksSeatInfo = {
  seat: number;
  nickname: string | null;
  isMine: boolean;
  isReserved: boolean;
  isReservedForMe: boolean;
};

export type FireworksTicketGift = {
  gift_id: string;
  sender_nickname: string;
  seat: number;
  sent_at: string;
};

export type FireworksFriend = {
  user_id: string;
  nickname: string;
};

const requireSession = (userId: string | null | undefined): string => {
  if (!userId) throw new Error('Sign in to use Fireworks Night tickets.');
  return userId;
};

export const describeFireworksError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
  const schemaCache =
    message.includes('schema cache') ||
    message.includes('list_fireworks_seats') ||
    message.includes('buy_fireworks_tickets') ||
    message.includes('claim_fireworks_gift') ||
    message.includes('convert_local_tickets') ||
    message.includes('list_my_fireworks_tickets') ||
    message.includes('list_my_fireworks_gifts');
  if (schemaCache) {
    return 'Fireworks seats are not enabled on the server yet. Apply migration 202612250004_fireworks_tickets.sql, then refresh.';
  }
  return message;
};

export async function fetchSeatMap(): Promise<FireworksSeatInfo[]> {
  const { data, error } = await getSupabaseClient().rpc('list_fireworks_seats');
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    seat: row.seat,
    nickname: row.nickname ?? null,
    isMine: row.is_mine === true,
    isReserved: row.is_reserved === true,
    isReservedForMe: row.is_reserved_for_me === true,
  }));
}

export async function fetchMySeats(): Promise<number[]> {
  const { data, error } = await getSupabaseClient().rpc('list_my_fireworks_tickets');
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => row.seat);
}

export async function fetchMyTicketGifts(): Promise<FireworksTicketGift[]> {
  const { data, error } = await getSupabaseClient().rpc('list_my_fireworks_gifts');
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    gift_id: row.gift_id,
    sender_nickname: row.sender_nickname,
    seat: row.seat,
    sent_at: row.sent_at,
  }));
}

export async function fetchFriends(): Promise<FireworksFriend[]> {
  const { data, error } = await getSupabaseClient().rpc('list_my_friends');
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ user_id: row.user_id, nickname: row.nickname }));
}

export type FireworksPurchase = {
  spent: number;
  ownSeat: number | null;
  giftSeat: number | null;
};

export async function buyFireworksTickets(
  userId: string,
  purchase: { seatForMe?: number | null; giftSeat?: number | null; giftRecipientId?: string | null },
): Promise<FireworksPurchase> {
  const expectedSave = await getSyncedCloudSave(requireSession(userId));
  const { data, error } = await getSupabaseClient().rpc('buy_fireworks_tickets', {
    p_seat_for_me: purchase.seatForMe ?? null,
    p_gift_seat: purchase.giftSeat ?? null,
    p_gift_recipient_id: purchase.giftRecipientId ?? null,
    p_expected_save: expectedSave as Json,
  });
  if (error) throw new Error(error.message);
  await refreshSyncedSaveBaseline(userId);
  const record = (data ?? {}) as Record<string, Json>;
  const ownSeat = typeof record.own_seat === 'number' ? record.own_seat : null;
  const giftSeat = typeof record.gift_seat === 'number' ? record.gift_seat : null;
  const spent = typeof record.spent === 'number' ? record.spent : 0;
  return { spent, ownSeat, giftSeat };
}

export async function convertLocalPasses(userId: string, seats: number[]): Promise<number[]> {
  const uniqueSeats = Array.from(new Set(seats));
  if (uniqueSeats.some((seat) => !isValidSeat(seat))) {
    throw new Error('Choose valid seats.');
  }
  const expectedSave = await getSyncedCloudSave(requireSession(userId));
  const { data, error } = await getSupabaseClient().rpc('convert_local_tickets', {
    p_seats: uniqueSeats,
    p_expected_save: expectedSave as Json,
  });
  if (error) throw new Error(error.message);
  await refreshSyncedSaveBaseline(userId);
  const record = (data ?? {}) as Record<string, Json>;
  const returned = Array.isArray(record.seats) ? (record.seats as Json[]) : [];
  return returned.filter((seat): seat is number => typeof seat === 'number');
}

export async function claimTicketGift(giftId: string): Promise<number> {
  const { data, error } = await getSupabaseClient().rpc('claim_fireworks_gift', {
    p_gift_id: giftId,
  });
  if (error) throw new Error(error.message);
  return typeof data === 'number' ? data : 0;
}

export type FireworksViewer = {
  key: string;
  nickname: string;
  seat: number;
  outfits: EquippedOutfits;
};

// Live "who is watching" feed for the show. Ephemeral by design: leaving the
// venue drops the viewer from everyone else's seat chart within seconds.
export function subscribeFireworksViewers(args: {
  nickname: string;
  seat: number;
  outfits?: EquippedOutfits | null;
  onSync: (viewers: FireworksViewer[]) => void;
}): () => void {
  const client = getSupabaseClient();
  const key = `viewer-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
  const channel = client.channel('fireworks-night', {
    config: { presence: { key } },
  });

  const readViewers = (): FireworksViewer[] => {
    const state = channel.presenceState() as Record<
      string,
      { nickname?: unknown; seat?: unknown; outfits?: unknown }[]
    >;
    const viewers: FireworksViewer[] = [];
    Object.entries(state).forEach(([presenceKey, entries]) => {
      entries.forEach((entry) => {
        const seat = Number(entry.seat);
        if (!isValidSeat(seat)) return;
        const nickname =
          typeof entry.nickname === 'string' && entry.nickname.trim().length > 0
            ? entry.nickname.trim().slice(0, 40)
            : 'Guest';
        viewers.push({ key: presenceKey, nickname, seat, outfits: sanitizeEquippedOutfits(entry.outfits) });
      });
    });
    return viewers;
  };

  channel.on('presence', { event: 'sync' }, () => {
    args.onSync(readViewers());
  });
  channel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await channel.track({
        nickname: args.nickname.slice(0, 40),
        seat: args.seat,
        outfits: sanitizeEquippedOutfits(args.outfits),
      });
    }
  });

  return () => {
    void channel.untrack();
    void client.removeChannel(channel);
  };
}

export async function fetchNickname(userId: string): Promise<string> {
  const { data, error } = await getSupabaseClient()
    .from('player_profiles')
    .select('nickname')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data?.nickname) return 'Gardener';
  return data.nickname;
}
