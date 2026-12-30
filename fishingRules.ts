import { getManilaDateKey } from './seasonalTheme';

export type FishingRodId = 'bamboo' | 'sturdy' | 'golden' | 'legendary';

export type FishingSpeciesId =
  | 'minnow'
  | 'tilapia'
  | 'goldfish'
  | 'catfish'
  | 'koi'
  | 'puffer'
  | 'rainbow_trout'
  | 'golden_fish';

export type FishingJunkId = 'old_boot' | 'seaweed' | 'treasure_chest';

export type FishingCatchId = FishingSpeciesId | FishingJunkId;

export type FishingCatchRecord = {
  id: FishingCatchId;
  sizeCm: number;
  caughtAt: number;
};

export type FishingPendingCatch = {
  id: FishingCatchId;
  sizeCm: number;
};

export type FishingRequestAnimalId = 'bunny' | 'duck';

export type FishingRequest = {
  species: FishingSpeciesId;
  quantity: number;
  rewardCoins: number;
};

export type FishingRequestState = {
  dateKey: string;
  byAnimal: Record<FishingRequestAnimalId, FishingRequest | null>;
};

export type FishingProgressState = {
  ownedRods: FishingRodId[];
  equippedRod: FishingRodId;
  castsDate: string;
  castsToday: number;
  inventory: FishingCatchRecord[];
  biggestBySpecies: Partial<Record<FishingSpeciesId, number>>;
  discoveredSpecies: FishingSpeciesId[];
  fishingRequests: FishingRequestState;
};

export const FISHING_ROD_ORDER: readonly FishingRodId[] = [
  'bamboo',
  'sturdy',
  'golden',
  'legendary',
];

export const FISHING_SPECIES_ORDER: readonly FishingSpeciesId[] = [
  'minnow',
  'tilapia',
  'goldfish',
  'catfish',
  'koi',
  'puffer',
  'rainbow_trout',
  'golden_fish',
];

export const FISHING_JUNK_ORDER: readonly FishingJunkId[] = [
  'old_boot',
  'seaweed',
  'treasure_chest',
];

export const FISHING_CATCH_ORDER: readonly FishingCatchId[] = [
  ...FISHING_SPECIES_ORDER,
  ...FISHING_JUNK_ORDER,
];

export const MAX_DAILY_FISHING_CASTS = 20;
export const FISHING_REEL_HITS_REQUIRED = 3;
export const FISHING_REEL_MISSES_ALLOWED = 2;

type RodDefinition = {
  label: string;
  price: number;
  odds: Record<FishingCatchId, number>;
};

const odds = (values: readonly number[]): Record<FishingCatchId, number> =>
  Object.fromEntries(
    FISHING_CATCH_ORDER.map((id, index) => [id, values[index] ?? 0]),
  ) as Record<FishingCatchId, number>;

export const FISHING_RODS: Record<FishingRodId, RodDefinition> = {
  bamboo: {
    label: 'Bamboo Rod',
    price: 0,
    odds: odds([25, 20, 14, 10, 7, 6, 4, 1, 6, 6, 1]),
  },
  sturdy: {
    label: 'Sturdy Rod',
    price: 1500,
    odds: odds([21, 18, 15, 11, 10, 8, 6, 2, 4, 4, 1]),
  },
  golden: {
    label: 'Golden Rod',
    price: 4000,
    odds: odds([16, 15, 15, 12, 13, 11, 9, 4, 2, 2, 1]),
  },
  legendary: {
    label: 'Legendary Rod',
    price: 10000,
    odds: odds([11, 11, 14, 12, 16, 14, 12, 7, 1, 1, 1]),
  },
};

type CatchDefinition = {
  label: string;
  sellPrice: number;
  stars: number;
  minSizeCm: number;
  maxSizeCm: number;
  kind: 'fish' | 'junk';
};

