import { getManilaDateKey } from './seasonalTheme';

// Weekly Star Pass rules. The same constants are seeded into the Supabase
// tables so the server and client agree on prices, rewards and the schedule.

export const STAR_PASS_LEVEL_COUNT = 15;
export const STAR_PASS_POINTS_PER_LEVEL = 100;
export let STAR_PASS_LEVEL_GEM_PRICE = 150;
export const STAR_PASS_PRICE = 5000;
export const STAR_PASS_PREMIUM_PRICE = 10000;
export const STAR_PASS_UPGRADE_PRICE = 5000;
export let STAR_PASS_POINT_BOOST = 0.2;
export let STAR_PASS_PREMIUM_POINT_BOOST = 0.3;
export let STAR_PASS_STAR_REFRESHES_PER_DAY = 1;
export let STAR_PASS_PREMIUM_REFRESHES_PER_DAY = 3;
export let STAR_PASS_GIFT_CUTOFF_HOURS = 24;

export type StarPassTier = 'free' | 'star' | 'premium';
export type StarPassTrack = 'free' | 'pass';
export type StarPassWeekId = 'w1_starbloom' | 'w2_sakura' | 'w3_ocean' | 'w4_honey';

export const STAR_PASS_WEEK_IDS: readonly StarPassWeekId[] = [
  'w1_starbloom',
  'w2_sakura',
  'w3_ocean',
  'w4_honey',
];

export type StarPassWeek = {
  id: StarPassWeekId;
  name: string;
  subtitle: string;
  startsAt: number;
  endsAt: number;
  normalPrice: number;
  premiumPrice: number;
  upgradePrice: number;
};

// Manila has no DST, so these UTC instants are exact. Weeks end Sunday
// 23:59:59 PHT; endsAt is stored as the next Monday 00:00 PHT (exclusive).
const manila = (month: number, day: number) => Date.UTC(2027, month - 1, day, -8, 0, 0);

export const STAR_PASS_WEEKS: StarPassWeek[] = [
  {
    id: 'w1_starbloom',
    name: 'Starbloom',
    subtitle: 'Starlight blooms',
    startsAt: manila(1, 2),
    endsAt: manila(1, 11),
    normalPrice: STAR_PASS_PRICE,
    premiumPrice: STAR_PASS_PREMIUM_PRICE,
    upgradePrice: STAR_PASS_UPGRADE_PRICE,
  },
  {
    id: 'w2_sakura',
    name: 'Sakura',
    subtitle: 'Petal breeze',
    startsAt: manila(1, 11),
    endsAt: manila(1, 18),
    normalPrice: STAR_PASS_PRICE,
    premiumPrice: STAR_PASS_PREMIUM_PRICE,
    upgradePrice: STAR_PASS_UPGRADE_PRICE,
  },
  {
    id: 'w3_ocean',
    name: 'Ocean',
    subtitle: 'Tidal sparkle',
    startsAt: manila(1, 18),
    endsAt: manila(1, 25),
    normalPrice: STAR_PASS_PRICE,
    premiumPrice: STAR_PASS_PREMIUM_PRICE,
    upgradePrice: STAR_PASS_UPGRADE_PRICE,
  },
  {
    id: 'w4_honey',
    name: 'Honey',
    subtitle: 'Golden sweetness',
    startsAt: manila(1, 25),
    endsAt: manila(2, 1),
    normalPrice: STAR_PASS_PRICE,
    premiumPrice: STAR_PASS_PREMIUM_PRICE,
    upgradePrice: STAR_PASS_UPGRADE_PRICE,
  },
];

export const getStarPassWeek = (now: number): StarPassWeek | null =>
  STAR_PASS_WEEKS.find((week) => now >= week.startsAt && now < week.endsAt) ?? null;

export const getNextStarPassWeek = (now: number): StarPassWeek | null =>
  STAR_PASS_WEEKS.find((week) => week.startsAt > now) ?? null;

export const getStarPassWeekById = (id: string | null | undefined) =>
  STAR_PASS_WEEKS.find((week) => week.id === id) ?? null;

export const getStarPassTimeLeftMs = (week: StarPassWeek | null, now: number) =>
  week ? Math.max(0, week.endsAt - now) : 0;

