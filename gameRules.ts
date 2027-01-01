export type CropType =
  | 'carrot'
  | 'daisy'
  | 'strawberry'
  | 'sunflower'
  | 'cabbage'
  | 'corn'
  | 'eggplant'
  | 'pumpkin'
  | 'watermelon'
  | 'pineapple';
export type Direction = 'up' | 'down' | 'left' | 'right';
export type AnimalId = 'bunny' | 'duck';
export type PlayerPosition = { col: number; row: number };
export type MovementVector = { x: number; y: number };
export type AnimalRequestState = Record<
  AnimalId,
  {
    quantity: number | null;
    crop: CropType | null;
    nextRequestAt: number | null;
    deliveries: number;
  }
>;
export type PetCareState = {
  hunger: number;
  cleanliness: number;
  energy: number;
  mood: number;
  updatedAt: number;
};
export type PetCareStat = Exclude<keyof PetCareState, 'updatedAt'>;
export type FertilizerType = 'basic' | 'super';
export type DailyTaskId = 'water' | 'harvest' | 'care';
export type DailyProgressState = {
  date: string;
  giftClaimed: boolean;
  taskProgress: Record<DailyTaskId, number>;
};
export type AnimalDeliveryResult =
  | {
      status: 'delivered';
      requests: AnimalRequestState;
      harvests: Record<CropType, number>;
      crop: CropType;
      quantity: number;
      coins: number;
      xp: number;
    }
  | { status: 'waiting' | 'insufficient' };

export type GardenPlot = {
  crop: CropType | null;
  stage: 0 | 1 | 2;
  wateredUntil: number | null;
  fertilizer?: FertilizerType | null;
  growthDuration?: number | null;
  isGolden?: boolean;
};
export type GardenCell = { col: number; row: number };
export type GardenFencePlacement = GardenCell & { orientation: 'horizontal' | 'vertical' };
export type GardenBuildPlacementResult = 'placed' | 'not-owned' | 'blocked';

export const TILE_SIZE = 24;
// The original 16x9 garden remains at the north-west corner so existing saves
// keep their coordinates. The playable world extends east and south to 24x18.
export const GARDEN_COLS = 24;
export const GARDEN_ROWS = 18;
export const GARDEN_CORE_COLS = 16;
export const GARDEN_CORE_ROWS = 9;
export const GARDEN_PLOT_KEY_PATTERN = /^(0|[1-9]|1[0-9]|2[0-3]),(0|[1-9]|1[0-7])$/;

// Saved data and friend-garden responses cross a trust boundary, so use one
// canonical bounds check everywhere rather than maintaining separate regexes.
export const isGardenCell = (value: unknown): value is GardenCell => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const { col, row } = value as Partial<GardenCell>;
  return (
    typeof col === 'number' &&
    typeof row === 'number' &&
    Number.isInteger(col) &&
    Number.isInteger(row) &&
    col >= 0 &&
    col < GARDEN_COLS &&
    row >= 0 &&
    row < GARDEN_ROWS
  );
};
export const isGardenPlotKey = (value: unknown): value is string =>
  typeof value === 'string' && GARDEN_PLOT_KEY_PATTERN.test(value);
export const PLAYER_SPEED_TILES_PER_SECOND = 4;
export const GUARD_DOG_FEED_PRICE = 100;
export const GUARD_DOG_POSITION = { x: 54, y: 154, width: 42, height: 42 } as const;
const PLAYER_RADIUS = 0.62;
export const PLAYER_CENTER_OFFSET_TILES = 0.75;
export const PLOT_CELLS = [
  { col: 5, row: 4 },
  { col: 6, row: 4 },
  { col: 7, row: 4 },
  { col: 8, row: 4 },
  { col: 5, row: 5 },
  { col: 6, row: 5 },
  { col: 7, row: 5 },
  { col: 8, row: 5 },
] as const;
const GARDEN_CORE_PATH_CELLS: GardenCell[] = [
  ...Array.from({ length: 6 }, (_, index) => ({ col: 7 + index, row: 3 })),
  ...Array.from({ length: 5 }, (_, index) => ({ col: 10, row: 3 + index })),
  ...Array.from({ length: 6 }, (_, index) => ({ col: 5 + index, row: 6 })),
];
// A path network connects the original garden to the added east/south lawns.
// Keep these on open ground: they must not cross the original stalls or winter props.
const GARDEN_EXPANSION_PATH_CELLS: GardenCell[] = [
  ...Array.from({ length: 10 }, (_, index) => ({ col: 10, row: 8 + index })),
  ...Array.from({ length: 13 }, (_, index) => ({ col: 11 + index, row: 9 })),
  ...Array.from({ length: 9 }, (_, index) => ({ col: 23, row: 9 + index })),
  ...Array.from({ length: 14 }, (_, index) => ({ col: 10 + index, row: 12 })),
  ...Array.from({ length: 14 }, (_, index) => ({ col: 10 + index, row: 17 })),
];
export const GARDEN_PATH_CELLS: readonly GardenCell[] = Array.from(
  new Map(
    [...GARDEN_CORE_PATH_CELLS, ...GARDEN_EXPANSION_PATH_CELLS].map(
      (cell) => [`${cell.col},${cell.row}`, cell] as const,
    ),
  ).values(),
);
export const GARDEN_SCENERY_CELLS: readonly GardenCell[] = [
  ...Array.from({ length: 4 }, (_, row) =>
    [0, 1, 2].map((col) => ({ col, row })),
  ).flat(),
  ...Array.from({ length: 3 }, (_, index) =>
    [13, 14, 15].map((col) => ({ col, row: index + 1 })),
  ).flat(),
  { col: 11, row: 2 },
  { col: 12, row: 2 },
  { col: 13, row: 2 },
  { col: 4, row: 3 },
  { col: 9, row: 7 },
  { col: 4, row: 6 },
  { col: 9, row: 8 },
  { col: 12, row: 6 },
  { col: 13, row: 6 },
  { col: 12, row: 7 },
  { col: 13, row: 7 },
];
// The fishing pond sits in the open expansion grass immediately east of the
// farm sign/market stall (the sign itself is at col 15, row 4).
export const FISHING_POND_RECT = { minCol: 16, maxCol: 18, minRow: 4, maxRow: 6 } as const;

export const isFishingPondCell = (col: number, row: number) =>
  col >= FISHING_POND_RECT.minCol &&
  col <= FISHING_POND_RECT.maxCol &&
  row >= FISHING_POND_RECT.minRow &&
  row <= FISHING_POND_RECT.maxRow;