export const FISHING_CATCHES: Record<FishingCatchId, CatchDefinition> = {
  minnow: { label: 'Minnow', sellPrice: 5, stars: 1, minSizeCm: 5, maxSizeCm: 12, kind: 'fish' },
  tilapia: { label: 'Tilapia', sellPrice: 10, stars: 1, minSizeCm: 12, maxSizeCm: 25, kind: 'fish' },
  goldfish: { label: 'Goldfish', sellPrice: 20, stars: 2, minSizeCm: 8, maxSizeCm: 18, kind: 'fish' },
  catfish: { label: 'Catfish', sellPrice: 30, stars: 2, minSizeCm: 20, maxSizeCm: 45, kind: 'fish' },
  koi: { label: 'Koi', sellPrice: 60, stars: 3, minSizeCm: 20, maxSizeCm: 50, kind: 'fish' },
  puffer: { label: 'Pufferfish', sellPrice: 80, stars: 3, minSizeCm: 12, maxSizeCm: 25, kind: 'fish' },
  rainbow_trout: { label: 'Rainbow Trout', sellPrice: 120, stars: 4, minSizeCm: 25, maxSizeCm: 60, kind: 'fish' },
  golden_fish: { label: 'Golden Fish', sellPrice: 500, stars: 5, minSizeCm: 15, maxSizeCm: 30, kind: 'fish' },
  old_boot: { label: 'Old Boot', sellPrice: 0, stars: 0, minSizeCm: 20, maxSizeCm: 30, kind: 'junk' },
  seaweed: { label: 'Seaweed', sellPrice: 0, stars: 0, minSizeCm: 25, maxSizeCm: 45, kind: 'junk' },
  treasure_chest: { label: 'Treasure Chest', sellPrice: 200, stars: 0, minSizeCm: 30, maxSizeCm: 45, kind: 'junk' },
};

export const isFishingSpeciesId = (value: unknown): value is FishingSpeciesId =>
  typeof value === 'string' &&
  (FISHING_SPECIES_ORDER as readonly string[]).includes(value);

export const isFishingCatchId = (value: unknown): value is FishingCatchId =>
  typeof value === 'string' &&
  (FISHING_CATCH_ORDER as readonly string[]).includes(value);

export const isFishingRodId = (value: unknown): value is FishingRodId =>
  typeof value === 'string' && (FISHING_ROD_ORDER as readonly string[]).includes(value);

export const createFishingRequestState = (): FishingRequestState => ({
  dateKey: '',
  byAnimal: { bunny: null, duck: null },
});

export const FISHING_REQUEST_ANIMALS: readonly FishingRequestAnimalId[] = [
  'bunny',
  'duck',
];

const FISHING_REQUEST_SPECIES_WEIGHTS: Record<FishingSpeciesId, number> = {
  minnow: 25,
  tilapia: 20,
  goldfish: 14,
  catfish: 10,
  koi: 7,
  puffer: 6,
  rainbow_trout: 4,
  golden_fish: 1,
};

const safeFishingRequestQuantity = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 5
    ? value
    : 0;

// Fish requests pay 50% over the shop sell price, per fish.
export const getFishingRequestRewardCoins = (
  species: FishingSpeciesId,
  quantity: number,
) =>
  Math.ceil(FISHING_CATCHES[species].sellPrice * 1.5) *
  safeFishingRequestQuantity(quantity);

const pickFishingRequestSpecies = (
  random: () => number,
): FishingSpeciesId => {
  const total = Object.values(FISHING_REQUEST_SPECIES_WEIGHTS).reduce(
    (sum, weight) => sum + weight,
    0,
  );
  let roll = random() * total;
  for (const species of FISHING_SPECIES_ORDER) {
    roll -= FISHING_REQUEST_SPECIES_WEIGHTS[species];
    if (roll < 0) return species;
  }
  return 'tilapia';
};