export const formatStarPassCountdown = (ms: number) => {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

export type StarPassReward =
  | {
      kind:
        | 'coins'
        | 'gems'
        | 'star_tokens'
        | 'carrot_seeds'
        | 'basic_fertilizer'
        | 'super_fertilizer';
      amount: number;
    }
  | { kind: 'outfit'; outfitTier: 'normal' | 'deluxe'; slot: 'head' | 'dress' }
  | { kind: 'decor' }
  | { kind: 'frame' };

const currency = (kind: Extract<StarPassReward, { amount: number }>['kind'], amount: number) =>
  ({ kind, amount }) as StarPassReward;

const FREE_REWARDS: StarPassReward[][] = [

  [currency('coins', 200)],
  [currency('carrot_seeds', 2)],
  [currency('coins', 500)],
  [currency('basic_fertilizer', 1)],
  [currency('gems', 10)],
  [currency('coins', 300)],
  [currency('star_tokens', 10)],
  [currency('carrot_seeds', 3)],
  [currency('coins', 500)],
  [currency('star_tokens', 20)],
  [currency('basic_fertilizer', 2)],
  [currency('gems', 15)],
  [currency('coins', 800)],
  [currency('star_tokens', 20)],
  [currency('coins', 2000)],
];

const PASS_REWARDS: StarPassReward[][] = [
  [{ kind: 'outfit', outfitTier: 'normal', slot: 'head' }],
  [currency('coins', 500)],
  [currency('basic_fertilizer', 3)],
  [currency('star_tokens', 30)],
  [currency('gems', 50)],
  [currency('coins', 1000)],
  [currency('basic_fertilizer', 3)],
  [currency('star_tokens', 30)],
  [currency('coins', 1000)],
  [currency('gems', 100)],
  [currency('coins', 1000)],
  [currency('star_tokens', 40)],
  [currency('coins', 2000)],
  [currency('super_fertilizer', 1)],
  [
    { kind: 'outfit', outfitTier: 'normal', slot: 'dress' },
    { kind: 'gems', amount: 200 },
    { kind: 'star_tokens', amount: 50 },
  ],
];

const emptyRewardLevels = (): StarPassReward[][] =>
  Array.from({ length: STAR_PASS_LEVEL_COUNT }, () => []);

const PREMIUM_PASS_REWARDS: StarPassReward[][] = emptyRewardLevels();
PREMIUM_PASS_REWARDS[0] = [{ kind: 'outfit', outfitTier: 'deluxe', slot: 'head' }];
PREMIUM_PASS_REWARDS[9] = [{ kind: 'decor' }];
PREMIUM_PASS_REWARDS[14] = [
  { kind: 'outfit', outfitTier: 'deluxe', slot: 'dress' },
  { kind: 'frame' },
];

export const getStarPassReward = (
  level: number,
  track: StarPassTrack,
  tier: StarPassTier,
): StarPassReward[] => {
  if (level < 1 || level > STAR_PASS_LEVEL_COUNT) return [];
  if (track === 'free') return [...FREE_REWARDS[level - 1]];
  if (tier === 'free') return [];
  return [
    ...PASS_REWARDS[level - 1],
    ...(tier === 'premium' ? PREMIUM_PASS_REWARDS[level - 1] : []),
  ];
};

// Tier benefits granted at purchase/upgrade time, outside the level track.
let STAR_PASS_TIER_REWARDS: Record<'star' | 'premium', StarPassReward[]> = {
  star: [{ kind: 'outfit', outfitTier: 'normal', slot: 'head' }],
  premium: [
    { kind: 'outfit', outfitTier: 'normal', slot: 'head' },
    { kind: 'outfit', outfitTier: 'deluxe', slot: 'head' },
  ],
};

export const getStarPassPurchaseRewards = (tier: StarPassTier): StarPassReward[] =>
  tier === 'free' ? [] : [...STAR_PASS_TIER_REWARDS[tier]];

export const getStarPassPointsBoost = (tier: StarPassTier) =>
  tier === 'premium'
    ? STAR_PASS_PREMIUM_POINT_BOOST
    : tier === 'star'
      ? STAR_PASS_POINT_BOOST
      : 0;

export const applyStarPassPointBoost = (basePoints: number, tier: StarPassTier) =>
  Math.max(0, Math.floor(basePoints * (1 + getStarPassPointsBoost(tier))));

export const levelForStarPassPoints = (points: number) =>
  Math.max(0, Math.min(STAR_PASS_LEVEL_COUNT, Math.floor(points / STAR_PASS_POINTS_PER_LEVEL)));

export const pointsForStarPassLevel = (level: number) =>
  Math.max(0, Math.min(STAR_PASS_LEVEL_COUNT, level)) * STAR_PASS_POINTS_PER_LEVEL;

export const getStarPassPointsIntoLevel = (points: number) =>
  points >= STAR_PASS_LEVEL_COUNT * STAR_PASS_POINTS_PER_LEVEL
    ? STAR_PASS_POINTS_PER_LEVEL
    : points % STAR_PASS_POINTS_PER_LEVEL;

export type StarPassShopItemId =
  | 'super_fertilizer'
  | 'carrot_seeds'
  | 'coins'
  | 'gems'
  | 'decor'
  | 'fertilizer';

export type StarPassShopItem = {
  id: StarPassShopItemId;
  label: string;
  price: number;
  weeklyLimit: number;
  rewards: StarPassReward[];
};

export const STAR_PASS_SHOP_ITEMS: StarPassShopItem[] = [
  {
    id: 'super_fertilizer',
    label: 'Super fertilizer',
    price: 30,
    weeklyLimit: 3,
    rewards: [currency('super_fertilizer', 1)],
  },
  {
    id: 'carrot_seeds',
    label: '5 carrot seeds',
    price: 10,
    weeklyLimit: 10,
    rewards: [currency('carrot_seeds', 5)],
  },
  {
    id: 'coins',
    label: '1,000 coins',
    price: 40,
    weeklyLimit: 5,
    rewards: [currency('coins', 1000)],
  },
  {
    id: 'gems',
    label: '50 gems',
    price: 80,
    weeklyLimit: 2,
    rewards: [currency('gems', 50)],
  },
  {
    id: 'decor',
    label: "This week's garden decor",
    price: 250,
    weeklyLimit: 1,
    rewards: [{ kind: 'decor' }],
  },
  {
    id: 'fertilizer',
    label: '5 basic fertilizer',
    price: 25,
    weeklyLimit: 5,
    rewards: [currency('basic_fertilizer', 5)],
  },
];

export const STAR_PASS_GROWTH_REWARDS: {
  level: number;
  rewards: StarPassReward[];
}[] = [
  { level: 15, rewards: [currency('coins', 2000)] },
  { level: 30, rewards: [currency('gems', 100)] },
  { level: 60, rewards: [currency('super_fertilizer', 5)] },
  { level: 100, rewards: [currency('gems', 500)] },
];

export type StarPassTaskKind = 'daily' | 'weekly';
export type StarPassTaskAction =
  | 'water'
  | 'harvest'
  | 'plant'
  | 'care'
  | 'fertilize'
  | 'fish'
  | 'sell'
  | 'animal'
  | 'farm_water'
  | 'farm_harvest';

export type StarPassTaskFeature = 'fishing' | 'farm_lot';

export type StarPassTaskDef = {
  id: string;
  kind: StarPassTaskKind;
  action: StarPassTaskAction;
  target: number;
  label: string;
  minLevel?: number;
  feature?: StarPassTaskFeature;
};

export const STAR_PASS_TASK_DEFS: StarPassTaskDef[] = [
  { id: 'daily_water', kind: 'daily', action: 'water', target: 5, label: 'Water 5 crops' },
  { id: 'daily_harvest', kind: 'daily', action: 'harvest', target: 4, label: 'Harvest 4 crops' },
  { id: 'daily_plant', kind: 'daily', action: 'plant', target: 4, label: 'Plant 4 seeds' },
  { id: 'daily_care', kind: 'daily', action: 'care', target: 3, label: 'Care for Cappy 3 times' },
  { id: 'daily_fertilize', kind: 'daily', action: 'fertilize', target: 2, label: 'Fertilize 2 crops', minLevel: 2 },
  { id: 'daily_fish', kind: 'daily', action: 'fish', target: 2, label: 'Catch 2 fish', feature: 'fishing' },
  { id: 'daily_market', kind: 'daily', action: 'sell', target: 3, label: 'Sell 3 crops at the market' },
  { id: 'daily_animal', kind: 'daily', action: 'animal', target: 1, label: 'Complete an animal request' },
  { id: 'daily_farm_water', kind: 'daily', action: 'farm_water', target: 4, label: 'Water 4 farm crops', feature: 'farm_lot' },
  { id: 'weekly_water', kind: 'weekly', action: 'water', target: 30, label: 'Water 30 crops' },
  { id: 'weekly_harvest', kind: 'weekly', action: 'harvest', target: 25, label: 'Harvest 25 crops' },
  { id: 'weekly_plant', kind: 'weekly', action: 'plant', target: 25, label: 'Plant 25 seeds' },
  { id: 'weekly_fish', kind: 'weekly', action: 'fish', target: 10, label: 'Catch 10 fish', feature: 'fishing' },
  { id: 'weekly_market', kind: 'weekly', action: 'sell', target: 20, label: 'Sell 20 crops' },
  { id: 'weekly_care', kind: 'weekly', action: 'care', target: 12, label: 'Care for Cappy 12 times' },
  { id: 'weekly_farm_harvest', kind: 'weekly', action: 'farm_harvest', target: 15, label: 'Harvest 15 farm crops', feature: 'farm_lot' },
  { id: 'weekly_animal', kind: 'weekly', action: 'animal', target: 4, label: 'Complete 4 animal requests' },
];

export type StarPassTaskState = {
  key: string;
  defId: string;
  kind: StarPassTaskKind;
  action: StarPassTaskAction;
  label: string;
  target: number;
  progress: number;
  points: number;
  claimed: boolean;
};

export const getStarPassTaskDef = (id: string) =>
  STAR_PASS_TASK_DEFS.find((def) => def.id === id) ?? null;

const hashString = (value: string) => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const seededShuffle = <T,>(items: readonly T[], seed: string): T[] => {
  const result = [...items];
  let state = hashString(seed) || 1;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
};

export type StarPassFeatureAccess = {
  level: number;
  fishingUnlocked: boolean;
  farmOwned: boolean;
};

export const isStarPassTaskEligible = (
  def: StarPassTaskDef,
  access: StarPassFeatureAccess,
) => {
  if (def.minLevel !== undefined && access.level < def.minLevel) return false;
  if (def.feature === 'fishing' && !access.fishingUnlocked) return false;
  if (def.feature === 'farm_lot' && !access.farmOwned) return false;
  return true;
};

export const buildStarPassTasks = (
  kind: StarPassTaskKind,
  seed: string,
  access: StarPassFeatureAccess,
): StarPassTaskState[] => {
  const eligible = STAR_PASS_TASK_DEFS.filter(
    (def) => def.kind === kind && isStarPassTaskEligible(def, access),
  );
  // The pools are intentionally small; if future content locks most tasks,
  // fall back to the always-available tasks so a full set is still offered.
  const fallback = STAR_PASS_TASK_DEFS.filter(
    (def) => def.kind === kind && (def.minLevel ?? 1) <= access.level && !def.feature,
  );
  const pool = eligible.length >= 3 ? eligible : fallback;
  const chosen = seededShuffle(pool, seed).slice(0, 3);
  return chosen.map((def, index) => ({
    key: `${kind}:${seed}:${def.id}`,
    defId: def.id,
    kind,
    action: def.action,
    label: def.label,
    target: def.target,
    progress: 0,
    points: kind === 'weekly' ? 300 : index === 0 ? 40 : 30,
    claimed: false,
  }));
};

export const getStarPassTaskRefreshLimit = (tier: StarPassTier) =>
  tier === 'premium'
    ? STAR_PASS_PREMIUM_REFRESHES_PER_DAY
    : tier === 'star'
      ? STAR_PASS_STAR_REFRESHES_PER_DAY
      : 0;

export const getStarPassGiftCutoffMs = () =>
  Math.max(0, STAR_PASS_GIFT_CUTOFF_HOURS) * 60 * 60 * 1000;

export const STAR_PASS_OUTFIT_NAMES: Record<
  StarPassWeekId,
  { normal: string; deluxe: string }
> = {
  w1_starbloom: { normal: 'Starbloom Dress', deluxe: 'Starbloom Radiance' },
  w2_sakura: { normal: 'Sakura Kimono', deluxe: 'Sakura Blossom' },
  w3_ocean: { normal: 'Ocean Breeze', deluxe: 'Ocean Tide' },
  w4_honey: { normal: 'Honey Meadow', deluxe: 'Honey Royale' },
};

export const getStarPassItemId = (
  weekId: string,
  outfitTier: 'normal' | 'deluxe',
  slot: 'head' | 'dress',
) => `starpass_${weekId}_${outfitTier}_${slot}`;

export const getStarPassDecorId = (weekId: string) => `starpass_${weekId}_decor`;

export const getStarPassFrameId = (weekId: string) => `starpass_${weekId}_frame`;

export const getStarPassRewardLabel = (reward: StarPassReward, weekId: string) => {
  switch (reward.kind) {
    case 'coins':
      return `${reward.amount.toLocaleString()} coins`;
    case 'gems':
      return `${reward.amount.toLocaleString()} gems`;
    case 'star_tokens':
      return `${reward.amount.toLocaleString()} Star Tokens`;
    case 'carrot_seeds':
      return `${reward.amount} carrot seed${reward.amount === 1 ? '' : 's'}`;
    case 'basic_fertilizer':
      return `${reward.amount} basic fertilizer`;
    case 'super_fertilizer':
      return `${reward.amount} super fertilizer`;
    case 'outfit': {
      const names = STAR_PASS_OUTFIT_NAMES[weekId as StarPassWeekId];
      const label = names?.[reward.outfitTier] ?? 'Star Pass outfit';
      return `${label} ${reward.slot === 'head' ? 'headpiece' : 'dress'}`;
    }
    case 'decor':
      return 'Garden decor';
    case 'frame':
      return 'Profile frame';
  }
};

export const getStarPassRewardIcon = (
  reward: StarPassReward,
  weekId: string,
): { kind: 'asset'; id: string } | { kind: 'item'; id: string } => {
  switch (reward.kind) {
    case 'coins':
      return { kind: 'item', id: 'coin' };
    case 'gems':
      return { kind: 'item', id: 'gem' };
    case 'star_tokens':
      return { kind: 'asset', id: 'star_token' };
    case 'carrot_seeds':
      return { kind: 'item', id: 'carrot' };
    case 'basic_fertilizer':
    case 'super_fertilizer':
      return { kind: 'asset', id: 'fertilizer' };
    case 'outfit':
      return {
        kind: 'asset',
        id: `${weekId}_${reward.outfitTier}_${reward.slot}`,
      };
    case 'decor':
      return { kind: 'asset', id: `${weekId}_decor` };
    case 'frame':
      return { kind: 'asset', id: `${weekId}_frame` };
  }
};

export type StarPassData = {
  version: 1;
  weekId: StarPassWeekId | null;
  points: number;
  level: number;
  tier: StarPassTier;
  claimedFree: number[];
  claimedPass: number[];
  tasks: StarPassTaskState[];
  taskDate: string;
  taskRefreshesUsed: number;
  tokens: number;
  lifetimeLevels: number;
  growthClaimed: number[];
  ownedFrames: string[];
  equippedFrame: string | null;
  shopPurchases: Record<string, number>;
  seenWeekId: string | null;
  popupSeenWeekId: string | null;
  lastSettledWeekId: string | null;
};

export const createStarPassData = (): StarPassData => ({
  version: 1,
  weekId: null,
  points: 0,
  level: 0,
  tier: 'free',
  claimedFree: [],
  claimedPass: [],
  tasks: [],
  taskDate: '',
  taskRefreshesUsed: 0,
  tokens: 0,
  lifetimeLevels: 0,
  growthClaimed: [],
  ownedFrames: [],
  equippedFrame: null,
  shopPurchases: {},
  seenWeekId: null,
  popupSeenWeekId: null,
  lastSettledWeekId: null,
});

export const sanitizeStarPassData = (value: unknown): StarPassData => {
  const fallback = createStarPassData();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
  const record = value as Partial<StarPassData>;
  const week = getStarPassWeekById(record.weekId ?? null);
  const ints = (input: unknown, max: number) =>
    Array.isArray(input)
      ? [
          ...new Set(
            input.filter(
              (entry): entry is number =>
                typeof entry === 'number' &&
                Number.isInteger(entry) &&
                entry >= 0 &&
                entry <= max,
            ),
          ),
        ]
      : [];
  const tier: StarPassTier =
    record.tier === 'star' || record.tier === 'premium' ? record.tier : 'free';
  return {
    ...fallback,
    weekId: week?.id ?? null,
    points:
      typeof record.points === 'number' && Number.isSafeInteger(record.points) && record.points >= 0
        ? Math.min(record.points, STAR_PASS_LEVEL_COUNT * STAR_PASS_POINTS_PER_LEVEL)
        : 0,
    level:
      typeof record.level === 'number' && Number.isSafeInteger(record.level) && record.level >= 0
        ? Math.min(record.level, STAR_PASS_LEVEL_COUNT)
        : 0,
    tier,
    claimedFree: ints(record.claimedFree, STAR_PASS_LEVEL_COUNT),
    claimedPass: ints(record.claimedPass, STAR_PASS_LEVEL_COUNT),
    tasks: Array.isArray(record.tasks) ? record.tasks : [],
    taskDate: typeof record.taskDate === 'string' ? record.taskDate : '',
    taskRefreshesUsed:
      typeof record.taskRefreshesUsed === 'number' && record.taskRefreshesUsed >= 0
        ? Math.floor(record.taskRefreshesUsed)
        : 0,
    tokens:
      typeof record.tokens === 'number' && Number.isSafeInteger(record.tokens) && record.tokens >= 0
        ? record.tokens
        : 0,
    lifetimeLevels:
      typeof record.lifetimeLevels === 'number' &&
      Number.isSafeInteger(record.lifetimeLevels) &&
      record.lifetimeLevels >= 0
        ? record.lifetimeLevels
        : 0,
    growthClaimed: ints(record.growthClaimed, 1000),
    ownedFrames: Array.isArray(record.ownedFrames)
      ? record.ownedFrames.filter((entry): entry is string => typeof entry === 'string')
      : [],
    equippedFrame: typeof record.equippedFrame === 'string' ? record.equippedFrame : null,
    shopPurchases:
      record.shopPurchases && typeof record.shopPurchases === 'object'
        ? Object.fromEntries(
            Object.entries(record.shopPurchases).filter(
              ([, amount]) => typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0,
            ),
          )
        : {},
    seenWeekId: typeof record.seenWeekId === 'string' ? record.seenWeekId : null,
    popupSeenWeekId:
      typeof record.popupSeenWeekId === 'string' ? record.popupSeenWeekId : null,
    lastSettledWeekId:
      typeof record.lastSettledWeekId === 'string' ? record.lastSettledWeekId : null,
  };
};

export const getClaimableStarPassLevels = (
  level: number,
  tier: StarPassTier,
  claimedFree: readonly number[],
  claimedPass: readonly number[],
) => {
  const free: number[] = [];
  const pass: number[] = [];
  for (let current = 1; current <= Math.min(level, STAR_PASS_LEVEL_COUNT); current += 1) {
    if (!claimedFree.includes(current)) free.push(current);
    if (tier !== 'free' && !claimedPass.includes(current)) pass.push(current);
  }
  return { free, pass };
};

export const hasClaimableStarPassRewards = (
  level: number,
  tier: StarPassTier,
  claimedFree: readonly number[],
  claimedPass: readonly number[],
) => {
  const { free, pass } = getClaimableStarPassLevels(level, tier, claimedFree, claimedPass);
  return free.length > 0 || pass.length > 0;
};

export const getManilaDayKeyForStarPass = (now: number) => getManilaDateKey(now);
export const getStarPassPriceLabel = (
  tier: 'star' | 'premium',
  owned: StarPassTier,
) => {
  if (tier === 'star') return `${STAR_PASS_PRICE.toLocaleString()} gems`;
  if (owned === 'star') return `${STAR_PASS_UPGRADE_PRICE.toLocaleString()} gems`;
  return `${STAR_PASS_PREMIUM_PRICE.toLocaleString()} gems`;
};

const STAR_PASS_AMOUNT_KINDS = [
  'coins',
  'gems',
  'star_tokens',
  'carrot_seeds',
  'basic_fertilizer',
  'super_fertilizer',
] as const;

const STAR_PASS_SHOP_IDS: readonly StarPassShopItemId[] = [
  'super_fertilizer',
  'carrot_seeds',
  'coins',
  'gems',
  'decor',
  'fertilizer',
];

const isCatalogRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const catalogInteger = (value: unknown, min: number, max?: number) =>
  typeof value === 'number' &&
  Number.isSafeInteger(value) &&
  value >= min &&
  (max === undefined || value <= max)
    ? value
    : null;

const parseCatalogReward = (value: unknown): StarPassReward | null => {
  if (!isCatalogRecord(value) || typeof value.kind !== 'string') return null;
  const kind = value.kind;
  if ((STAR_PASS_AMOUNT_KINDS as readonly string[]).includes(kind)) {
    const amount = catalogInteger(value.amount, 0);
    if (amount === null) return null;
    return { kind: kind as (typeof STAR_PASS_AMOUNT_KINDS)[number], amount };
  }
  if (kind === 'outfit') {
    if (
      (value.outfit_tier !== 'normal' && value.outfit_tier !== 'deluxe') ||
      (value.outfit_slot !== 'head' && value.outfit_slot !== 'dress')
    ) {
      return null;
    }
    return { kind, outfitTier: value.outfit_tier, slot: value.outfit_slot };
  }
  if (kind === 'decor' || kind === 'frame') return { kind };
  return null;
};

const parseCatalogRewardList = (value: unknown): StarPassReward[] =>
  Array.isArray(value)
    ? value
        .map(parseCatalogReward)
        .filter((reward): reward is StarPassReward => reward !== null)
    : [];

const parseCatalogDate = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
};