export const MARKET_STALL_CELLS: readonly GardenCell[] = Array.from(
  { length: 2 },
  (_, row) => Array.from({ length: 3 }, (_, col) => ({ col: col + 12, row: row + 5 })),
).flat();
export const MARKET_STALL_POSITION = {
  x: 12 * TILE_SIZE,
  y: 4.5 * TILE_SIZE,
  width: 3 * TILE_SIZE,
  height: 2.625 * TILE_SIZE,
} as const;
export const SEED_STALL_POSITION = {
  x: 4 * TILE_SIZE,
  y: 7 * TILE_SIZE,
  width: (16 / 7) * TILE_SIZE,
  height: 2 * TILE_SIZE,
} as const;
export const SEED_STALL_CELLS: readonly GardenCell[] = Array.from(
  { length: 2 },
  (_, row) => Array.from({ length: 3 }, (_, col) => ({ col: col + 4, row: row + 7 })),
).flat();
export type StallId = 'market' | 'seed';
export type StallPositions = Record<StallId, GardenCell>;
export const DEFAULT_STALL_POSITIONS: StallPositions = {
  market: { col: 12, row: 5 },
  seed: { col: 4, row: 7 },
};
// Every stall is a 3 × 2 block of cells. Its anchor is the top-left cell.
export const STALL_FOOTPRINT = { cols: 3, rows: 2 } as const;
const STALL_SPRITE_RECTS = { market: MARKET_STALL_POSITION, seed: SEED_STALL_POSITION } as const;
let activeStallPositions: StallPositions = DEFAULT_STALL_POSITIONS;
export const setActiveStallPositions = (positions: StallPositions) => {
  activeStallPositions = positions;
};
export const getStallFootprint = (anchor: GardenCell): GardenCell[] =>
  Array.from({ length: STALL_FOOTPRINT.rows }, (_, rowOffset) =>
    Array.from({ length: STALL_FOOTPRINT.cols }, (_, colOffset) => ({
      col: anchor.col + colOffset,
      row: anchor.row + rowOffset,
    })),
  ).flat();
// The stall art keeps its offset from the anchor cell when the stall moves.
export const getStallSpriteRect = (stall: StallId, anchor: GardenCell) => {
  const base = DEFAULT_STALL_POSITIONS[stall];
  const rect = STALL_SPRITE_RECTS[stall];
  return {
    x: rect.x + (anchor.col - base.col) * TILE_SIZE,
    y: rect.y + (anchor.row - base.row) * TILE_SIZE,
    width: rect.width,
    height: rect.height,
  };
};
const isStallAnchor = (value: unknown): value is GardenCell =>
  isGardenCell(value) &&
  value.col <= GARDEN_COLS - STALL_FOOTPRINT.cols &&
  value.row <= GARDEN_ROWS - STALL_FOOTPRINT.rows;
const stallFootprintsOverlap = (market: GardenCell, seed: GardenCell) => {
  const seedKeys = new Set(getStallFootprint(seed).map(({ col, row }) => `${col},${row}`));
  return getStallFootprint(market).some(({ col, row }) => seedKeys.has(`${col},${row}`));
};

// Saved stall positions from older saves or bad data fall back to the defaults.
export const normalizeStallPositions = (value: unknown): StallPositions => {
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const positions: StallPositions = {
    market: isStallAnchor(record.market) ? { ...record.market } : { ...DEFAULT_STALL_POSITIONS.market },
    seed: isStallAnchor(record.seed) ? { ...record.seed } : { ...DEFAULT_STALL_POSITIONS.seed },
  };
  // Two stalls can never share cells; if bad data overlaps them, reset one to its default.
  if (stallFootprintsOverlap(positions.market, positions.seed)) {
    if (!stallFootprintsOverlap(positions.market, DEFAULT_STALL_POSITIONS.seed)) {
      positions.seed = { ...DEFAULT_STALL_POSITIONS.seed };
    } else if (!stallFootprintsOverlap(DEFAULT_STALL_POSITIONS.market, positions.seed)) {
      positions.market = { ...DEFAULT_STALL_POSITIONS.market };
    } else {
      return { ...DEFAULT_STALL_POSITIONS, market: { ...DEFAULT_STALL_POSITIONS.market }, seed: { ...DEFAULT_STALL_POSITIONS.seed } };
    }
  }
  return positions;
};
export const CROP_TYPES_LIST: CropType[] = [
  'carrot',
  'daisy',
  'strawberry',
  'sunflower',
  'cabbage',
  'corn',
  'eggplant',
  'pumpkin',
  'watermelon',
  'pineapple',
];

export const CROPS: Record<
  CropType,
  { label: string; seedLabel: string; growMs: number; seedPrice: number; sellPrice: number; xp: number; unlockLevel: number }
> = {
  carrot: {
    label: 'Carrot',
    seedLabel: 'Carrot seeds',
    growMs: 2 * 60 * 1000,
    seedPrice: 100,
    sellPrice: 150,
    xp: 10,
    unlockLevel: 1,
  },
  daisy: {
    label: 'Daisy',
    seedLabel: 'Daisy seeds',
    growMs: 4 * 60 * 1000,
    seedPrice: 115,
    sellPrice: 200,
    xp: 15,
    unlockLevel: 2,
  },
  strawberry: {
    label: 'Strawberry',
    seedLabel: 'Strawberry seeds',
    growMs: 5 * 60 * 1000,
    seedPrice: 120,
    sellPrice: 200,
    xp: 20,
    unlockLevel: 2,
  },
  sunflower: {
    label: 'Sunflower',
    seedLabel: 'Sunflower seeds',
    growMs: 10 * 60 * 1000,
    seedPrice: 150,
    sellPrice: 280,
    xp: 35,
    unlockLevel: 3,
  },
  cabbage: {
    label: 'Cabbage',
    seedLabel: 'Cabbage seeds',
    growMs: 20 * 60 * 1000,
    seedPrice: 15,
    sellPrice: 35,
    xp: 50,
    unlockLevel: 3,
  },
  corn: {
    label: 'Corn',
    seedLabel: 'Corn seeds',
    growMs: 45 * 60 * 1000,
    seedPrice: 25,
    sellPrice: 60,
    xp: 85,
    unlockLevel: 4,
  },
  eggplant: {
    label: 'Eggplant',
    seedLabel: 'Eggplant seeds',
    growMs: 60 * 60 * 1000,
    seedPrice: 35,
    sellPrice: 85,
    xp: 100,
    unlockLevel: 5,
  },
  pumpkin: {
    label: 'Pumpkin',
    seedLabel: 'Pumpkin seeds',
    growMs: 3 * 60 * 60 * 1000,
    seedPrice: 60,
    sellPrice: 160,
    xp: 180,
    unlockLevel: 7,
  },
  watermelon: {
    label: 'Watermelon',
    seedLabel: 'Watermelon seeds',
    growMs: 5 * 60 * 60 * 1000,
    seedPrice: 80,
    sellPrice: 230,
    xp: 260,
    unlockLevel: 9,
  },
  pineapple: {
    label: 'Pineapple',
    seedLabel: 'Pineapple seeds',
    growMs: 8 * 60 * 60 * 1000,
    seedPrice: 120,
    sellPrice: 360,
    xp: 350,
    unlockLevel: 12,
  },
};

