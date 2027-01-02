import { create } from 'zustand';
import { getSyncedCloudSave, refreshSyncedSaveBaseline } from './accountSave';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import type { HeroId } from './heroIds';

export type HeroDrawReward = {
  kind:
    | 'hero'
    | 'coins'
    | 'carrot_seeds'
    | 'strawberry_seeds'
    | 'basic_fertilizer'
    | 'super_fertilizer';
  quantity: number;
  hero: HeroId | null;
  isNew: boolean;
};

export type HeroDrawResult = {
  rewards: HeroDrawReward[];
  tickets: number;
  ticketsUsed: number;
  gemsSpent: number;
  discountUsed: boolean;
  ownedHeroes: HeroId[];
};

type HeroDrawInfo = {
  serverTime: number;
  startsAt: number;
  endsAt: number;
  isLive: boolean;
  tickets: number;
  ownedHeroes: HeroId[];
  discountAvailable: boolean;
  gems: number;
  coins: number;
};

type HeroDrawStore = {
  info: HeroDrawInfo | null;
  now: number;
  serverOffsetMs: number;
  loading: boolean;
  busy: boolean;
  error: string;
  refresh: () => Promise<void>;
  tick: () => void;
  buyTickets: (bundle: 1 | 10, requestId: string) => Promise<void>;
  draw: (count: 1 | 10, requestId: string) => Promise<HeroDrawResult>;
  clearError: () => void;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const safeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const parseHeroIds = (value: unknown): HeroId[] => {
  if (!Array.isArray(value)) throw new Error('The event returned invalid hero ownership data.');
  return value.filter(
    (id): id is HeroId => id === 'mochi_thunder' || id === 'plum_moonwitch',
  );
};
const parseInfo = (value: unknown): HeroDrawInfo => {
  if (!isRecord(value)) throw new Error('The Hero Draw status response was invalid.');
  const savedGems = isRecord(value.save) ? value.save.gems : null;
  const savedCoins = isRecord(value.save) ? value.save.coins : null;
  const serverTime = Date.parse(String(value.server_time ?? ''));
  const startsAt = Date.parse(String(value.starts_at ?? ''));
  const endsAt = Date.parse(String(value.ends_at ?? ''));
  if (
    !Number.isFinite(serverTime) ||
    !Number.isFinite(startsAt) ||
    !Number.isFinite(endsAt) ||
    endsAt <= startsAt ||
    typeof value.is_live !== 'boolean' ||
    !safeInteger(value.tickets) ||
    !safeInteger(savedGems) ||
    !safeInteger(savedCoins) ||
    typeof value.discount_available !== 'boolean'
  ) {
    throw new Error('The Hero Draw status response contained invalid values.');
  }
  return {
    serverTime,
    startsAt,
    endsAt,
    isLive: value.is_live,
    tickets: value.tickets,
    ownedHeroes: parseHeroIds(value.owned_heroes),
    discountAvailable: value.discount_available,
    gems: savedGems,
    coins: savedCoins,
  };
};
const parseRewards = (value: unknown): HeroDrawReward[] => {
  if (!Array.isArray(value)) throw new Error('The draw response did not contain results.');
  return value.map((entry) => {
    if (!isRecord(entry) || !safeInteger(entry.quantity)) {
      throw new Error('A draw result was malformed.');
    }
    const kinds = [
      'hero', 'coins', 'carrot_seeds', 'strawberry_seeds', 'basic_fertilizer', 'super_fertilizer',
    ] as const;
    if (!kinds.includes(entry.kind as (typeof kinds)[number])) {
      throw new Error('A draw result had an unknown reward.');
    }
    const hero =
      entry.hero === 'mochi_thunder' || entry.hero === 'plum_moonwitch' ? entry.hero : null;
    if (entry.kind === 'hero' && hero === null) throw new Error('A hero draw result was invalid.');
    if (typeof entry.is_new !== 'boolean') throw new Error('A draw result was malformed.');
    return {
      kind: entry.kind as HeroDrawReward['kind'],
      quantity: entry.quantity,
      hero,
      isNew: entry.is_new,
    };
  });
};
const messageFrom = (error: unknown) =>
  error instanceof Error ? error.message : 'The Hero Draw request failed.';
const monotonicNow = () => performance.now();
const requireUserAndSave = async () => {
  if (!isSupabaseConfigured()) throw new Error('The Hero Draw is unavailable until Supabase is configured.');
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw new Error(error.message);
  const userId = data.session?.user.id;
  if (!userId) throw new Error('Sign in to enter the Hero Draw.');
  await getSyncedCloudSave(userId);
  return { client, userId };
};
const syncServerSave = async (userId: string) => {
  await getSyncedCloudSave(userId);
  await refreshSyncedSaveBaseline(userId);
};

export const useHeroDrawStore = create<HeroDrawStore>((set, get) => ({
  info: null,
  now: 0,
  serverOffsetMs: 0,
  loading: false,
  busy: false,
  error: '',
  refresh: async () => {
    // Background polls (every 60s, and after draws/purchases) must not flash
    // the lobby's "Checking event time…" state or wipe a visible draw error;
    // only the first load, before any info exists, counts as loading.
    if (!get().info) set({ loading: true, error: '' });
    try {
      const { client } = await requireUserAndSave();
      const { data, error } = await client.rpc('hero_draw_info');
      if (error) throw new Error(error.message);
      const info = parseInfo(data);
      const serverOffsetMs = info.serverTime - monotonicNow();
      set({ info, serverOffsetMs, now: monotonicNow() + serverOffsetMs, loading: false });
    } catch (error) {
      const message = messageFrom(error);
      if (!message.startsWith('Sign in to enter')) {
        console.error('Unable to load the Thunder & Moon Hero Draw.', error);
      }
      set({ loading: false, error: message });
    }
  },
  tick: () => {
    const now = monotonicNow() + get().serverOffsetMs;
    set({ now });
    const info = get().info;
    if (info && now >= info.endsAt && info.isLive) {
      set({ info: { ...info, isLive: false } });
    }
  },
  buyTickets: async (bundle, requestId) => {
    set({ busy: true, error: '' });
    try {
      const { client, userId } = await requireUserAndSave();
      const { data, error } = await client.rpc('hero_draw_buy_tickets', {
        p_request_id: requestId,
        p_bundle: bundle,
      });
      if (error) throw new Error(error.message);
      if (!isRecord(data) || !safeInteger(data.tickets)) {
        throw new Error('The ticket purchase response was invalid.');
      }
      await syncServerSave(userId);
      await get().refresh();
    } catch (error) {
      const message = messageFrom(error);
      console.error('Unable to purchase Hero Tickets.', error);
      set({ error: message });
      throw error;
    } finally {
      set({ busy: false });
    }
  },
  draw: async (count, requestId) => {
    set({ busy: true, error: '' });
    try {
      const { client, userId } = await requireUserAndSave();
      const { data, error } = await client.rpc('hero_draw', {
        p_request_id: requestId,
        p_draw_count: count,
      });
      if (error) throw new Error(error.message);
      if (
        !isRecord(data) ||
        !safeInteger(data.tickets) ||
        !safeInteger(data.tickets_used) ||
        !safeInteger(data.gems_spent) ||
        typeof data.discount_used !== 'boolean'
      ) {
        throw new Error('The draw response was invalid.');
      }
      const result: HeroDrawResult = {
        rewards: parseRewards(data.rewards),
        tickets: data.tickets,
        ticketsUsed: data.tickets_used,
        gemsSpent: data.gems_spent,
        discountUsed: data.discount_used,
        ownedHeroes: parseHeroIds(data.owned_heroes),
      };
      await syncServerSave(userId);
      await get().refresh();
      return result;
    } catch (error) {
      const message = messageFrom(error);
      console.error('Unable to complete the Thunder & Moon draw.', error);
      set({ error: message });
      throw error;
    } finally {
      set({ busy: false });
    }
  },
  clearError: () => set({ error: '' }),
}));