const fishingRequestQuantity = (
  species: FishingSpeciesId,
  random: () => number,
) => {
  const stars = FISHING_CATCHES[species].stars;
  const roll = random();
  if (stars <= 1) return 2 + Math.floor(roll * 2);
  if (stars === 2) return 2;
  if (stars === 3) return 1 + Math.floor(roll * 2);
  return 1;
};

// Each animal gets at most one fish request per day (Manila date). About
// half the animals ask for fish on a given day; the rest keep their crop
// requests. Unfulfilled requests expire at the next day rollover.
export const refreshFishingRequests = (
  progress: FishingProgressState,
  now: Date | number = Date.now(),
  random: () => number = Math.random,
): FishingProgressState => {
  const dateKey = getManilaDateKey(now);
  if (progress.fishingRequests?.dateKey === dateKey) return progress;
  const byAnimal: Record<FishingRequestAnimalId, FishingRequest | null> = {
    bunny: null,
    duck: null,
  };
  for (const animal of FISHING_REQUEST_ANIMALS) {
    if (random() >= 0.5) continue;
    const species = pickFishingRequestSpecies(random);
    const quantity = fishingRequestQuantity(species, random);
    byAnimal[animal] = {
      species,
      quantity,
      rewardCoins: getFishingRequestRewardCoins(species, quantity),
    };
  }
  return { ...progress, fishingRequests: { dateKey, byAnimal } };
};

export type FishingRequestDeliveryResult =
  | {
      status: 'delivered';
      progress: FishingProgressState;
      species: FishingSpeciesId;
      quantity: number;
      rewardCoins: number;
    }
  | { status: 'insufficient'; species: FishingSpeciesId; quantity: number }
  | { status: 'waiting' };

export const completeFishingRequest = (
  progress: FishingProgressState,
  animal: FishingRequestAnimalId,
  now: Date | number = Date.now(),
): FishingRequestDeliveryResult => {
  const requests = progress.fishingRequests;
  if (!requests || requests.dateKey !== getManilaDateKey(now)) {
    return { status: 'waiting' };
  }
  const request = requests.byAnimal[animal];
  const quantity = request ? safeFishingRequestQuantity(request.quantity) : 0;
  if (!request || quantity === 0 || !isFishingSpeciesId(request.species)) {
    return { status: 'waiting' };
  }
  // Hand over the oldest fish of the species first.
  const ownedIndexes = progress.inventory
    .map((record, index) => ({ record, index }))
    .filter(({ record }) => record.id === request.species)
    .sort((a, b) => a.record.caughtAt - b.record.caughtAt)
    .map(({ index }) => index);
  if (ownedIndexes.length < quantity) {
    return { status: 'insufficient', species: request.species, quantity };
  }
  const deliveredIndexes = new Set(ownedIndexes.slice(0, quantity));
  return {
    status: 'delivered',
    progress: {
      ...progress,
      inventory: progress.inventory.filter(
        (_, index) => !deliveredIndexes.has(index),
      ),
      fishingRequests: {
        ...requests,
        byAnimal: { ...requests.byAnimal, [animal]: null },
      },
    },
    species: request.species,
    quantity,
    // Recomputed from the species table so a tampered stored reward cannot mint coins.
    rewardCoins: getFishingRequestRewardCoins(request.species, quantity),
  };
};

const sanitizeFishingRequestState = (value: unknown): FishingRequestState => {
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Partial<FishingRequestState>)
      : null;
  const dateKey =
    typeof record?.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(record.dateKey)
      ? record.dateKey
      : '';
  const sanitizeOne = (entry: unknown): FishingRequest | null => {
    if (!entry || typeof entry !== 'object') return null;
    const candidate = entry as Partial<FishingRequest>;
    if (!isFishingSpeciesId(candidate.species)) return null;
    const quantity = safeFishingRequestQuantity(candidate.quantity);
    if (quantity === 0) return null;
    return {
      species: candidate.species,
      quantity,
      rewardCoins: getFishingRequestRewardCoins(candidate.species, quantity),
    };
  };
  const byAnimal = (record?.byAnimal ?? {}) as Partial<
    Record<FishingRequestAnimalId, unknown>
  >;
  return {
    dateKey,
    byAnimal: {
      bunny: sanitizeOne(byAnimal.bunny),
      duck: sanitizeOne(byAnimal.duck),
    },
  };
};