// Save data can be edited or corrupted, so economy and care math sanitizes numbers instead of
// propagating NaN/negatives (which soft-lock purchases, poison stats forever, or mint coins).
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const clampPetStat = (value: unknown) =>
  isFiniteNumber(value) ? Math.max(0, Math.min(100, value)) : 0;

export const GOLDEN_CARROT_CHANCE = 0.25;
export const GOLDEN_CARROT_SELL_PRICE = 500;
export const rollGoldenCarrot = (random = Math.random) => random() < GOLDEN_CARROT_CHANCE;

export const calculateHarvestSale = (
  coins: number,
  harvests: Record<CropType, number>,
  requested: Partial<Record<CropType, number>>,
) => {
  const baseCoins = isFiniteNumber(coins) ? Math.max(0, Math.floor(coins)) : 0;
  const remainingHarvests = { ...harvests };
  const sold = Object.fromEntries(
    CROP_TYPES_LIST.map((crop) => [crop, 0]),
  ) as Record<CropType, number>;
  let coinsEarned = 0;
  let totalSold = 0;

  for (const crop of Object.keys(CROPS) as CropType[]) {
    const requestedAmount = requested[crop] ?? 0;
    const availableAmount = Number.isFinite(harvests[crop])
      ? Math.max(0, Math.floor(harvests[crop]))
      : 0;
    const amount = Number.isFinite(requestedAmount)
      ? Math.min(Math.max(0, Math.floor(requestedAmount)), availableAmount)
      : 0;
    sold[crop] = amount;
    remainingHarvests[crop] = availableAmount - amount;
    coinsEarned += amount * CROPS[crop].sellPrice;
    totalSold += amount;
  }

  return {
    coins: baseCoins + coinsEarned,
    coinsEarned,
    harvests: remainingHarvests,
    sold,
    totalSold,
  };
};

export const calculateGoldenCarrotSale = (inventory: number, requested: number) => {
  const available = Number.isSafeInteger(inventory) && inventory > 0 ? inventory : 0;
  const sold = Number.isFinite(requested)
    ? Math.min(Math.max(0, Math.floor(requested)), available)
    : 0;
  return {
    remaining: available - sold,
    sold,
    coinsEarned: sold * GOLDEN_CARROT_SELL_PRICE,
  };
};

export const ANIMAL_REQUESTS: Record<
  AnimalId,
  { label: string; trait: string; crop: 'carrot' | 'strawberry' }
> = {
  bunny: { label: 'Wen', trait: 'Loves carrots and shiny fish', crop: 'carrot' },
  duck: { label: 'Jen', trait: 'Loves strawberries and quiet ponds', crop: 'strawberry' },
};
export const ANIMAL_REQUEST_DELAY_MS = 5 * 60 * 1000;
export const PET_CARE_HOUR_MS = 60 * 60 * 1000;
export const PET_CARE_DECAY_PER_HOUR: Record<PetCareStat, number> = {
  hunger: 4,
  cleanliness: 4,
  energy: 3,
  mood: 2,
};

export const createPetCareState = (now = Date.now()): PetCareState => ({
  hunger: 100,
  cleanliness: 100,
  energy: 100,
  mood: 100,
  updatedAt: now,
});

export const decayPetCare = (care: PetCareState, now: number): PetCareState => {
  const statsValid =
    isFiniteNumber(care.hunger) &&
    care.hunger >= 0 &&
    care.hunger <= 100 &&
    isFiniteNumber(care.cleanliness) &&
    care.cleanliness >= 0 &&
    care.cleanliness <= 100 &&
    isFiniteNumber(care.energy) &&
    care.energy >= 0 &&
    care.energy <= 100 &&
    isFiniteNumber(care.mood) &&
    care.mood >= 0 &&
    care.mood <= 100 &&
    isFiniteNumber(care.updatedAt);
  const elapsedHours =
    isFiniteNumber(now) && isFiniteNumber(care.updatedAt)
      ? Math.floor((now - care.updatedAt) / PET_CARE_HOUR_MS)
      : 0;
  if (elapsedHours <= 0) {
    if (statsValid) return care;
    return {
      hunger: clampPetStat(care.hunger),
      cleanliness: clampPetStat(care.cleanliness),
      energy: clampPetStat(care.energy),
      mood: clampPetStat(care.mood),
      updatedAt: isFiniteNumber(care.updatedAt) ? care.updatedAt : isFiniteNumber(now) ? now : 0,
    };
  }
  return {
    hunger: Math.max(0, clampPetStat(care.hunger) - PET_CARE_DECAY_PER_HOUR.hunger * elapsedHours),
    cleanliness: Math.max(
      0,
      clampPetStat(care.cleanliness) - PET_CARE_DECAY_PER_HOUR.cleanliness * elapsedHours,
    ),
    energy: Math.max(0, clampPetStat(care.energy) - PET_CARE_DECAY_PER_HOUR.energy * elapsedHours),
    mood: Math.max(0, clampPetStat(care.mood) - PET_CARE_DECAY_PER_HOUR.mood * elapsedHours),
    updatedAt: care.updatedAt + elapsedHours * PET_CARE_HOUR_MS,
  };
};

export const restorePetCare = (
  care: PetCareState,
  stat: PetCareStat,
  amount: number,
  now: number,
): PetCareState => {
  const decayed = decayPetCare(care, now);
  const safeAmount = isFiniteNumber(amount) && amount > 0 ? amount : 0;
  return {
    ...decayed,
    [stat]: Math.min(100, Math.max(0, decayed[stat] + safeAmount)),
  };
};

export const DAILY_TASKS: Record<
  DailyTaskId,
  { label: string; goal: number; gems: number }
> = {
  water: { label: 'Water plots 2 times', goal: 2, gems: 2 },
  harvest: { label: 'Harvest 1 crop', goal: 1, gems: 2 },
  care: { label: 'Care for Cappy once', goal: 1, gems: 2 },
};
export const DAILY_GIFT_REWARD = { coins: 100, gems: 1 };
export const GARDEN_SOIL_PRICE = 50;
export const GARDEN_FENCE_PRICE = 25;
export const FERTILIZERS: Record<
  FertilizerType,
  { label: string; price: number; gemPrice: number; unlockLevel: number; growthReduction: number }