// The server is the source of truth for catalog values. The bundled tables are
// a typed offline fallback; a successful state load replaces them with the
// rows currently configured in Supabase.
export const applyStarPassCatalog = (value: unknown): boolean => {
  if (!isCatalogRecord(value)) return false;
  let applied = false;

  if (isCatalogRecord(value.settings)) {
    const settings = value.settings;
    const levelPrice = catalogInteger(settings.level_gem_price, 0);
    const giftCutoffHours = catalogInteger(settings.gift_cutoff_hours, 0);
    const starRefreshes = catalogInteger(settings.star_refreshes_per_day, 0);
    const premiumRefreshes = catalogInteger(settings.premium_refreshes_per_day, 0);
    const starBoost = catalogInteger(settings.star_point_boost_percent, 0, 1000);
    const premiumBoost = catalogInteger(settings.premium_point_boost_percent, 0, 1000);
    if (levelPrice !== null) STAR_PASS_LEVEL_GEM_PRICE = levelPrice;
    if (giftCutoffHours !== null) STAR_PASS_GIFT_CUTOFF_HOURS = giftCutoffHours;
    if (starRefreshes !== null) STAR_PASS_STAR_REFRESHES_PER_DAY = starRefreshes;
    if (premiumRefreshes !== null) {
      STAR_PASS_PREMIUM_REFRESHES_PER_DAY = premiumRefreshes;
    }
    if (starBoost !== null) STAR_PASS_POINT_BOOST = starBoost / 100;
    if (premiumBoost !== null) STAR_PASS_PREMIUM_POINT_BOOST = premiumBoost / 100;
    applied = true;
  }

  if (Array.isArray(value.weeks)) {
    const weeks = value.weeks.flatMap((entry) => {
      if (!isCatalogRecord(entry) || typeof entry.id !== 'string') return [];
      if (!STAR_PASS_WEEK_IDS.includes(entry.id as StarPassWeekId)) return [];
      const startsAt = parseCatalogDate(entry.starts_at);
      const endsAt = parseCatalogDate(entry.ends_at);
      const normalPrice = catalogInteger(entry.normal_price, 0);
      const premiumPrice = catalogInteger(entry.premium_price, 0);
      const upgradePrice = catalogInteger(entry.upgrade_price, 0);
      if (
        startsAt === null ||
        endsAt === null ||
        endsAt <= startsAt ||
        normalPrice === null ||
        premiumPrice === null ||
        upgradePrice === null
      ) {
        return [];
      }
      const fallback = getStarPassWeekById(entry.id);
      return [
        {
          id: entry.id as StarPassWeekId,
          name:
            typeof entry.name === 'string' && entry.name.length > 0
              ? entry.name
              : (fallback?.name ?? entry.id),
          subtitle:
            typeof entry.subtitle === 'string' ? entry.subtitle : (fallback?.subtitle ?? ''),
          startsAt,
          endsAt,
          normalPrice,
          premiumPrice,
          upgradePrice,
        },
      ];
    });
    if (weeks.length > 0) {
      weeks.sort((a, b) => a.startsAt - b.startsAt);
      STAR_PASS_WEEKS.splice(0, STAR_PASS_WEEKS.length, ...weeks);
      applied = true;
    }
  }

  if (Array.isArray(value.rewards)) {
    const free = emptyRewardLevels();
    const pass = emptyRewardLevels();
    const premium = emptyRewardLevels();
    const sorted: Record<'free' | 'pass' | 'premium', { sort: number; reward: StarPassReward }[][]> = {
      free: emptyRewardLevels().map(() => []),
      pass: emptyRewardLevels().map(() => []),
      premium: emptyRewardLevels().map(() => []),
    };
    let count = 0;
    for (const entry of value.rewards) {
      if (!isCatalogRecord(entry)) continue;
      const level = catalogInteger(entry.level, 1, STAR_PASS_LEVEL_COUNT);
      const sort = catalogInteger(entry.sort_order, 0) ?? 0;
      if (level === null || (entry.track !== 'free' && entry.track !== 'pass')) continue;
      const reward = parseCatalogReward(entry);
      if (!reward) continue;
      const premiumOnly = entry.requires_tier === 'premium';
      const bucket = entry.track === 'free' ? 'free' : premiumOnly ? 'premium' : 'pass';
      sorted[bucket][level - 1].push({ sort, reward });
      count += 1;
    }
    if (count > 0) {
      for (const bucket of ['free', 'pass', 'premium'] as const) {
        const target = bucket === 'free' ? free : bucket === 'pass' ? pass : premium;
        for (let level = 0; level < STAR_PASS_LEVEL_COUNT; level += 1) {
          target[level] = sorted[bucket][level]
            .sort((a, b) => a.sort - b.sort)
            .map((entry) => entry.reward);
        }
      }
      FREE_REWARDS.splice(0, STAR_PASS_LEVEL_COUNT, ...free);
      PASS_REWARDS.splice(0, STAR_PASS_LEVEL_COUNT, ...pass);
      for (let level = 0; level < STAR_PASS_LEVEL_COUNT; level += 1) {
        PREMIUM_PASS_REWARDS[level] = premium[level];
      }
      applied = true;
    }
  }

  if (Array.isArray(value.tier_rewards)) {
    const tiers: Record<'star' | 'premium', { sort: number; reward: StarPassReward }[]> = {
      star: [],
      premium: [],
    };
    for (const entry of value.tier_rewards) {
      if (!isCatalogRecord(entry) || (entry.tier !== 'star' && entry.tier !== 'premium')) {
        continue;
      }
      const reward = parseCatalogReward(entry);
      if (!reward) continue;
      tiers[entry.tier].push({ sort: catalogInteger(entry.sort_order, 0) ?? 0, reward });
    }
    if (tiers.star.length > 0 || tiers.premium.length > 0) {
      STAR_PASS_TIER_REWARDS = {
        star: tiers.star.sort((a, b) => a.sort - b.sort).map((entry) => entry.reward),
        premium: tiers.premium.sort((a, b) => a.sort - b.sort).map((entry) => entry.reward),
      };
      applied = true;
    }
  }

  if (Array.isArray(value.task_defs)) {
    const actions: readonly StarPassTaskAction[] = [
      'water',
      'harvest',
      'plant',
      'care',
      'fertilize',
      'fish',
      'sell',
      'animal',
      'farm_water',
      'farm_harvest',
    ];
    const defs = value.task_defs.flatMap((entry) => {
      if (!isCatalogRecord(entry) || typeof entry.id !== 'string' || !entry.id) return [];
      if (entry.kind !== 'daily' && entry.kind !== 'weekly') return [];
      if (typeof entry.action !== 'string' || !actions.includes(entry.action as StarPassTaskAction)) {
        return [];
      }
      const target = catalogInteger(entry.target, 1);
      if (target === null || typeof entry.label !== 'string' || !entry.label) return [];
      return [
        {
          id: entry.id,
          kind: entry.kind,
          action: entry.action as StarPassTaskAction,
          target,
          label: entry.label,
          minLevel: catalogInteger(entry.min_level, 1) ?? 1,
          feature:
            entry.feature === 'fishing' || entry.feature === 'farm_lot'
              ? entry.feature
              : undefined,
        } satisfies StarPassTaskDef,
      ];
    });
    if (defs.length > 0) {
      STAR_PASS_TASK_DEFS.splice(0, STAR_PASS_TASK_DEFS.length, ...defs);
      applied = true;
    }
  }

  if (Array.isArray(value.shop_items)) {
    const items = value.shop_items.flatMap((entry) => {
      if (!isCatalogRecord(entry) || typeof entry.id !== 'string') return [];
      if (!STAR_PASS_SHOP_IDS.includes(entry.id as StarPassShopItemId)) return [];
      const price = catalogInteger(entry.price, 0);
      const weeklyLimit = catalogInteger(entry.weekly_limit, 1);
      const reward = parseCatalogReward(entry.reward);
      if (
        price === null ||
        weeklyLimit === null ||
        !reward ||
        typeof entry.label !== 'string' ||
        !entry.label
      ) {
        return [];
      }
      return [
        {
          id: entry.id as StarPassShopItemId,
          label: entry.label,
          price,
          weeklyLimit,
          rewards: [reward],
        } satisfies StarPassShopItem,
      ];
    });
    if (items.length > 0) {
      STAR_PASS_SHOP_ITEMS.splice(0, STAR_PASS_SHOP_ITEMS.length, ...items);
      applied = true;
    }
  }

  if (Array.isArray(value.growth_rewards)) {
    const milestones = value.growth_rewards.flatMap((entry) => {
      if (!isCatalogRecord(entry)) return [];
      const level = catalogInteger(entry.level, 1);
      const rewards = parseCatalogRewardList(entry.rewards);
      if (level === null || rewards.length === 0) return [];
      return [{ level, rewards }];
    });
    if (milestones.length > 0) {
      milestones.sort((a, b) => a.level - b.level);
      STAR_PASS_GROWTH_REWARDS.splice(0, STAR_PASS_GROWTH_REWARDS.length, ...milestones);
      applied = true;
    }
  }

  return applied;
};