export const createFishingProgressState = (now: Date | number = Date.now()): FishingProgressState => ({
  ownedRods: ['bamboo'],
  equippedRod: 'bamboo',
  castsDate: getManilaDateKey(now),
  castsToday: 0,
  inventory: [],
  biggestBySpecies: {},
  discoveredSpecies: [],
  fishingRequests: createFishingRequestState(),
});

const roundSize = (value: number) => Math.round(value * 10) / 10;

export const rollFishingCatch = (
  rodId: FishingRodId,
  random: () => number = Math.random,
): FishingCatchId => {
  const table = FISHING_RODS[rodId].odds;
  let roll = random() * 100;
  for (const id of FISHING_CATCH_ORDER) {
    roll -= table[id];
    if (roll < 0) return id;
  }
  return FISHING_CATCH_ORDER[FISHING_CATCH_ORDER.length - 1];
};

export const generateFishingSizeCm = (
  catchId: FishingCatchId,
  random: () => number = Math.random,
): number => {
  const definition = FISHING_CATCHES[catchId];
  const value =
    definition.minSizeCm +
    random() * (definition.maxSizeCm - definition.minSizeCm);
  return roundSize(Math.max(definition.minSizeCm, Math.min(definition.maxSizeCm, value)));
};

const castsForDate = (progress: FishingProgressState, now: Date | number) => {
  const dateKey = getManilaDateKey(now);
  return {
    dateKey,
    castsToday: progress.castsDate === dateKey ? progress.castsToday : 0,
  };
};

export const getFishingCastsRemaining = (
  progress: FishingProgressState,
  now: Date | number = Date.now(),
) => Math.max(0, MAX_DAILY_FISHING_CASTS - castsForDate(progress, now).castsToday);

export const startFishingCast = (
  progress: FishingProgressState,
  now: Date | number = Date.now(),
  random: () => number = Math.random,
): {
  result: 'started' | 'limit';
  progress: FishingProgressState;
  rodId: FishingRodId;
  catch: FishingPendingCatch | null;
} => {
  const { dateKey, castsToday } = castsForDate(progress, now);
  const rodId = progress.ownedRods.includes(progress.equippedRod)
    ? progress.equippedRod
    : 'bamboo';
  if (castsToday >= MAX_DAILY_FISHING_CASTS) {
    return {
      result: 'limit',
      progress:
        progress.castsDate === dateKey && progress.castsToday === castsToday
          ? progress
          : { ...progress, castsDate: dateKey, castsToday },
      rodId,
      catch: null,
    };
  }
  const catchId = rollFishingCatch(rodId, random);
  return {
    result: 'started',
    progress: {
      ...progress,
      ownedRods: progress.ownedRods.includes(rodId)
        ? progress.ownedRods
        : [...progress.ownedRods, rodId],
      equippedRod: rodId,
      castsDate: dateKey,
      castsToday: castsToday + 1,
    },
    rodId,
    catch: { id: catchId, sizeCm: generateFishingSizeCm(catchId, random) },
  };
};

export const buyFishingRod = (
  progress: FishingProgressState,
  coins: number,
  rodId: FishingRodId,
): {
  result: 'bought' | 'owned' | 'poor' | 'locked';
  progress: FishingProgressState;
  coins: number;
} => {
  if (progress.ownedRods.includes(rodId)) {
    return { result: 'owned', progress, coins };
  }
  const index = FISHING_ROD_ORDER.indexOf(rodId);
  const previousRod = FISHING_ROD_ORDER[index - 1];
  if (!previousRod || !progress.ownedRods.includes(previousRod)) {
    return { result: 'locked', progress, coins };
  }
  const price = FISHING_RODS[rodId].price;
  if (coins < price) return { result: 'poor', progress, coins };
  return {
    result: 'bought',
    progress: { ...progress, ownedRods: [...progress.ownedRods, rodId] },
    coins: coins - price,
  };
};