> = {
  basic: { label: 'Basic fertilizer', price: 80, gemPrice: 8, unlockLevel: 1, growthReduction: 0.25 },
  super: { label: 'Super fertilizer', price: 250, gemPrice: 25, unlockLevel: 3, growthReduction: 0.5 },
};
export const createEmptyFertilizerInventory = () => ({ basic: 0, super: 0 });
// The frog at the Seed Stall sells tickets to the Fireworks Night show.
export const FIREWORKS_TICKET_PRICE = 150;
export const purchaseEventTicket = (coins: number, inventory: number) => {
  if (
    !Number.isSafeInteger(coins) ||
    coins < 0 ||
    !Number.isSafeInteger(inventory) ||
    inventory < 0
  ) {
    return { result: 'invalid' as const, coins, inventory };
  }
  return purchaseGardenItem(coins, inventory, FIREWORKS_TICKET_PRICE);
};
export const purchaseGardenItem = (coins: number, inventory: number, price: number) => {
  // NaN comparisons are always false, so unvalidated values would report a "bought" purchase
  // and poison the balance forever. Treat anything malformed as unaffordable.
  if (
    !Number.isSafeInteger(coins) ||
    coins < 0 ||
    !Number.isSafeInteger(inventory) ||
    inventory < 0 ||
    !Number.isSafeInteger(price) ||
    price <= 0
  ) {
    return { result: 'poor' as const, coins, inventory };
  }
  return coins < price
    ? { result: 'poor' as const, coins, inventory }
    : { result: 'bought' as const, coins: coins - price, inventory: inventory + 1 };
};
export const purchaseFertilizer = (
  coins: number,
  inventory: number,
  fertilizer: FertilizerType,
  level: number,
) => {
  const item = FERTILIZERS[fertilizer];
  if (!item || !(level >= item.unlockLevel)) return { result: 'locked' as const, coins, inventory };
  return purchaseGardenItem(coins, inventory, item.price);
};
// Same fertilizer, priced in gems at the Seed Stall (roughly 10 coins per gem).
export const purchaseFertilizerWithGems = (
  gems: number,
  inventory: number,
  fertilizer: FertilizerType,
  level: number,
) => {
  const item = FERTILIZERS[fertilizer];
  if (!item || !(level >= item.unlockLevel)) return { result: 'locked' as const, gems, inventory };
  if (
    !Number.isSafeInteger(gems) ||
    gems < 0 ||
    !Number.isSafeInteger(inventory) ||
    inventory < 0
  ) {
    return { result: 'poor' as const, gems, inventory };
  }
  return gems < item.gemPrice
    ? { result: 'poor' as const, gems, inventory }
    : { result: 'bought' as const, gems: gems - item.gemPrice, inventory: inventory + 1 };
};
export const purchaseSeeds = (
  coins: number,
  inventory: number,
  price: number,
  unlockLevel: number,
  level: number,
  quantity: number,
) => {
  if (
    !Number.isSafeInteger(coins) ||
    coins < 0 ||
    !Number.isSafeInteger(inventory) ||
    inventory < 0 ||
    !Number.isSafeInteger(price) ||
    price <= 0 ||
    !Number.isSafeInteger(unlockLevel) ||
    unlockLevel < 1 ||
    !Number.isSafeInteger(level) ||
    level < 1 ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1
  ) {
    return { result: 'invalid' as const, coins, inventory };
  }
  if (level < unlockLevel) return { result: 'locked' as const, coins, inventory };

  const total = price * quantity;
  const nextInventory = inventory + quantity;
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(nextInventory)) {
    return { result: 'invalid' as const, coins, inventory };
  }
  if (coins < total) return { result: 'poor' as const, coins, inventory };
  return { result: 'bought' as const, coins: coins - total, inventory: nextInventory };
};

const localDateKey = (now: number) => {
  const date = new Date(now);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
};

export const createDailyProgressState = (now = Date.now()): DailyProgressState => ({
  date: localDateKey(now),
  giftClaimed: false,
  taskProgress: { water: 0, harvest: 0, care: 0 },
});

export const refreshDailyProgressState = (
  progress: DailyProgressState,
  now: number,
): DailyProgressState =>
  progress.date === localDateKey(now) ? progress : createDailyProgressState(now);

export const claimDailyGift = (
  progress: DailyProgressState,
  now: number,
): { progress: DailyProgressState; claimed: boolean; coins: number; gems: number } => {
  const current = refreshDailyProgressState(progress, now);
  if (current.giftClaimed) return { progress: current, claimed: false, coins: 0, gems: 0 };
  return {
    progress: { ...current, giftClaimed: true },
    claimed: true,
    ...DAILY_GIFT_REWARD,
  };
};

export const advanceDailyTask = (
  progress: DailyProgressState,
  task: DailyTaskId,
  now: number,
): { progress: DailyProgressState; completed: boolean; gems: number } => {
  const current = refreshDailyProgressState(progress, now);
  const definition = DAILY_TASKS[task];
  const rawValue = current.taskProgress[task];
  const value = isFiniteNumber(rawValue) ? Math.max(0, Math.floor(rawValue)) : 0;
  if (value >= definition.goal) return { progress: current, completed: true, gems: 0 };
  const nextValue = Math.min(definition.goal, value + 1);
  const completed = nextValue >= definition.goal;
  return {
    progress: {
      ...current,
      taskProgress: { ...current.taskProgress, [task]: nextValue },
    },
    completed,
    gems: completed ? definition.gems : 0,
  };
};

const isKnownCrop = (value: unknown): value is CropType =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(CROPS, value);

const requestCropPool = (level: number): CropType[] => {
  const safeLevel = Number.isSafeInteger(level) && level >= 1 ? level : 1;
  return CROP_TYPES_LIST.filter((crop) => CROPS[crop].unlockLevel <= safeLevel);
};

// Requests only ask for crops the player has unlocked; the pool always
// contains at least the level-1 crop, so it can never be empty.
export const pickAnimalRequestCrop = (
  animal: AnimalId,
  level: number,
  random: () => number = Math.random,
): CropType => {
  const pool = requestCropPool(level);
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(random() * pool.length)));
  return pool[index] ?? ANIMAL_REQUESTS[animal].crop;
};

const requestQuantity = (random: () => number) =>
  Math.max(1, Math.min(5, Math.floor(random() * 5) + 1));

const safeDeliveryCount = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;

// One friendship heart per three completed deliveries, up to five.
export const getAnimalFriendshipHearts = (deliveries: number) =>
  Math.max(0, Math.min(5, Math.floor(safeDeliveryCount(deliveries) / 3)));

export const createAnimalRequests = (
  random: () => number = Math.random,
  level = 1,
): AnimalRequestState => ({
  bunny: {
    quantity: requestQuantity(random),
    crop: pickAnimalRequestCrop('bunny', level, random),
    nextRequestAt: null,
    deliveries: 0,
  },
  duck: {
    quantity: requestQuantity(random),
    crop: pickAnimalRequestCrop('duck', level, random),
    nextRequestAt: null,
    deliveries: 0,
  },
});

export const refreshAnimalRequests = (
  requests: AnimalRequestState,
  now: number,
  random: () => number = Math.random,
  level = 1,
): AnimalRequestState => {
  let updated: AnimalRequestState | null = null;
  for (const animal of Object.keys(ANIMAL_REQUESTS) as AnimalId[]) {
    const request = requests[animal];
    if (request.quantity !== null || request.nextRequestAt === null || now < request.nextRequestAt) {
      continue;
    }
    updated ??= { ...requests };
    updated[animal] = {
      quantity: requestQuantity(random),
      crop: pickAnimalRequestCrop(animal, level, random),
      nextRequestAt: null,
      deliveries: safeDeliveryCount(request.deliveries),
    };
  }
  return updated ?? requests;
};

