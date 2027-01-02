import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  getSyncedCloudSave,
  refreshSyncedSaveBaseline,
} from './accountSave';
import { installGameSaveSnapshot, useGameStore, type GameSaveSnapshot } from './gameStore';
import { isFishingUpdateUnlocked } from './seasonalTheme';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { setStarPassActionListener } from './starPassActions';
import {
  applyStarPassCatalog,
  applyStarPassPointBoost,
  buildStarPassTasks,
  createStarPassData,
  formatStarPassCountdown,
  getClaimableStarPassLevels,
  getManilaDayKeyForStarPass,
  getStarPassDecorId,
  getStarPassFrameId,
  getStarPassItemId,
  getStarPassPointsIntoLevel,
  getStarPassPurchaseRewards,
  getStarPassReward,
  getStarPassTaskDef,
  getStarPassTaskRefreshLimit,
  getStarPassTimeLeftMs,
  getStarPassWeek,
  getStarPassWeekById,
  levelForStarPassPoints,
  pointsForStarPassLevel,
  sanitizeStarPassData,
  STAR_PASS_GROWTH_REWARDS,
  STAR_PASS_LEVEL_COUNT,
  STAR_PASS_LEVEL_GEM_PRICE,
  STAR_PASS_POINTS_PER_LEVEL,
  STAR_PASS_SHOP_ITEMS,
  STAR_PASS_TASK_DEFS,
  STAR_PASS_WEEKS,
  type StarPassData,
  type StarPassReward,
  type StarPassTaskAction,
  type StarPassTaskState,
  type StarPassTier,
  type StarPassTrack,
  type StarPassWeek,
} from './starPassRules';

const STORAGE_PREFIX = 'capybara-starpass-v1:';
const MAX_COINS = 1_000_000_000_000;
const MAX_GEMS = 1_000_000_000;
const MAX_SEEDS = 1_000_000_000;
const MAX_FERTILIZER = 1_000_000;

export type StarPassActionResult =
  | { ok: true; message?: string; leveledUp?: boolean }
  | { ok: false; message: string };

export type StarPassLeaderboardRow = {
  user_id: string;
  nickname: string;
  points: number;
  rank: number;
};

export type StarPassGift = {
  gift_id: string;
  sender_nickname: string;
  tier: Exclude<StarPassTier, 'free'>;
  week_id: string;
  sent_at: string;
};

type ServerEnvelope = {
  state?: unknown;
  save?: GameSaveSnapshot | null;
  catalog?: unknown;
};

type StarPassStore = {
  data: StarPassData;
  week: StarPassWeek | null;
  nextWeek: StarPassWeek | null;
  weekIsServer: boolean;
  now: number;
  serverOffsetMs: number;
  status: 'idle' | 'loading' | 'ready' | 'error';
  offline: boolean;
  busy: boolean;
  error: string;
  notice: string;
  userId: string | null;
  setServerOffset: (offsetMs: number) => void;
  setUser: (userId: string | null) => void;
  refresh: () => Promise<void>;
  tick: () => void;
  markWeekSeen: () => Promise<void>;
  markPopupSeen: () => Promise<void>;
  buy: (tier: Exclude<StarPassTier, 'free'>) => Promise<StarPassActionResult>;
  buyLevel: () => Promise<StarPassActionResult>;
  claim: (level: number, track: StarPassTrack) => Promise<StarPassActionResult>;
  claimAll: () => Promise<StarPassActionResult>;
  claimTask: (taskKey: string) => Promise<StarPassActionResult>;
  refreshTask: (taskKey: string) => Promise<StarPassActionResult>;
  buyShopItem: (itemId: string) => Promise<StarPassActionResult>;
  claimGrowth: (level: number) => Promise<StarPassActionResult>;
  recordAction: (action: StarPassTaskAction, count?: number) => void;
  equipFrame: (frameId: string | null) => Promise<void>;
  listFriends: () => Promise<{ user_id: string; nickname: string }[]>;
  gift: (
    friendId: string,
    tier: Exclude<StarPassTier, 'free'>,
  ) => Promise<StarPassActionResult>;
  listGifts: () => Promise<StarPassGift[]>;
  claimGift: (giftId: string) => Promise<StarPassActionResult>;
  leaderboard: () => Promise<StarPassLeaderboardRow[]>;
  clearMessages: () => void;
};

const storageKey = (userId: string | null) => `${STORAGE_PREFIX}${userId ?? 'guest'}`;

type StarPassRpcName =
  | 'star_pass_get_state'
  | 'star_pass_mark_seen'
  | 'star_pass_buy'
  | 'star_pass_buy_level'
  | 'star_pass_claim'
  | 'star_pass_claim_all'
  | 'star_pass_claim_task'
  | 'star_pass_refresh_task'
  | 'star_pass_buy_shop'
  | 'star_pass_claim_growth'
  | 'star_pass_record_action'
  | 'star_pass_equip_frame'
  | 'star_pass_gift'
  | 'star_pass_list_gifts'
  | 'star_pass_claim_gift'
  | 'star_pass_leaderboard';