export const equipFishingRod = (
  progress: FishingProgressState,
  rodId: FishingRodId,
): FishingProgressState => {
  if (!progress.ownedRods.includes(rodId) || progress.equippedRod === rodId) return progress;
  return { ...progress, equippedRod: rodId };
};

export const recordFishingCatch = (
  progress: FishingProgressState,
  pending: FishingPendingCatch,
  caughtAt: number = Date.now(),
): { progress: FishingProgressState; record: FishingCatchRecord } => {
  const definition = FISHING_CATCHES[pending.id];
  const record: FishingCatchRecord = {
    id: pending.id,
    sizeCm: roundSize(
      Math.max(definition.minSizeCm, Math.min(definition.maxSizeCm, pending.sizeCm)),
    ),
    caughtAt: Number.isFinite(caughtAt) && caughtAt >= 0 ? caughtAt : Date.now(),
  };
  const next: FishingProgressState = {
    ...progress,
    inventory: [...progress.inventory, record],
    biggestBySpecies: { ...progress.biggestBySpecies },
    discoveredSpecies: [...progress.discoveredSpecies],
  };
  if (isFishingSpeciesId(record.id)) {
    const previousBest = next.biggestBySpecies[record.id] ?? 0;
    if (record.sizeCm > previousBest) next.biggestBySpecies[record.id] = record.sizeCm;
    if (!next.discoveredSpecies.includes(record.id)) {
      next.discoveredSpecies = [...next.discoveredSpecies, record.id];
    }
  }
  return { progress: next, record };
};

export const getFishingMoodBoost = (catchId: FishingCatchId): number => {
  if (catchId === 'treasure_chest') return 8;
  if (catchId === 'old_boot' || catchId === 'seaweed') return 1;
  return Math.min(10, FISHING_CATCHES[catchId].stars * 2);
};

export const getFishingInventoryCounts = (
  progress: FishingProgressState,
): Record<FishingCatchId, number> => {
  const counts = Object.fromEntries(
    FISHING_CATCH_ORDER.map((id) => [id, 0]),
  ) as Record<FishingCatchId, number>;
  for (const record of progress.inventory) counts[record.id] += 1;
  return counts;
};

export const sellFishingCatchBatch = (
  progress: FishingProgressState,
  selection: Partial<Record<FishingCatchId, number>>,
): {
  progress: FishingProgressState;
  coinsEarned: number;
  sold: Record<FishingCatchId, number>;
  totalSold: number;
} => {
  const counts = getFishingInventoryCounts(progress);
  const sold = Object.fromEntries(
    FISHING_CATCH_ORDER.map((id) => [id, 0]),
  ) as Record<FishingCatchId, number>;
  const removeById = new Map<FishingCatchId, number>();
  let coinsEarned = 0;
  let totalSold = 0;
  for (const id of FISHING_CATCH_ORDER) {
    const requested = selection[id] ?? 0;
    if (!Number.isSafeInteger(requested) || requested <= 0) continue;
    const quantity = Math.min(requested, counts[id]);
    if (quantity <= 0) continue;
    sold[id] = quantity;
    removeById.set(id, quantity);
    coinsEarned += quantity * FISHING_CATCHES[id].sellPrice;
    totalSold += quantity;
  }
  if (totalSold === 0) {
    return { progress, coinsEarned: 0, sold, totalSold: 0 };
  }
  const skipped = new Map<FishingCatchId, number>();
  const inventory = progress.inventory.filter((record) => {
    const remainingToSkip = skipped.get(record.id) ?? 0;
    if (remainingToSkip < (removeById.get(record.id) ?? 0)) {
      skipped.set(record.id, remainingToSkip + 1);
      return false;
    }
    return true;
  });
  return {
    progress: { ...progress, inventory },
    coinsEarned,
    sold,
    totalSold,
  };
};