export const getAnimalRequestReward = (
  animal: AnimalId,
  quantity: number,
  crop: CropType = ANIMAL_REQUESTS[animal].crop,
) => {
  const safeCrop = isKnownCrop(crop) ? crop : ANIMAL_REQUESTS[animal].crop;
  // Requests are generated at 1-5 crops; clamp so a tampered quantity cannot mint coins/XP.
  const safeQuantity =
    typeof quantity === 'number' && Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 5
      ? quantity
      : 0;
  return {
    coins: Math.ceil(CROPS[safeCrop].sellPrice * 1.25) * safeQuantity,
    xp: CROPS[safeCrop].xp * safeQuantity,
  };
};

export const completeAnimalRequest = (
  requests: AnimalRequestState,
  animal: AnimalId,
  harvests: Record<CropType, number>,
  now: number,
): AnimalDeliveryResult => {
  const quantity = requests[animal].quantity;
  if (
    typeof quantity !== 'number' ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 5
  ) {
    return { status: 'waiting' };
  }
  const storedCrop = requests[animal].crop;
  const crop = isKnownCrop(storedCrop) ? storedCrop : ANIMAL_REQUESTS[animal].crop;
  const available = harvests[crop];
  if (!isFiniteNumber(available) || available < quantity) return { status: 'insufficient' };
  const reward = getAnimalRequestReward(animal, quantity);
  return {
    status: 'delivered',
    requests: {
      ...requests,
      [animal]: {
        quantity: null,
        crop: null,
        nextRequestAt: now + ANIMAL_REQUEST_DELAY_MS,
        deliveries: safeDeliveryCount(requests[animal].deliveries) + 1,
      },
    },
    harvests: { ...harvests, [crop]: harvests[crop] - quantity },
    crop,
    quantity,
    ...reward,
  };
};

export const awardExperience = (level: number, xp: number, amount: number) => {
  // A level of 0 or below makes the threshold <= 0 and would grant free levels (and a negative
  // amount/xp would poison progression), so sanitize first. Valid saves are unaffected.
  let nextLevel =
    typeof level === 'number' && Number.isSafeInteger(level) && level >= 1 ? level : 1;
  let nextXp = isFiniteNumber(xp) && xp > 0 ? Math.floor(xp) : 0;
  const safeAmount = isFiniteNumber(amount) && amount > 0 ? Math.floor(amount) : 0;
  nextXp += safeAmount;
  while (nextXp >= nextLevel * 50) {
    nextXp -= nextLevel * 50;
    nextLevel += 1;
  }
  return { level: nextLevel, xp: nextXp };
};

// Plots come only from the save being loaded. Keeping the previous plots for missing keys would
// carry one account's crops into another account's garden.
// Why a seed cannot be planted right now, or null when planting is allowed.
export const getPlantingBlockReason = (
  crop: CropType,
  level: number,
  seeds: Record<CropType, number>,
): 'locked' | 'no-seeds' | null => {
  const definition = Object.prototype.hasOwnProperty.call(CROPS, crop) ? CROPS[crop] : undefined;
  if (!definition) return 'locked';
  if (definition.unlockLevel > level) return 'locked';
  const available = seeds?.[crop];
  if (!isFiniteNumber(available) || available <= 0) return 'no-seeds';
  return null;
};

const emptyGardenPlot = (): GardenPlot => ({
  crop: null,
  stage: 0,
  wateredUntil: null,
  fertilizer: null,
  growthDuration: null,
  isGolden: false,
});

// Saved plots come from storage other code (or a modified client) may have written, so every
// field is re-validated before it can drive growth/rendering math. Malformed plots become empty.
export const sanitizeGardenPlot = (value: unknown): GardenPlot => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return emptyGardenPlot();
  const plot = value as Record<string, unknown>;
  const crop =
    plot.crop === null ||
    (typeof plot.crop === 'string' && Object.prototype.hasOwnProperty.call(CROPS, plot.crop))
      ? (plot.crop as CropType | null)
      : undefined;
  if (crop === undefined) return emptyGardenPlot();
  const fertilizer =
    plot.fertilizer === 'basic' || plot.fertilizer === 'super' ? plot.fertilizer : null;
  return {
    crop,
    stage: ([0, 1, 2].includes(plot.stage as number) ? plot.stage : 0) as GardenPlot['stage'],
    wateredUntil:
      typeof plot.wateredUntil === 'number' && Number.isFinite(plot.wateredUntil) && plot.wateredUntil >= 0
        ? plot.wateredUntil
        : null,
    fertilizer,
    growthDuration:
      typeof plot.growthDuration === 'number' &&
      Number.isFinite(plot.growthDuration) &&
      plot.growthDuration >= 0
        ? plot.growthDuration
        : null,
    isGolden: plot.isGolden === true,
  };
};

export const mergeSavedPlots = (
  _currentPlots: Record<string, GardenPlot>,
  savedPlots: Record<string, GardenPlot> | undefined,
): Record<string, GardenPlot> => {
  // A save with no plots key (legacy/corrupt) must fall back to the default garden plots;
  // returning {} would leave every plot unplantable forever.
  const merged = createEmptyPlots();
  if (typeof savedPlots === 'object' && savedPlots !== null && !Array.isArray(savedPlots)) {
    for (const [key, plot] of Object.entries(savedPlots)) {
      if (!isGardenPlotKey(key)) continue;
      merged[key] = sanitizeGardenPlot(plot);
    }
  }
  return merged;
};

export const createEmptyPlots = (): Record<string, GardenPlot> =>
  Object.fromEntries(
    PLOT_CELLS.map(({ col, row }) => [
      `${col},${row}`,
      { crop: null, stage: 0, wateredUntil: null, fertilizer: null, growthDuration: null },
    ]),
  );

export const playerCell = (player: PlayerPosition) => ({
  col: Math.floor(player.col + PLAYER_CENTER_OFFSET_TILES),
  row: Math.floor(player.row + PLAYER_CENTER_OFFSET_TILES),
});

export const facingPlotKey = (
  player: PlayerPosition,
  facing: Direction,
): string => {
  const delta: Record<Direction, { col: number; row: number }> = {
    up: { col: 0, row: -1 },
    down: { col: 0, row: 1 },
    left: { col: -1, row: 0 },
    right: { col: 1, row: 0 },
  };
  const cell = playerCell(player);
  const step = delta[facing] ?? delta.down;
  return `${cell.col + step.col},${cell.row + step.row}`;
};