const nowWithOffset = (offset: number) => Date.now() + offset;

const getAccess = () => {
  const state = useGameStore.getState();
  return {
    level: state.level,
    fishingUnlocked: isFishingUpdateUnlocked(Date.now()),
    farmOwned: state.farmLot.owned,
  };
};

const addUnique = (values: readonly string[], id: string) =>
  values.includes(id) ? [...values] : [...values, id];

const applyRewardsToGame = (rewards: readonly StarPassReward[], weekId: string) => {
  const state = useGameStore.getState();
  let coins = state.coins;
  let gems = state.gems;
  let seeds = state.seeds;
  let fertilizerInventory = state.fertilizerInventory;
  let ownedOutfits = state.ownedOutfits;
  let girlOwnedOutfits = state.girlOwnedOutfits;
  let ownedDecorations = state.ownedDecorations;
  let tokens = 0;
  const frames: string[] = [];
  for (const reward of rewards) {
    switch (reward.kind) {
      case 'coins':
        coins = Math.min(MAX_COINS, coins + reward.amount);
        break;
      case 'gems':
        gems = Math.min(MAX_GEMS, gems + reward.amount);
        break;
      case 'star_tokens':
        tokens += reward.amount;
        break;
      case 'carrot_seeds':
        seeds = {
          ...seeds,
          carrot: Math.min(MAX_SEEDS, seeds.carrot + reward.amount),
        };
        break;
      case 'basic_fertilizer':
        fertilizerInventory = {
          ...fertilizerInventory,
          basic: Math.min(MAX_FERTILIZER, fertilizerInventory.basic + reward.amount),
        };
        break;
      case 'super_fertilizer':
        fertilizerInventory = {
          ...fertilizerInventory,
          super: Math.min(MAX_FERTILIZER, fertilizerInventory.super + reward.amount),
        };
        break;
      case 'outfit': {
        const id = getStarPassItemId(weekId, reward.outfitTier, reward.slot);
        ownedOutfits = addUnique(ownedOutfits, id);
        girlOwnedOutfits = addUnique(girlOwnedOutfits, id);
        break;
      }
      case 'decor':
        ownedDecorations = addUnique(ownedDecorations, getStarPassDecorId(weekId));
        break;
      case 'frame':
        frames.push(getStarPassFrameId(weekId));
        break;
    }
  }
  useGameStore.setState({
    coins,
    gems,
    seeds,
    fertilizerInventory,
    ownedOutfits,
    girlOwnedOutfits,
    ownedDecorations,
  });
  return { tokens, frames };
};

const grantPurchaseRewards = (
  data: StarPassData,
  tier: Exclude<StarPassTier, 'free'>,
  weekId: string,
) => {
  const rewards = getStarPassPurchaseRewards(tier);
  const { tokens, frames } = applyRewardsToGame(rewards, weekId);
  return {
    ...data,
    tokens: data.tokens + tokens,
    ownedFrames: [...new Set([...data.ownedFrames, ...frames])],
  };
};

const settlePreviousWeek = (data: StarPassData) => {
  if (!data.weekId || data.lastSettledWeekId === data.weekId) return data;
  const previousWeekId = data.weekId;
  const { free, pass } = getClaimableStarPassLevels(
    data.level,
    data.tier,
    data.claimedFree,
    data.claimedPass,
  );
  const rewards: StarPassReward[] = [];
  for (const level of free) rewards.push(...getStarPassReward(level, 'free', data.tier));
  for (const level of pass) rewards.push(...getStarPassReward(level, 'pass', data.tier));
  const { tokens, frames } = applyRewardsToGame(rewards, previousWeekId);
  return {
    ...data,
    tokens: data.tokens + tokens,
    ownedFrames: [...new Set([...data.ownedFrames, ...frames])],
    equippedFrame: data.equippedFrame ?? frames[0] ?? null,
    claimedFree: [
      ...new Set([...data.claimedFree, ...free]),
    ],
    claimedPass: [
      ...new Set([...data.claimedPass, ...pass]),
    ],
    lastSettledWeekId: previousWeekId,
  };
};

const freshWeekState = (
  data: StarPassData,
  week: StarPassWeek,
  now: number,
  seed: string,
): StarPassData => {
  const access = getAccess();
  const dayKey = getManilaDayKeyForStarPass(now);
  return {
    ...data,
    weekId: week.id,
    points: 0,
    level: 0,
    tier: 'free',
    claimedFree: [],
    claimedPass: [],
    tasks: [
      ...buildStarPassTasks('daily', `${seed}:${dayKey}`, access),
      ...buildStarPassTasks('weekly', `${seed}:${week.id}`, access),
    ],
    taskDate: dayKey,
    taskRefreshesUsed: 0,
    shopPurchases: {},
  };
};