export const createEmptyFishingSelection = (): Record<FishingCatchId, number> =>
  Object.fromEntries(FISHING_CATCH_ORDER.map((id) => [id, 0])) as Record<
    FishingCatchId,
    number
  >;

export type FishingReelDifficulty = {
  zoneFraction: number;
  markerSpeedPerSecond: number;
};

export const getFishingReelDifficulty = (catchId: FishingCatchId): FishingReelDifficulty => {
  if (catchId === 'treasure_chest') return { zoneFraction: 0.2, markerSpeedPerSecond: 0.95 };
  if (catchId === 'old_boot' || catchId === 'seaweed') {
    return { zoneFraction: 0.34, markerSpeedPerSecond: 0.5 };
  }
  const stars = FISHING_CATCHES[catchId].stars;
  const byStars: Record<number, FishingReelDifficulty> = {
    1: { zoneFraction: 0.34, markerSpeedPerSecond: 0.55 },
    2: { zoneFraction: 0.29, markerSpeedPerSecond: 0.7 },
    3: { zoneFraction: 0.23, markerSpeedPerSecond: 0.9 },
    4: { zoneFraction: 0.18, markerSpeedPerSecond: 1.12 },
    5: { zoneFraction: 0.14, markerSpeedPerSecond: 1.4 },
  };
  return byStars[stars] ?? byStars[1];
};

export type FishingStruggle = {
  requiredTaps: number;
  timeLimitMs: number;
};

// A fish in the top ~35% of its size range is "heavy": after the bite the
// player must tap rapidly to tire it out before the reel mini-game starts.
// Returns null for light fish and junk, which go straight to reeling.
// Bigger/heavier fish (by stars and size percentile) need more taps and
// give a little more time, scaling at 300ms per required tap.
export const getFishingStruggle = (
  pending: FishingPendingCatch,
): FishingStruggle | null => {
  const definition = FISHING_CATCHES[pending.id];
  if (definition.kind !== 'fish') return null;
  const range = Math.max(1, definition.maxSizeCm - definition.minSizeCm);
  const sizePercentile = Math.max(
    0,
    Math.min(1, (pending.sizeCm - definition.minSizeCm) / range),
  );
  if (sizePercentile < 0.65) return null;
  const baseTapsByStars: Record<number, number> = {
    1: 6,
    2: 8,
    3: 10,
    4: 12,
    5: 14,
  };
  const requiredTaps =
    (baseTapsByStars[definition.stars] ?? 6) + Math.round(sizePercentile * 4);
  return { requiredTaps, timeLimitMs: 4000 + requiredTaps * 300 };
};

export const getRandomFishingReelZoneStart = (
  zoneFraction: number,
  random: () => number = Math.random,
) => {
  const clamped = Math.max(0.05, Math.min(0.5, zoneFraction));
  return clamped / 2 + random() * (1 - clamped);
};

export const isFishingMarkerInZone = (
  markerPosition: number,
  zoneStart: number,
  zoneFraction: number,
) =>
  markerPosition >= zoneStart && markerPosition <= zoneStart + zoneFraction;

export const advanceFishingMarker = (
  position: number,
  direction: 1 | -1,
  deltaSeconds: number,
  speedPerSecond: number,
): { position: number; direction: 1 | -1 } => {
  if (!Number.isFinite(position) || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return { position: 0, direction };
  }
  let nextPosition = position;
  let nextDirection = direction;
  let remaining = deltaSeconds * Math.max(0, speedPerSecond);
  // Bounce inside the 0..1 track so fast markers can cross several edges per frame.
  while (remaining > 0) {
    const distanceToEdge = nextDirection > 0 ? 1 - nextPosition : nextPosition;
    if (remaining < distanceToEdge) {
      nextPosition += nextDirection * remaining;
      remaining = 0;
    } else {
      nextPosition = nextDirection > 0 ? 1 : 0;
      remaining -= distanceToEdge;
      nextDirection = nextDirection > 0 ? -1 : 1;
    }
  }
  return {
    position: Math.max(0, Math.min(1, nextPosition)),
    direction: nextDirection,
  };
};