export const isBlocked = (
  col: number,
  row: number,
  placedFences: readonly GardenFencePlacement[] = [],
  unlockedCells: readonly GardenCell[] = [],
  ignoreStalls = false,
): boolean => {
  if (col < 0 || col >= GARDEN_COLS || row < 0 || row >= GARDEN_ROWS) return true;
  if (placedFences.some((fence) => fence.col === col && fence.row === row)) return true;

  // Cells the player cleared with the shovel or bought as land no longer hold the obstacle.
  const cleared = unlockedCells.some((cell) => cell.col === col && cell.row === row);
  const atHouseDoorway = col >= 11 && col <= 13 && row === 2;
  const inHouse = col >= 11 && col <= 14 && row <= 2 && !atHouseDoorway;
  const inPond = isFishingPondCell(col, row);
  const atWell = !cleared && col >= 5 && col <= 7 && row <= 2;
  const atLeftTree = !cleared && col === 0 && row >= 2 && row <= 3;
  const atRightTree =
    !cleared && col >= 13 && col <= 14 && row >= 3 && row <= 4 && !(col === 13 && row === 3);
  const atFence = !cleared && col >= 8 && col <= 10 && row === 2;
  const atGardenFence = (col === 4 || col === 9) && (row === 4 || row === 5);
  const atStall =
    !ignoreStalls &&
    [activeStallPositions.market, activeStallPositions.seed].some((anchor) =>
      getStallFootprint(anchor).some((cell) => cell.col === col && cell.row === row),
    );

  return (
    inHouse ||
    inPond ||
    atWell ||
    atLeftTree ||
    atRightTree ||
    atFence ||
    atGardenFence ||
    atStall
  );
};

export type StallPlacementContext = {
  plots: Record<string, GardenPlot>;
  placedFences: readonly GardenFencePlacement[];
  soilTiles: readonly GardenCell[];
  unlockedCells: readonly GardenCell[];
  player: PlayerPosition;
};
// A stall can go on any open grass that is not the other stall, a plot, a path, a fence, or the capybara.
export const canPlaceStallAt = (
  stall: StallId,
  anchor: GardenCell,
  context: StallPlacementContext,
): boolean => {
  const otherStall = stall === 'market' ? 'seed' : 'market';
  const otherCells = getStallFootprint(activeStallPositions[otherStall]);
  const player = playerCell(context.player);
  return getStallFootprint(anchor).every(({ col, row }) => {
    if (col < 0 || col >= GARDEN_COLS || row < 0 || row >= GARDEN_ROWS) return false;
    const same = (cell: GardenCell) => cell.col === col && cell.row === row;
    if (Object.prototype.hasOwnProperty.call(context.plots, `${col},${row}`)) return false;
    if (GARDEN_PATH_CELLS.some(same)) return false;
    if (context.soilTiles.some(same)) return false;
    if (otherCells.some(same)) return false;
    if (player.col === col && player.row === row) return false;
    if (context.placedFences.some((fence) => fence.col === col && fence.row === row)) return false;
    if (!context.unlockedCells.some(same) && GARDEN_SCENERY_CELLS.some(same)) return false;
    return !isBlocked(col, row, context.placedFences, context.unlockedCells, true);
  });
};

export const canPlaceGardenCell = (
  cell: GardenCell,
  plots: Record<string, GardenPlot>,
  placedFences: readonly GardenFencePlacement[],
  blockedCells: readonly GardenCell[] = [],
  unlockedCells: readonly GardenCell[] = [],
): boolean => {
  if (!isGardenCell(cell)) return false;
  const { col, row } = cell;
  const key = `${col},${row}`;
  return (
    !Object.prototype.hasOwnProperty.call(plots, key) &&
    !GARDEN_PATH_CELLS.some((pathCell) => pathCell.col === col && pathCell.row === row) &&
    (unlockedCells.some((unlocked) => unlocked.col === col && unlocked.row === row) ||
      !GARDEN_SCENERY_CELLS.some((sceneryCell) => sceneryCell.col === col && sceneryCell.row === row)) &&
    !blockedCells.some((blockedCell) => blockedCell.col === col && blockedCell.row === row) &&
    !isBlocked(col, row, placedFences, unlockedCells)
  );
};

export const canPlayerOccupy = (
  player: PlayerPosition,
  placedFences: readonly GardenFencePlacement[] = [],
  unlockedCells: readonly GardenCell[] = [],
): boolean => {
  if (!Number.isFinite(player.col) || !Number.isFinite(player.row)) return false;
  const centerCol = player.col + PLAYER_CENTER_OFFSET_TILES;
  const centerRow = player.row + PLAYER_CENTER_OFFSET_TILES;
  const minCol = Math.floor(centerCol - PLAYER_RADIUS);
  const maxCol = Math.floor(centerCol + PLAYER_RADIUS - Number.EPSILON);
  const minRow = Math.floor(centerRow - PLAYER_RADIUS);
  const maxRow = Math.floor(centerRow + PLAYER_RADIUS - Number.EPSILON);
  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      if (isBlocked(col, row, placedFences, unlockedCells)) return false;
    }
  }
  return true;
};

export const resolvePlayerPosition = (
  player: PlayerPosition,
  placedFences: readonly GardenFencePlacement[] = [],
  unlockedCells: readonly GardenCell[] = [],
): PlayerPosition => {
  if (canPlayerOccupy(player, placedFences, unlockedCells)) return player;
  for (let distance = 0.05; distance <= 2; distance += 0.05) {
    for (let step = 0; step < 64; step += 1) {
      const angle = (step * Math.PI) / 32;
      const candidate = {
        col: player.col + Math.cos(angle) * distance,
        row: player.row + Math.sin(angle) * distance,
      };
      if (canPlayerOccupy(candidate, placedFences, unlockedCells)) return candidate;
    }
  }
  return { col: 7, row: 6 };
};

export const movePlayerByVector = (
  player: PlayerPosition,
  input: MovementVector,
  deltaSeconds: number,
  placedFences: readonly GardenFencePlacement[] = [],
  unlockedCells: readonly GardenCell[] = [],
): PlayerPosition => {
  const magnitude = Math.hypot(input.x, input.y);
  if (magnitude === 0 || deltaSeconds <= 0) return player;

  const distance =
    Math.min(deltaSeconds, 0.05) * PLAYER_SPEED_TILES_PER_SECOND * Math.min(magnitude, 1);
  const deltaCol = (input.x / magnitude) * distance;
  const deltaRow = (input.y / magnitude) * distance;
  let col = player.col;
  let row = player.row;

  if (canPlayerOccupy({ col: col + deltaCol, row }, placedFences, unlockedCells)) {
    col += deltaCol;
  }
  if (canPlayerOccupy({ col, row: row + deltaRow }, placedFences, unlockedCells)) {
    row += deltaRow;
  }

  return col === player.col && row === player.row ? player : { col, row };
};