const refreshLocalTasks = (
  data: StarPassData,
  now: number,
  seed: string,
): StarPassData => {
  if (!data.weekId) return data;
  const dayKey = getManilaDayKeyForStarPass(now);
  if (data.taskDate === dayKey && data.tasks.length > 0) return data;
  const access = getAccess();
  return {
    ...data,
    tasks: [
      ...buildStarPassTasks('daily', `${seed}:${dayKey}`, access),
      ...data.tasks.filter((task) => task.kind === 'weekly'),
    ],
    taskDate: dayKey,
    taskRefreshesUsed: 0,
  };
};

const ensureLocalWeek = (data: StarPassData, now: number, seed: string): StarPassData => {
  const week = getStarPassWeek(now);
  let next = data;
  if (next.weekId && next.weekId !== week?.id) {
    next = settlePreviousWeek(next);
    next = {
      ...createStarPassData(),
      tokens: next.tokens,
      lifetimeLevels: next.lifetimeLevels,
      growthClaimed: next.growthClaimed,
      ownedFrames: next.ownedFrames,
      equippedFrame: next.equippedFrame,
      seenWeekId: next.seenWeekId,
      popupSeenWeekId: next.popupSeenWeekId,
      lastSettledWeekId: next.lastSettledWeekId,
    };
  }
  if (week && next.weekId !== week.id) {
    next = freshWeekState(next, week, now, seed);
  } else if (!week) {
    next = { ...next, weekId: null, tasks: [] };
  }
  return refreshLocalTasks(next, now, seed);
};

const bumpLevel = (data: StarPassData, points: number) => {
  const nextPoints = Math.max(0, Math.min(STAR_PASS_LEVEL_COUNT * 100, points));
  const nextLevel = levelForStarPassPoints(nextPoints);
  return {
    points: nextPoints,
    level: nextLevel,
    lifetimeLevels: data.lifetimeLevels + Math.max(0, nextLevel - data.level),
  };
};

const parseServerWeek = (record: Record<string, unknown>): StarPassWeek | null => {
  if (record.week_id === null) return null;
  const id = typeof record.week_id === 'string' ? record.week_id : '';
  const known = getStarPassWeekById(id);
  if (!known) return null;
  const startsAt = Date.parse(String(record.week_starts_at ?? ''));
  const endsAt = Date.parse(String(record.week_ends_at ?? ''));
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt) {
    return known;
  }
  const price = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
  return {
    id: known.id,
    name: typeof record.week_name === 'string' && record.week_name ? record.week_name : known.name,
    subtitle:
      typeof record.week_subtitle === 'string' && record.week_subtitle
        ? record.week_subtitle
        : known.subtitle,
    startsAt,
    endsAt,
    normalPrice: price(record.normal_price, known.normalPrice),
    premiumPrice: price(record.premium_price, known.premiumPrice),
    upgradePrice: price(record.upgrade_price, known.upgradePrice),
  };
};

const parseServerData = (value: unknown): StarPassData => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return createStarPassData();
  const record = value as Record<string, unknown>;
  const base = sanitizeStarPassData({
    version: 1,
    weekId: record.week_id ?? record.weekId,
    points: record.points,
    level: record.level,
    tier: record.tier,
    claimedFree: record.claimed_free ?? record.claimedFree,
    claimedPass: record.claimed_pass ?? record.claimedPass,
    tasks: record.tasks,
    taskDate: record.task_date ?? record.taskDate,
    taskRefreshesUsed: record.task_refreshes_used ?? record.taskRefreshesUsed,
    tokens: record.tokens,
    lifetimeLevels: record.lifetime_levels ?? record.lifetimeLevels,
    growthClaimed: record.growth_claimed ?? record.growthClaimed,
    ownedFrames: record.owned_frames ?? record.ownedFrames,
    equippedFrame: record.equipped_frame ?? record.equippedFrame,
    shopPurchases: record.shop_purchases ?? record.shopPurchases,
    seenWeekId: record.seen_week_id ?? record.seenWeekId,
    popupSeenWeekId: record.popup_seen_week_id ?? record.popupSeenWeekId,
    lastSettledWeekId: record.last_settled_week_id ?? record.lastSettledWeekId,
  });
  return base;
};