const finiteNumberOr = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export const normalizeFishingProgress = (
  value: unknown,
  fallback: FishingProgressState = createFishingProgressState(),
): FishingProgressState => {
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Partial<FishingProgressState>)
      : null;
  if (!record) return fallback;

  const ownedRods = [
    ...new Set(
      (Array.isArray(record.ownedRods) ? record.ownedRods : []).filter(isFishingRodId),
    ),
  ] as FishingRodId[];
  if (!ownedRods.includes('bamboo')) ownedRods.unshift('bamboo');
  const equippedRod =
    isFishingRodId(record.equippedRod) && ownedRods.includes(record.equippedRod)
      ? record.equippedRod
      : fallback.ownedRods.includes(fallback.equippedRod) &&
          ownedRods.includes(fallback.equippedRod)
        ? fallback.equippedRod
        : 'bamboo';

  const inventory = (Array.isArray(record.inventory) ? record.inventory : [])
    .flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return [];
      const candidate = entry as Partial<FishingCatchRecord>;
      if (!isFishingCatchId(candidate.id)) return [];
      const definition = FISHING_CATCHES[candidate.id];
      const size = finiteNumberOr(candidate.sizeCm, definition.minSizeCm);
      return [
        {
          id: candidate.id,
          sizeCm: roundSize(
            Math.max(definition.minSizeCm, Math.min(definition.maxSizeCm, size)),
          ),
          caughtAt:
            typeof candidate.caughtAt === 'number' &&
            Number.isFinite(candidate.caughtAt) &&
            candidate.caughtAt >= 0
              ? candidate.caughtAt
              : 0,
        },
      ];
    })
    .slice(0, 1000);

  const biggestBySpecies: Partial<Record<FishingSpeciesId, number>> = {};
  if (record.biggestBySpecies && typeof record.biggestBySpecies === 'object') {
    for (const species of FISHING_SPECIES_ORDER) {
      const size = finiteNumberOr(
        (record.biggestBySpecies as Partial<Record<FishingSpeciesId, unknown>>)[species],
        0,
      );
      if (size > 0) biggestBySpecies[species] = roundSize(size);
    }
  }
  const discovered = new Set<FishingSpeciesId>(
    (Array.isArray(record.discoveredSpecies) ? record.discoveredSpecies : []).filter(
      isFishingSpeciesId,
    ),
  );
  for (const entry of inventory) {
    if (!isFishingSpeciesId(entry.id)) continue;
    discovered.add(entry.id);
    const previous = biggestBySpecies[entry.id] ?? 0;
    if (entry.sizeCm > previous) biggestBySpecies[entry.id] = entry.sizeCm;
  }
  for (const species of Object.keys(biggestBySpecies) as FishingSpeciesId[]) {
    discovered.add(species);
  }

  const castsTodayRaw = record.castsToday;
  return {
    ownedRods,
    equippedRod,
    castsDate:
      typeof record.castsDate === 'string' && record.castsDate
        ? record.castsDate
        : fallback.castsDate,
    castsToday:
      typeof castsTodayRaw === 'number' &&
      Number.isSafeInteger(castsTodayRaw) &&
      castsTodayRaw >= 0
        ? Math.min(MAX_DAILY_FISHING_CASTS, castsTodayRaw)
        : fallback.castsToday,
    inventory,
    biggestBySpecies,
    discoveredSpecies: FISHING_SPECIES_ORDER.filter((species) =>
      discovered.has(species),
    ),
    fishingRequests: sanitizeFishingRequestState(record.fishingRequests),
  };
};