export const findPlayerPath = (
  start: PlayerPosition,
  destination: PlayerPosition,
  placedFences: readonly GardenFencePlacement[] = [],
  unlockedCells: readonly GardenCell[] = [],
): PlayerPosition[] => {
  const step = 0.25;
  const columns = GARDEN_COLS / step;
  const rows = GARDEN_ROWS / step;
  const nodeCount = columns * rows;
  const toNode = (col: number, row: number) => row * columns + col;
  const toPosition = (node: number): PlayerPosition => ({
    col: (node % columns) * step,
    row: Math.floor(node / columns) * step,
  });
  const positionDistanceSquared = (a: PlayerPosition, b: PlayerPosition) =>
    (a.col - b.col) ** 2 + (a.row - b.row) ** 2;
  const nearestSafeNode = (position: PlayerPosition) => {
    const centerCol = Math.max(0, Math.min(columns - 1, Math.round(position.col / step)));
    const centerRow = Math.max(0, Math.min(rows - 1, Math.round(position.row / step)));
    let nearest: number | null = null;
    let nearestDistance = Infinity;
    for (let row = Math.max(0, centerRow - 8); row <= Math.min(rows - 1, centerRow + 8); row += 1) {
      for (let col = Math.max(0, centerCol - 8); col <= Math.min(columns - 1, centerCol + 8); col += 1) {
        const node = toNode(col, row);
        const candidate = toPosition(node);
        if (!canPlayerOccupy(candidate, placedFences, unlockedCells)) continue;
        const distance = positionDistanceSquared(candidate, position);
        if (distance < nearestDistance) {
          nearest = node;
          nearestDistance = distance;
        }
      }
    }
    return nearest;
  };

  if (!Number.isFinite(destination.col) || !Number.isFinite(destination.row)) return [];
  const safeStart = resolvePlayerPosition(start, placedFences, unlockedCells);
  const startNode = nearestSafeNode(safeStart);
  if (startNode === null) return [];

  const targetCol = Math.max(0, Math.min(columns - 1, Math.round(destination.col / step)));
  const targetRow = Math.max(0, Math.min(rows - 1, Math.round(destination.row / step)));
  const targetNode = toNode(targetCol, targetRow);
  const targetIsWalkable = canPlayerOccupy(toPosition(targetNode), placedFences, unlockedCells);
  const costs = new Float64Array(nodeCount);
  costs.fill(Infinity);
  const parents = new Int32Array(nodeCount);
  parents.fill(-1);
  const closed = new Uint8Array(nodeCount);
  const frontier: { node: number; cost: number; priority: number }[] = [];
  const push = (entry: { node: number; cost: number; priority: number }) => {
    let index = frontier.length;
    frontier.push(entry);
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      const parent = frontier[parentIndex];
      if (parent.priority <= entry.priority) break;
      frontier[index] = parent;
      index = parentIndex;
    }
    frontier[index] = entry;
  };
  const pop = () => {
    const first = frontier[0];
    const last = frontier.pop();
    if (frontier.length > 0 && last) {
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        if (left >= frontier.length) break;
        const child =
          right < frontier.length && frontier[right].priority < frontier[left].priority
            ? right
            : left;
        if (frontier[child].priority >= last.priority) break;
        frontier[index] = frontier[child];
        index = child;
      }
      frontier[index] = last;
    }
    return first;
  };

  const target = destination;
  const heuristic = (position: PlayerPosition) => Math.sqrt(positionDistanceSquared(position, target));
  const startPosition = toPosition(startNode);
  costs[startNode] = 0;
  push({ node: startNode, cost: 0, priority: heuristic(startPosition) });

  let bestNode = startNode;
  let bestDistance = positionDistanceSquared(startPosition, target);
  while (frontier.length > 0) {
    const currentEntry = pop();
    if (!currentEntry) break;
    const current = currentEntry.node;
    if (closed[current] || currentEntry.cost !== costs[current]) continue;
    closed[current] = 1;

    const currentPosition = toPosition(current);
    const distanceToDestination = positionDistanceSquared(currentPosition, target);
    if (
      distanceToDestination < bestDistance ||
      (distanceToDestination === bestDistance && costs[current] < costs[bestNode])
    ) {
      bestNode = current;
      bestDistance = distanceToDestination;
    }
    if (targetIsWalkable && current === targetNode) {
      bestNode = current;
      break;
    }

    const currentCol = current % columns;
    const currentRow = Math.floor(current / columns);
    for (let deltaRow = -1; deltaRow <= 1; deltaRow += 1) {
      for (let deltaCol = -1; deltaCol <= 1; deltaCol += 1) {
        if (deltaCol === 0 && deltaRow === 0) continue;
        const nextCol = currentCol + deltaCol;
        const nextRow = currentRow + deltaRow;
        if (nextCol < 0 || nextCol >= columns || nextRow < 0 || nextRow >= rows) continue;
        const nextNode = toNode(nextCol, nextRow);
        if (closed[nextNode]) continue;
        const nextPosition = toPosition(nextNode);
        if (!canPlayerOccupy(nextPosition, placedFences, unlockedCells)) continue;
        const diagonal = deltaCol !== 0 && deltaRow !== 0;
        if (
          diagonal &&
          (!canPlayerOccupy({ col: currentPosition.col + deltaCol * step, row: currentPosition.row }, placedFences, unlockedCells) ||
            !canPlayerOccupy({ col: currentPosition.col, row: currentPosition.row + deltaRow * step }, placedFences, unlockedCells))
        ) {
          continue;
        }

        const nextCost = currentEntry.cost + step * (diagonal ? Math.SQRT2 : 1);
        if (nextCost >= costs[nextNode]) continue;
        costs[nextNode] = nextCost;
        parents[nextNode] = current;
        push({ node: nextNode, cost: nextCost, priority: nextCost + heuristic(nextPosition) });
      }
    }
  }

  const route: PlayerPosition[] = [];
  for (let node = bestNode; node !== -1; node = parents[node]) route.push(toPosition(node));
  route.reverse();
  if (route.length === 0) return [];

  const waypoints: PlayerPosition[] = [];
  if (positionDistanceSquared(safeStart, route[0]) > 0.0004) waypoints.push(route[0]);
  for (let index = 1; index < route.length; index += 1) {
    const previous = route[index - 1];
    const current = route[index];
    const next = route[index + 1];
    const directionChanged =
      !next ||
      Math.sign(current.col - previous.col) !== Math.sign(next.col - current.col) ||
      Math.sign(current.row - previous.row) !== Math.sign(next.row - current.row);
    if (directionChanged) waypoints.push(current);
  }
  return waypoints;
};

type PlayerPathCandidate = {
  cell: GardenCell;
  facing: Direction;
};

const findBestPathToCandidateCells = (
  start: PlayerPosition,
  candidates: readonly PlayerPathCandidate[],
  placedFences: readonly GardenFencePlacement[],
  unlockedCells: readonly GardenCell[],
): { path: PlayerPosition[]; destination: PlayerPosition; facing: Direction } | null => {
  let best: { path: PlayerPosition[]; destination: PlayerPosition; facing: Direction } | null = null;
  let bestDistance = Infinity;

  for (const candidate of candidates) {
    const destination = {
      col: candidate.cell.col + 0.5 - PLAYER_CENTER_OFFSET_TILES,
      row: candidate.cell.row + 0.5 - PLAYER_CENTER_OFFSET_TILES,
    };
    if (!canPlayerOccupy(destination, placedFences, unlockedCells)) continue;

    const path = findPlayerPath(start, destination, placedFences, unlockedCells);
    const endpoint = path[path.length - 1] ?? start;
    if (Math.hypot(endpoint.col - destination.col, endpoint.row - destination.row) > 0.18) {
      continue;
    }

    let distance = 0;
    let previous = start;
    for (const waypoint of path) {
      distance += Math.hypot(waypoint.col - previous.col, waypoint.row - previous.row);
      previous = waypoint;
    }
    if (distance >= bestDistance) continue;

    bestDistance = distance;
    best = { path, destination, facing: candidate.facing };
  }

  return best;
};