const serverTasksToState = (value: unknown): StarPassTaskState[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const record = entry as Record<string, unknown>;
    const def = getStarPassTaskDef(String(record.def_id ?? record.defId ?? ''));
    if (!def) return [];
    return [
      {
        key: String(record.key ?? record.id ?? ''),
        defId: def.id,
        kind: def.kind,
        action: def.action,
        label: def.label,
        target: def.target,
        progress:
          typeof record.progress === 'number' && record.progress >= 0
            ? Math.min(def.target, Math.floor(record.progress))
            : 0,
        points:
          typeof record.points === 'number' && record.points >= 0
            ? Math.floor(record.points)
            : def.kind === 'weekly'
              ? 300
              : 30,
        claimed: record.claimed === true,
      },
    ];
  });
};

export const useStarPassStore = create<StarPassStore>((set, get) => {
  let pendingActions: Partial<Record<StarPassTaskAction, number>> = {};
  let actionFlushTimer: ReturnType<typeof setTimeout> | null = null;
  let currentUserId: string | null = null;
  let lastServerRefreshAt = 0;

  const persistLocal = async () => {
    if (get().userId !== null && !get().offline) return;
    try {
      await AsyncStorage.setItem(storageKey(get().userId), JSON.stringify(get().data));
    } catch {
      // A full disk should not break play; the next successful write catches up.
    }
  };

  const loadLocal = async (userId: string | null, now: number) => {
    let data = createStarPassData();
    try {
      const raw = await AsyncStorage.getItem(storageKey(userId));
      if (raw) data = sanitizeStarPassData(JSON.parse(raw));
    } catch {
      data = createStarPassData();
    }
    const seed = userId ?? 'guest';
    return ensureLocalWeek(data, now, seed);
  };

  const applyServerEnvelope = async (envelope: ServerEnvelope | null) => {
    if (!envelope) return false;
    if (envelope.catalog !== undefined) {
      applyStarPassCatalog(envelope.catalog);
    }
    if (envelope.save) {
      await installGameSaveSnapshot(envelope.save);
      if (currentUserId) await refreshSyncedSaveBaseline(currentUserId);
    }
    if (envelope.state) {
      const parsed = parseServerData(envelope.state);
      const stateRecord = envelope.state as Record<string, unknown>;
      const tasks = serverTasksToState(stateRecord.tasks);
      const serverWeek = parseServerWeek(stateRecord);
      set({
        data: { ...parsed, tasks: tasks.length > 0 ? tasks : parsed.tasks },
        ...(Object.prototype.hasOwnProperty.call(stateRecord, 'week_id')
          ? { week: serverWeek, weekIsServer: true }
          : null),
      });
    }
    return true;
  };

  const callServer = async (
    rpc: StarPassRpcName,
    args: Record<string, unknown> = {},
    needsSave = true,
  ): Promise<ServerEnvelope | null> => {
    const client = getSupabaseClient();
    const userId = get().userId;
    if (!userId) throw new Error('Sign in to use the Star Pass.');
    let expectedSave: GameSaveSnapshot | null = null;
    if (needsSave) {
      expectedSave = (await getSyncedCloudSave(userId)) as unknown as GameSaveSnapshot;
    }
    const { data, error } = await client.rpc(rpc, {
      ...args,
      ...(needsSave ? { p_expected_save: expectedSave } : {}),
    });
    if (error) throw new Error(error.message);
    return data as ServerEnvelope | null;
  };

  const runServerAction = async (
    rpc: StarPassRpcName,
    args: Record<string, unknown> = {},
    needsSave = true,
  ): Promise<StarPassActionResult> => {
    set({ busy: true, error: '', notice: '' });
    try {
      const envelope = await callServer(rpc, args, needsSave);
      if (!envelope) {
        await get().refresh();
        return { ok: false, message: 'Your save just refreshed. Please try again.' };
      }
      await applyServerEnvelope(envelope);
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The Star Pass request failed.';
      set({ error: message });
      return { ok: false, message };
    } finally {
      set({ busy: false });
    }
  };

  const updateLocal = async (
    recipe: (data: StarPassData) => StarPassData,
    options: { persist?: boolean } = {},
  ) => {
    const next = recipe(get().data);
    set({ data: next });
    if (options.persist !== false) await persistLocal();
    return next;
  };

  const flushActions = async () => {
    actionFlushTimer = null;
    const actions = pendingActions;
    pendingActions = {};
    if (Object.keys(actions).length === 0) return;
    if (get().userId && !get().offline) {
      for (const [action, count] of Object.entries(actions)) {
        if (!count || count <= 0) continue;
        let remaining = count;
        // The RPC accepts at most 100 events per call; large market sales are
        // split so they still advance the task instead of being rejected.
        while (remaining > 0) {
          const batch = Math.min(100, remaining);
          try {
            const envelope = await callServer(
              'star_pass_record_action',
              { p_action: action, p_count: batch },
              false,
            );
            if (envelope) await applyServerEnvelope(envelope);
            remaining -= batch;
          } catch {
            // Keep any unsent remainder for the next flush. Offline play stays
            // responsive and a transient network error does not lose progress.
            pendingActions[action as StarPassTaskAction] =
              (pendingActions[action as StarPassTaskAction] ?? 0) + remaining;
            if (!actionFlushTimer) {
              actionFlushTimer = setTimeout(() => {
                void flushActions();
              }, 5000);
            }
            remaining = 0;
          }
        }
      }
    }
  };

  return {
    data: createStarPassData(),
    week: null,
    nextWeek: null,
    weekIsServer: false,
    now: Date.now(),
    serverOffsetMs: 0,
    status: 'idle',
    offline: false,
    busy: false,
    error: '',
    notice: '',
    userId: null,

    setServerOffset: (offsetMs) => {
      if (get().serverOffsetMs === offsetMs) return;
      set({ serverOffsetMs: offsetMs, now: nowWithOffset(offsetMs) });
    },

    setUser: (userId) => {
      if (currentUserId === userId) return;
      currentUserId = userId;
      set({ userId, status: 'idle' });
      void get().refresh();
    },

    tick: () => {
      const now = nowWithOffset(get().serverOffsetMs);
      const currentWeek = get().week;
      const serverWeekActive =
        currentWeek !== null && now >= currentWeek.startsAt && now < currentWeek.endsAt;
      let week: StarPassWeek | null;
      if (get().weekIsServer) {
        // The database owns the schedule while online. A null server week must
        // never fall back to a bundled week (that would restart old content).
        week = serverWeekActive ? currentWeek : null;
        if (!serverWeekActive && now - lastServerRefreshAt >= 60_000) {
          lastServerRefreshAt = now;
          if (!get().busy && get().status !== 'loading') void get().refresh();
        }
      } else {
        week = getStarPassWeek(now);
      }
      const nextWeek = STAR_PASS_WEEKS.find((candidate) => candidate.startsAt > now) ?? null;
      set({ now, week, nextWeek });
      const dayKey = getManilaDayKeyForStarPass(now);
      const dayChanged = get().data.taskDate !== '' && get().data.taskDate !== dayKey;
      if (
        (week?.id ?? null) !== get().data.weekId &&
        !get().busy &&
        get().status !== 'loading'
      ) {
        void get().refresh();
      } else if (dayChanged && !get().busy && get().status !== 'loading') {
        void get().refresh();
      }
    },

    refresh: async () => {
      const now = nowWithOffset(get().serverOffsetMs);
      const week = getStarPassWeek(now);
      const nextWeek = STAR_PASS_WEEKS.find((candidate) => candidate.startsAt > now) ?? null;
      set({ status: 'loading', now, week, nextWeek, weekIsServer: false, error: '' });
      const configured = isSupabaseConfigured();
      let userId = get().userId;
      if (configured) {
        try {
          const { data } = await getSupabaseClient().auth.getSession();
          userId = data.session?.user.id ?? null;
        } catch {
          userId = null;
        }
      }
      currentUserId = userId;
      if (userId && configured) {
        try {
          lastServerRefreshAt = now;
          // Push/reconcile garden progress before the server may settle the
          // previous week and return that updated save.
          await getSyncedCloudSave(userId);
          const envelope = await callServer('star_pass_get_state', {}, false);
          await applyServerEnvelope(envelope);
          set({ status: 'ready', offline: false, userId });
          return;
        } catch {
          // Fall through to the local cache so the garden remains playable
          // offline or before the migration has been deployed.
          set({ offline: true });
        }
      }
      const data = await loadLocal(userId, now);
      set({ data, status: 'ready', offline: !configured || !userId, userId });
      await persistLocal();
    },

    markWeekSeen: async () => {
      const week = get().week;
      if (!week) return;
      if (get().userId && !get().offline) {
        // Seeing the pass is a background marker, not a user-facing action;
        // do not raise the hub's busy overlay or error banner for it.
        try {
          const envelope = await callServer(
            'star_pass_mark_seen',
            { p_kind: 'week' },
            false,
          );
          await applyServerEnvelope(envelope);
        } catch {
          // Keep the local marker so the tag does not bounce again this session.
          await updateLocal((data) => ({ ...data, seenWeekId: week.id }));
        }
        return;
      }
      await updateLocal((data) => ({ ...data, seenWeekId: week.id }));
    },

    markPopupSeen: async () => {
      const week = get().week;
      if (!week) return;
      if (get().userId && !get().offline) {
        try {
          const envelope = await callServer(
            'star_pass_mark_seen',
            { p_kind: 'popup' },
            false,
          );
          await applyServerEnvelope(envelope);
        } catch {
          await updateLocal((data) => ({ ...data, popupSeenWeekId: week.id }));
        }
        return;
      }
      await updateLocal((data) => ({ ...data, popupSeenWeekId: week.id }));
    },

    buy: async (tier) => {
      const { data, week, userId, offline } = get();
      if (!week) return { ok: false, message: 'New Star Pass coming soon.' };
      if (data.tier === 'premium') {
        return { ok: false, message: 'You already own Premium Star Pass.' };
      }
      if (tier === 'star' && data.tier === 'star') {
        return { ok: false, message: 'You already own Star Pass.' };
      }
      if (userId && !offline) {
        const result = await runServerAction('star_pass_buy', { p_tier: tier });
        return result.ok ? { ...result, leveledUp: tier === 'premium' } : result;
      }
      const price =
        tier === 'star'
          ? week.normalPrice
          : data.tier === 'star'
            ? week.upgradePrice
            : week.premiumPrice;
      const state = useGameStore.getState();
      if (state.gems < price) return { ok: false, message: 'Not enough gems' };
      useGameStore.setState({ gems: state.gems - price });
      const previousLevel = data.level;
      let next: StarPassData = {
        ...data,
        tier,
      };
      next = grantPurchaseRewards(next, tier, week.id);
      if (tier === 'premium') {
        const targetLevel = Math.min(STAR_PASS_LEVEL_COUNT, next.level + 5);
        const targetPoints = Math.min(
          STAR_PASS_LEVEL_COUNT * STAR_PASS_POINTS_PER_LEVEL,
          pointsForStarPassLevel(targetLevel) + (next.points % STAR_PASS_POINTS_PER_LEVEL),
        );
        next = {
          ...next,
          ...bumpLevel(next, targetPoints),
        };
      }
      await updateLocal(() => next);
      return {
        ok: true,
        leveledUp: next.level > previousLevel,
        message: tier === 'premium' ? 'Premium Star Pass unlocked!' : 'Star Pass unlocked!',
      };
    },

    buyLevel: async () => {
      const { data, userId, offline } = get();
      if (data.level >= STAR_PASS_LEVEL_COUNT) {
        return { ok: false, message: 'The pass is already at max level.' };
      }
      if (userId && !offline) return runServerAction('star_pass_buy_level');
      const state = useGameStore.getState();
      if (state.gems < STAR_PASS_LEVEL_GEM_PRICE) {
        return { ok: false, message: 'Not enough gems' };
      }
      useGameStore.setState({ gems: state.gems - STAR_PASS_LEVEL_GEM_PRICE });
      let leveledUp = false;
      await updateLocal((current) => {
        const next = bumpLevel(current, current.points + STAR_PASS_POINTS_PER_LEVEL);
        leveledUp = next.level > current.level;
        return { ...current, ...next };
      });
      return { ok: true, leveledUp };
    },

    claim: async (level, track) => {
      const { data, userId, offline } = get();
      if (!data.weekId) return { ok: false, message: 'New Star Pass coming soon.' };
      if (level > data.level) return { ok: false, message: 'Reach this level first.' };
      if (track === 'pass' && data.tier === 'free') {
        return { ok: false, message: 'Unlock the Star Pass to claim this reward.' };
      }
      const claimed = track === 'free' ? data.claimedFree : data.claimedPass;
      if (claimed.includes(level)) return { ok: false, message: 'Already claimed.' };
      if (userId && !offline) {
        return runServerAction('star_pass_claim', { p_level: level, p_track: track });
      }
      const rewards = getStarPassReward(level, track, data.tier);
      const { tokens, frames } = applyRewardsToGame(rewards, data.weekId);
      await updateLocal((current) => ({
        ...current,
        tokens: current.tokens + tokens,
        ownedFrames: [...new Set([...current.ownedFrames, ...frames])],
        equippedFrame: current.equippedFrame ?? frames[0] ?? null,
        claimedFree:
          track === 'free' ? [...current.claimedFree, level] : current.claimedFree,
        claimedPass:
          track === 'pass' ? [...current.claimedPass, level] : current.claimedPass,
      }));
      return { ok: true };
    },

    claimAll: async () => {
      const { data, userId, offline } = get();
      if (!data.weekId) return { ok: false, message: 'New Star Pass coming soon.' };
      if (userId && !offline) return runServerAction('star_pass_claim_all');
      const { free, pass } = getClaimableStarPassLevels(
        data.level,
        data.tier,
        data.claimedFree,
        data.claimedPass,
      );
      if (free.length === 0 && pass.length === 0) {
        return { ok: false, message: 'No rewards to claim yet.' };
      }
      const rewards: StarPassReward[] = [];
      for (const level of free) rewards.push(...getStarPassReward(level, 'free', data.tier));
      for (const level of pass) rewards.push(...getStarPassReward(level, 'pass', data.tier));
      const { tokens, frames } = applyRewardsToGame(rewards, data.weekId);
      await updateLocal((current) => ({
        ...current,
        tokens: current.tokens + tokens,
        ownedFrames: [...new Set([...current.ownedFrames, ...frames])],
        equippedFrame: current.equippedFrame ?? frames[0] ?? null,
        claimedFree: [...new Set([...current.claimedFree, ...free])],
        claimedPass: [...new Set([...current.claimedPass, ...pass])],
      }));
      return { ok: true };
    },

    claimTask: async (taskKey) => {
      const { data, userId, offline } = get();
      const task = data.tasks.find((entry) => entry.key === taskKey);
      if (!task) return { ok: false, message: 'That task is no longer available.' };
      if (task.claimed) return { ok: false, message: 'Task already claimed.' };
      if (task.progress < task.target) return { ok: false, message: 'Finish the task first.' };
      if (userId && !offline) {
        return runServerAction('star_pass_claim_task', { p_task_key: taskKey });
      }
      const earned = applyStarPassPointBoost(task.points, data.tier);
      let leveledUp = false;
      await updateLocal((current) => {
        const next = bumpLevel(current, current.points + earned);
        leveledUp = next.level > current.level;
        return {
          ...current,
          ...next,
          tasks: current.tasks.map((entry) =>
            entry.key === taskKey ? { ...entry, claimed: true } : entry,
          ),
        };
      });
      return { ok: true, leveledUp, message: `+${earned} pass points` };
    },

    refreshTask: async (taskKey) => {
      const { data, userId, offline } = get();
      if (!data.weekId) return { ok: false, message: 'New Star Pass coming soon.' };
      const task = data.tasks.find((entry) => entry.key === taskKey);
      if (!task || task.kind !== 'daily') {
        return { ok: false, message: 'Only daily tasks can be refreshed.' };
      }
      if (task.claimed || task.progress >= task.target) {
        return { ok: false, message: 'Only unfinished tasks can be refreshed.' };
      }
      if (userId && !offline) {
        return runServerAction('star_pass_refresh_task', { p_task_key: taskKey });
      }
      const limit = getStarPassTaskRefreshLimit(data.tier);
      if (data.taskRefreshesUsed >= limit) {
        return { ok: false, message: 'No task refreshes left today.' };
      }
      const dayKey = getManilaDayKeyForStarPass(get().now);
      const access = getAccess();
      const currentIds = new Set(data.tasks.map((entry) => entry.defId));
      const pool = STAR_PASS_TASK_DEFS.filter(
        (def) =>
          def.kind === 'daily' &&
          !currentIds.has(def.id) &&
          (def.minLevel ?? 1) <= access.level &&
          (!def.feature ||
            (def.feature === 'fishing' && access.fishingUnlocked) ||
            (def.feature === 'farm_lot' && access.farmOwned)),
      );
      if (pool.length === 0) return { ok: false, message: 'No replacement task available.' };
      const index = Math.abs(Math.floor(Math.sin(get().now) * 10000)) % pool.length;
      const def = pool[index];
      const replacement: StarPassTaskState = {
        key: `daily:${dayKey}:${def.id}:${get().now}`,
        defId: def.id,
        kind: 'daily',
        action: def.action,
        label: def.label,
        target: def.target,
        progress: 0,
        points: task.points,
        claimed: false,
      };
      await updateLocal((current) => ({
        ...current,
        tasks: current.tasks.map((entry) => (entry.key === taskKey ? replacement : entry)),
        taskRefreshesUsed: current.taskRefreshesUsed + 1,
      }));
      return { ok: true };
    },

    buyShopItem: async (itemId) => {
      const { data, userId, offline, week } = get();
      if (!week) return { ok: false, message: 'New Star Pass coming soon.' };
      const item = STAR_PASS_SHOP_ITEMS.find((entry) => entry.id === itemId);
      if (!item) return { ok: false, message: 'That shop item is unavailable.' };
      if (userId && !offline) return runServerAction('star_pass_buy_shop', { p_item_id: itemId });
      const bought = data.shopPurchases[itemId] ?? 0;
      if (bought >= item.weeklyLimit) {
        return { ok: false, message: 'Weekly limit reached.' };
      }
      if (data.tokens < item.price) {
        return { ok: false, message: 'Not enough Star Tokens.' };
      }
      const { tokens, frames } = applyRewardsToGame(item.rewards, week.id);
      await updateLocal((current) => ({
        ...current,
        tokens: current.tokens - item.price + tokens,
        ownedFrames: [...new Set([...current.ownedFrames, ...frames])],
        shopPurchases: { ...current.shopPurchases, [itemId]: bought + 1 },
      }));
      return { ok: true };
    },

    claimGrowth: async (level) => {
      const { data, userId, offline } = get();
      const milestone = STAR_PASS_GROWTH_REWARDS.find((entry) => entry.level === level);
      if (!milestone) return { ok: false, message: 'Unknown growth reward.' };
      if (data.lifetimeLevels < level) {
        return { ok: false, message: 'Keep leveling your pass to unlock this.' };
      }
      if (data.growthClaimed.includes(level)) {
        return { ok: false, message: 'Already claimed.' };
      }
      if (userId && !offline) return runServerAction('star_pass_claim_growth', { p_level: level });
      const { tokens, frames } = applyRewardsToGame(milestone.rewards, data.weekId ?? 'w1_starbloom');
      await updateLocal((current) => ({
        ...current,
        tokens: current.tokens + tokens,
        ownedFrames: [...new Set([...current.ownedFrames, ...frames])],
        growthClaimed: [...current.growthClaimed, level],
      }));
      return { ok: true };
    },

    recordAction: (action, count = 1) => {
      if (!Number.isFinite(count) || count <= 0) return;
      const safeCount = Math.min(100, Math.floor(count));
      const { data, userId, offline } = get();
      if (!data.weekId) return;
      let changed = false;
      const tasks = data.tasks.map((task) => {
        if (task.claimed || task.action !== action || task.progress >= task.target) return task;
        changed = true;
        return { ...task, progress: Math.min(task.target, task.progress + safeCount) };
      });
      if (changed) {
        set({ data: { ...data, tasks } });
        void persistLocal();
      }
      if (userId && !offline) {
        pendingActions[action] = (pendingActions[action] ?? 0) + safeCount;
        if (!actionFlushTimer) {
          actionFlushTimer = setTimeout(() => {
            void flushActions();
          }, 1200);
        }
      }
    },

    equipFrame: async (frameId) => {
      const { userId, offline } = get();
      if (frameId && !get().data.ownedFrames.includes(frameId)) return;
      if (userId && !offline) {
        await runServerAction('star_pass_equip_frame', { p_frame_id: frameId }, false);
        return;
      }
      await updateLocal((data) => ({ ...data, equippedFrame: frameId }));
    },

    listFriends: async () => {
      const { userId, offline } = get();
      if (!userId || offline) return [];
      const { data, error } = await getSupabaseClient().rpc('list_my_friends');
      if (error || !data) return [];
      return data as { user_id: string; nickname: string }[];
    },

    gift: async (friendId, tier) => {
      const { userId, offline, week } = get();
      if (!week) return { ok: false, message: 'New Star Pass coming soon.' };
      if (!userId || offline) {
        return { ok: false, message: 'Sign in to gift a Star Pass.' };
      }
      const result = await runServerAction('star_pass_gift', {
        p_recipient_id: friendId,
        p_tier: tier,
      });
      return result.ok ? { ok: true, message: 'Gift sent to their mailbox!' } : result;
    },

    listGifts: async () => {
      const { userId, offline } = get();
      if (!userId || offline) return [];
      const { data, error } = await getSupabaseClient().rpc('star_pass_list_gifts');
      if (error || !data) return [];
      return data as StarPassGift[];
    },

    claimGift: async (giftId) => {
      const { userId, offline } = get();
      if (!userId || offline) return { ok: false, message: 'Sign in to claim gifts.' };
      return runServerAction('star_pass_claim_gift', { p_gift_id: giftId });
    },

    leaderboard: async () => {
      const { userId, offline, data, week } = get();
      if (!userId || offline) {
        return [
          {
            user_id: 'local',
            nickname: 'You',
            points: data.points,
            rank: 1,
          },
        ];
      }
      if (!week) return [];
      const { data: rows, error } = await getSupabaseClient().rpc('star_pass_leaderboard', {
        p_week_id: week.id,
      });
      if (error || !rows) return [];
      return (rows as Omit<StarPassLeaderboardRow, 'rank'>[]).map((row, index) => ({
        ...row,
        rank: index + 1,
      }));
    },

    clearMessages: () => set({ error: '', notice: '' }),
  };
});

export const useStarPassCountdown = () => {
  const now = useStarPassStore((state) => state.now);
  const week = useStarPassStore((state) => state.week);
  return formatStarPassCountdown(getStarPassTimeLeftMs(week, now));
};

export const getStarPassPointsIntoCurrentLevel = (points: number) =>
  getStarPassPointsIntoLevel(points);

export const getStarPassLevelProgress = (points: number) =>
  getStarPassPointsIntoLevel(points) / STAR_PASS_POINTS_PER_LEVEL;

export const getStarPassCurrentWeek = () => getStarPassWeek(Date.now());

export const getStarPassLevelLabel = (level: number) =>
  level >= STAR_PASS_LEVEL_COUNT ? 'MAX' : `Level ${level}`;

export const getStarPassTierLabel = (tier: StarPassTier) =>
  tier === 'premium' ? 'Premium' : tier === 'star' ? 'Star Pass' : 'Free';

export const starPassWeekForId = (id: string | null) => getStarPassWeekById(id);

export { STAR_PASS_WEEKS };
setStarPassActionListener((action, count) => {
  useStarPassStore.getState().recordAction(action, count);
});