export const findPlayerPathToAdjacentCell = (
  start: PlayerPosition,
  target: GardenCell,
  placedFences: readonly GardenFencePlacement[] = [],
  unlockedCells: readonly GardenCell[] = [],
): { path: PlayerPosition[]; destination: PlayerPosition; facing: Direction } | null =>
  findBestPathToCandidateCells(
    start,
    [
      { cell: { col: target.col - 1, row: target.row }, facing: 'right' },
      { cell: { col: target.col + 1, row: target.row }, facing: 'left' },
      { cell: { col: target.col, row: target.row - 1 }, facing: 'down' },
      { cell: { col: target.col, row: target.row + 1 }, facing: 'up' },
    ],
    placedFences,
    unlockedCells,
  );

// Pond cells are impassable, and the player's collision radius overlaps the
// tile next to a pond edge, so the capybara cannot stand immediately beside
// the water. Path to the first ring the player can safely occupy (one empty
// bank tile between the capybara and the pond), facing the water.
export const findPlayerPathToFishingPond = (
  start: PlayerPosition,
  placedFences: readonly GardenFencePlacement[] = [],
  unlockedCells: readonly GardenCell[] = [],
): { path: PlayerPosition[]; destination: PlayerPosition; facing: Direction } | null => {
  const { minCol, maxCol, minRow, maxRow } = FISHING_POND_RECT;
  const candidates: PlayerPathCandidate[] = [];

  for (let col = minCol; col <= maxCol; col += 1) {
    candidates.push({ cell: { col, row: minRow - 2 }, facing: 'down' });
    candidates.push({ cell: { col, row: maxRow + 2 }, facing: 'up' });
  }
  for (let row = minRow; row <= maxRow; row += 1) {
    candidates.push({ cell: { col: minCol - 2, row }, facing: 'right' });
    candidates.push({ cell: { col: maxCol + 2, row }, facing: 'left' });
  }

  return findBestPathToCandidateCells(start, candidates, placedFences, unlockedCells);
};

export const applyWatering = (plot: GardenPlot, now: number): GardenPlot | null => {
  if (
    !plot.crop ||
    !Object.prototype.hasOwnProperty.call(CROPS, plot.crop) ||
    plot.stage >= 2 ||
    (plot.wateredUntil !== null && plot.wateredUntil > now)
  ) {
    return null;
  }
  const stageDuration = growthStageDuration(plot);
  return {
    ...plot,
    wateredUntil: now + stageDuration,
    ...(plot.fertilizer ? { growthDuration: stageDuration } : {}),
  };
};

export const advanceGrowth = (
  plot: GardenPlot,
  now: number,
): GardenPlot => {
  if (plot.crop === null || plot.wateredUntil === null || now < plot.wateredUntil) {
    return plot;
  }
  return {
    ...plot,
    stage: Math.min(plot.stage + 1, 2) as GardenPlot['stage'],
    wateredUntil: null,
    ...(plot.growthDuration === undefined ? {} : { growthDuration: null }),
  };
};

const growthStageDuration = (plot: GardenPlot) => {
  if (!plot.crop || !Object.prototype.hasOwnProperty.call(CROPS, plot.crop)) return 0;
  const reduction = plot.fertilizer ? FERTILIZERS[plot.fertilizer]?.growthReduction ?? 0 : 0;
  return (CROPS[plot.crop].growMs / 3) * (1 - reduction);
};

export const applyFertilizer = (
  plot: GardenPlot,
  fertilizer: FertilizerType,
  now: number,
): GardenPlot | null => {
  const currentPlot = advanceGrowth(plot, now);
  if (
    !currentPlot.crop ||
    !Object.prototype.hasOwnProperty.call(CROPS, currentPlot.crop) ||
    currentPlot.stage >= 2 ||
    currentPlot.fertilizer ||
    !FERTILIZERS[fertilizer]
  ) {
    return null;
  }
  const reduction = FERTILIZERS[fertilizer].growthReduction;
  const fallbackDuration = CROPS[currentPlot.crop].growMs / 3;
  const currentDuration =
    isFiniteNumber(currentPlot.growthDuration) && currentPlot.growthDuration > 0
      ? currentPlot.growthDuration
      : fallbackDuration;
  const remaining =
    currentPlot.wateredUntil === null || !isFiniteNumber(currentPlot.wateredUntil)
      ? 0
      : Math.max(0, currentPlot.wateredUntil - now);
  const reducedRemaining = remaining * (1 - reduction);
  const isWatered = currentPlot.wateredUntil !== null && currentPlot.wateredUntil > now;
  const wateredUntil = isWatered ? now + reducedRemaining : currentPlot.wateredUntil;
  // Clamp at 0: a malformed stored duration must not produce a negative duration that makes
  // the crop look instantly ripe (and that the server would reject on the next sync).
  const growthDuration = isWatered
    ? Math.max(0, currentDuration - remaining + reducedRemaining)
    : currentPlot.growthDuration ?? null;
  return { ...currentPlot, fertilizer, wateredUntil, growthDuration };
};

export const getCropGrowthProgress = (
  plot: GardenPlot,
  now: number,
): { progress: number; needsWater: boolean } | null => {
  const currentPlot = advanceGrowth(plot, now);
  if (!currentPlot.crop || !Object.prototype.hasOwnProperty.call(CROPS, currentPlot.crop)) return null;
  const stage = [0, 1, 2].includes(currentPlot.stage as number) ? currentPlot.stage : 0;
  if (stage >= 2) {
    return { progress: 1, needsWater: false };
  }

  const computedDuration = growthStageDuration(currentPlot);
  const stageDuration =
    isFiniteNumber(currentPlot.growthDuration) && currentPlot.growthDuration > 0
      ? currentPlot.growthDuration
      : computedDuration;
  const wateredUntil = currentPlot.wateredUntil;
  const needsWater = wateredUntil === null || !isFiniteNumber(wateredUntil);
  let stageProgress = 0;
  if (!needsWater && stageDuration > 0) {
    stageProgress = 1 - Math.max(0, wateredUntil - now) / stageDuration;
  }
  if (!Number.isFinite(stageProgress)) stageProgress = 0;
  return {
    progress: Math.min(1, Math.max(0, (stage + stageProgress) / 3)),
    needsWater,
  };
};
