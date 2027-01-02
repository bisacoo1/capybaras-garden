import { recordStarPassAction } from './starPassActions';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  advanceDailyTask,
  advanceGrowth,
  applyFertilizer,
  awardExperience,
  applyWatering,
  calculateHarvestSale,
  calculateGoldenCarrotSale,
  canPlaceGardenCell,
  canPlayerOccupy,
  completeAnimalRequest,
  claimDailyGift as claimDailyGiftState,
  createDailyProgressState,
  createEmptyFertilizerInventory,
  createAnimalRequests,
  createEmptyPlots,
  getPlantingBlockReason,
  mergeSavedPlots,
  createPetCareState,
  CROPS,
  decayPetCare,
  purchaseFertilizer,
  purchaseFertilizerWithGems,
  facingPlotKey,
  GARDEN_FENCE_PRICE,
  GARDEN_SOIL_PRICE,
  GARDEN_COLS,
  GARDEN_ROWS,
  isGardenCell,
  isGardenPlotKey,
  GUARD_DOG_FEED_PRICE,
  purchaseGardenItem,
  purchaseSeeds,
  refreshAnimalRequests as refreshAnimalRequestState,
  refreshDailyProgressState,
  restorePetCare,
  rollGoldenCarrot,
  type AnimalDeliveryResult,
  type AnimalId,
  type AnimalRequestState,
  type DailyProgressState,
  type DailyTaskId,
  type GardenBuildPlacementResult,
  type GardenCell,
  type CropType,
  type Direction,
  type FertilizerType,
  type GardenFencePlacement,
  type GardenPlot,
  type PlayerPosition,
  type PetCareState,
  DEFAULT_STALL_POSITIONS,
  canPlaceStallAt,
  normalizeStallPositions,
  setActiveStallPositions,
  ANIMAL_REQUEST_DELAY_MS,
  CROP_TYPES_LIST,
  DAILY_TASKS,
  type StallId,
  type StallPositions,
} from './gameRules';
import {
  FARM_LOT_PRICE,
  FARM_PLOW_TILE_PRICE,
  FARM_SNOW_TRUCK_PRICE,
  FARM_TRACTOR_PRICE,
  FARM_TREE_PRICE,
  createInitialFarmLotSave,
  getFarmCellKey,
  getFarmCropGrowth,
  getFarmTreeFruitRegrowMs,
  isFarmFieldCell,
  isFarmTreeFruitReady,
  isOrchardSpot,
  isSnowCleared,
  getChristmasSnowDepth,
  getSnowSeasonKey,
  normalizeFarmLotSave,
  selectFarmPlowTiles,
  type FarmCell,
  type FarmLotSave,
  type FarmTreeType,
} from './farmLotRules';
import {
  createEmptyEquippedOutfits,
  equipWardrobeItem,
  getWardrobeItem,
  purchaseWardrobeItem,
  removeWardrobeItem,
  sanitizeEquippedOutfits,
  type EquippedOutfits,
} from './wardrobe';
import {
  createEmptyGirlEquippedOutfits,
  equipGirlWardrobeItem,
  getGirlWardrobeItem,
  normalizeSavedCapybaraType,
  purchaseGirlWardrobeItem,
  removeGirlWardrobeItem,
  sanitizeGirlEquippedOutfits,
  type CapybaraType,
  type GirlEquippedOutfits,
} from './girlWardrobe';
import {
  createStarterDecorations,
  DECORATION_SPOTS,
  getDecorationItem,
  type PlacedDecorations,
} from './decoration';
import {
  removeObstacleAt as removeObstacleAtCell,
  buyLandParcel as buyLandParcelRule,
} from './landRules';
import {
  isHolidayDecorationOnSale,
  placeOwnedDecoration,
  purchaseDecorationItem,
} from './decorationRules';
import {
  applyFriendGift,
  spendFriendGift,
  type FriendGiftContents,
} from './friendGiftRules';
import { clearFriendCollectedPlot } from './guardDog';
import {
  buyFishingRod as buyFishingRodRule,
  completeFishingRequest as completeFishingRequestRule,
  createFishingProgressState,
  equipFishingRod as equipFishingRodRule,
  FISHING_REQUEST_ANIMALS,
  getFishingMoodBoost,
  normalizeFishingProgress,
  recordFishingCatch,
  refreshFishingRequests as refreshFishingRequestsRule,
  sellFishingCatchBatch as sellFishingCatchBatchRule,
  startFishingCast as startFishingCastRule,
  type FishingCatchId,
  type FishingPendingCatch,
  type FishingProgressState,
  type FishingRequestAnimalId,
  type FishingRequestDeliveryResult,
  type FishingRodId,
} from './fishingRules';
import { getManilaDateKey } from './seasonalTheme';
import {
  claimNewYearReward as claimNewYearRewardRule,
  createNewYearProgressState,
  NEW_YEAR_REWARD_OUTFIT_IDS,
  markNewYearCelebrationSeen as markNewYearCelebrationSeenRule,
  sanitizeNewYearProgress,
  type NewYearProgressState,
} from './newYearRules';
import { HERO_FOLDERS, type HeroId } from './heroIds';

export const DEFAULT_MUSIC_VOLUME = 0.4;

type Settings = {
  musicEnabled: boolean;
  soundEnabled: boolean;
  musicVolume: number;
  christmasThemeEnabled: boolean;
};
type PlayerActionContext = { player: PlayerPosition; facing: Direction };
export type { FriendGiftContents } from './friendGiftRules';
export type GameSaveSnapshot = Pick<
  GameState,
  | 'coins'
  | 'gems'
  | 'level'
  | 'xp'
  | 'seeds'
  | 'harvests'
  | 'goldenCarrots'
  | 'fertilizerInventory'
  | 'eventTickets'
  | 'plots'
  | 'soilInventory'
  | 'fenceInventory'
  | 'gardenSoilTiles'
  | 'placedGardenFences'
  | 'unlockedCells'
  | 'stallPositions'
  | 'removedObstacles'
  | 'expandedParcels'
  | 'player'
  | 'facing'
  | 'walkFrame'
  | 'selectedSeed'
  | 'settings'
  | 'selectedCapybara'
  | 'selectedHero'
  | 'ownedHeroes'
  | 'ownedOutfits'
  | 'equippedOutfits'
  | 'girlOwnedOutfits'
  | 'girlEquippedOutfits'
  | 'ownedDecorations'
  | 'placedDecorations'
  | 'animalRequests'
  | 'petCare'
  | 'daily'
  | 'appliedFriendGiftIds'
  | 'farmLot'
  | 'fishing'
  | 'newYear'
>;
type PersistedGameState = GameSaveSnapshot;

type GameState = {
  coins: number;
  gems: number;
  level: number;
  xp: number;
  seeds: Record<CropType, number>;
  harvests: Record<CropType, number>;
  goldenCarrots: number;
  fertilizerInventory: Record<FertilizerType, number>;
  eventTickets: number;
  plots: Record<string, GardenPlot>;
  soilInventory: number;
  fenceInventory: number;
  gardenSoilTiles: GardenCell[];
  placedGardenFences: GardenFencePlacement[];
  unlockedCells: GardenCell[];
  stallPositions: StallPositions;
  removedObstacles: string[];
  expandedParcels: string[];
  player: PlayerPosition;
  facing: Direction;
  walkFrame: number;
  selectedSeed: CropType;
  settings: Settings;
  selectedCapybara: CapybaraType | null;
  selectedHero: HeroId | null;
  ownedHeroes: HeroId[];
  ownedOutfits: string[];
  equippedOutfits: EquippedOutfits;
  girlOwnedOutfits: string[];
  girlEquippedOutfits: GirlEquippedOutfits;
  ownedDecorations: string[];
  placedDecorations: PlacedDecorations;
  animalRequests: AnimalRequestState;
  petCare: PetCareState;
  daily: DailyProgressState;
  appliedFriendGiftIds: string[];
  farmLot: FarmLotSave;
  fishing: FishingProgressState;
  newYear: NewYearProgressState;
  commitPlayerPosition: (player: PlayerPosition, facing: Direction) => void;
  waterFacingPlot: (context?: PlayerActionContext, now?: number) => 'watered' | 'empty' | 'dry' | 'ripe';
  plantOrHarvest: (
    context?: PlayerActionContext,
    now?: number,
  ) => 'planted' | 'harvested' | 'golden-harvested' | 'no-seeds' | 'locked' | 'not-ripe' | 'empty';
  fertilizeFacingPlot: (
    fertilizer: FertilizerType,
    context?: PlayerActionContext,
    now?: number,
  ) => 'fertilized' | 'empty' | 'ripe' | 'already-fertilized' | 'no-fertilizer';
  selectSeed: (crop: CropType) => void;
  buySeed: (crop: CropType, quantity?: number) => 'bought' | 'locked' | 'poor' | 'invalid';
  buyFertilizer: (fertilizer: FertilizerType) => 'bought' | 'locked' | 'poor';
  buyFertilizerWithGems: (fertilizer: FertilizerType) => 'bought' | 'locked' | 'poor';
  buySoilTile: () => 'bought' | 'poor';
  buyFenceSegment: () => 'bought' | 'poor';
  placeSoilTile: (
    cell: GardenCell,
    blockedCells?: readonly GardenCell[],
  ) => GardenBuildPlacementResult;
  placeFenceSegment: (
    cell: GardenCell,
    orientation: GardenFencePlacement['orientation'],
    blockedCells?: readonly GardenCell[],
  ) => GardenBuildPlacementResult;
  sellHarvest: (crop: CropType) => number;
  sellHarvestBatch: (
    requested: Partial<Record<CropType, number>>,
    goldenCarrotsRequested?: number,
  ) => {
    coinsEarned: number;
    sold: Record<CropType, number>;
    goldenCarrotsSold: number;
    totalSold: number;
  };
  buyOutfit: (id: string) => 'bought' | 'owned' | 'poor' | 'missing';
  equipOutfit: (id: string) => 'equipped' | 'not-owned' | 'missing';
  removeOutfit: (id: string) => 'removed' | 'not-equipped' | 'missing';
  buyGirlOutfit: (id: string, bypassSeasonalGate?: boolean) => 'bought' | 'owned' | 'poor' | 'unavailable' | 'missing';
  equipGirlOutfit: (id: string) => 'equipped' | 'not-owned' | 'missing';
  removeGirlOutfit: (id: string) => 'removed' | 'not-equipped' | 'missing';
  selectCapybara: (type: CapybaraType) => void;
  selectHero: (hero: HeroId | null) => void;
  unlockHero: (hero: HeroId) => void;
  buyDecoration: (id: string) => 'bought' | 'owned' | 'poor' | 'missing';
  placeDecoration: (id: string) => 'placed' | 'not-owned' | 'missing';
  refreshAnimalRequests: (now?: number) => void;
  submitAnimalRequest: (animal: AnimalId, now?: number) => AnimalDeliveryResult;
  tickPetCare: (now?: number) => void;
  feedCapy: (crop: CropType, now?: number) => boolean;
  batheCapy: (now?: number) => void;
  sleepCapy: (now?: number) => void;
  cuddleCapy: (now?: number) => void;
  refreshDailyProgress: (now?: number) => void;
  claimDailyGift: (now?: number) => boolean;
  startFishingCast: (now?: number) => {
    result: 'started' | 'limit';
    rodId: FishingRodId;
    pendingCatch: FishingPendingCatch | null;
  };
  completeFishingCatch: (pending: FishingPendingCatch, now?: number) => void;
  buyFishingRod: (rodId: FishingRodId) => 'bought' | 'owned' | 'poor' | 'locked';
  equipFishingRod: (rodId: FishingRodId) => void;
  sellFishingCatch: (
    selection: Partial<Record<FishingCatchId, number>>,
  ) => { coinsEarned: number; totalSold: number };
  refreshFishingRequests: (now?: number) => void;
  submitFishingRequest: (
    animal: FishingRequestAnimalId,
    now?: number,
  ) => FishingRequestDeliveryResult;
  claimNewYearReward: (now?: number) => 'claimed' | 'already-claimed' | 'not-available';
  markNewYearCelebrationSeen: (yearKey: string) => void;
  payFriendGift: (contents: FriendGiftContents) => 'paid' | 'insufficient' | 'invalid';
  collectFriendCrop: (crop: CropType) => void;
  reconcileFriendCropCollection: (plotKey: string, crop: CropType, collectedAt: string) => void;
  chargeGuardDogFeed: () => void;
  claimFriendGift: (
    giftId: string,
    contents: FriendGiftContents,
  ) => 'applied' | 'already-applied' | 'overflow' | 'invalid';
  recordDailyTask: (task: DailyTaskId, now?: number) => void;
  tickGrowth: (now?: number) => void;
  toggleMusic: (enabled: boolean) => void;
  setMusicVolume: (volume: number) => void;
  toggleSound: (enabled: boolean) => void;
  resetSave: () => void;
  removeObstacleAt: (cell: GardenCell) => 'removed' | 'none';
  removeSoilTile: (cell: GardenCell) => 'removed' | 'has-crop' | 'none';
  moveStall: (stall: StallId, anchor: GardenCell) => 'moved' | 'blocked';
  removeFenceAt: (cell: GardenCell) => 'removed' | 'none';
  buyLandParcel: (id: string) => 'bought' | 'owned' | 'poor' | 'missing';
  buyFarmLot: () => 'bought' | 'owned' | 'poor';
  buyFarmVehicle: (vehicle: 'tractor' | 'snowTruck') => 'bought' | 'owned' | 'poor' | 'not-owned';
  setFarmLot: (farmLot: FarmLotSave) => void;
  confirmFarmPlow: (first: FarmCell, last: FarmCell) =>
    | { result: 'plowed'; cells: FarmCell[] }
    | { result: 'poor' | 'empty' | 'not-owned'; cells: FarmCell[] };
  tillFarmTile: (cell: FarmCell) => 'tilled' | 'poor' | 'blocked' | 'snowy';
  clearFarmSnowTile: (cell: FarmCell, seasonKey: string) => 'cleared' | 'blocked';
  confirmFarmSnowClearing: (
    cells: FarmCell[],
    seasonKey: string,
  ) => { result: 'cleared'; cells: FarmCell[] } | { result: 'poor' | 'empty' | 'not-owned'; cells: FarmCell[] };
  plantFarmCrop: (cell: FarmCell, now?: number) =>
    | 'planted'
    | 'blocked'
    | 'snowy'
    | 'occupied'
    | 'locked'
    | 'no-seeds';
  waterFarmCrop: (cell: FarmCell, now?: number) => 'watered' | 'empty' | 'already-watered' | 'ripe';
  fertilizeFarmCrop: (
    cell: FarmCell,
    fertilizer: FertilizerType,
    now?: number,
  ) => 'fertilized' | 'empty' | 'ripe' | 'already-fertilized' | 'no-fertilizer';
  harvestFarmCrop: (cell: FarmCell, now?: number) => 'harvested' | 'empty' | 'not-ripe';
  plantFarmTree: (spot: string, type: FarmTreeType) => 'planted' | 'blocked' | 'occupied' | 'poor';
  waterFarmTree: (spot: string, now?: number) => 'watered' | 'empty' | 'already-watered';
  harvestFarmTree: (spot: string, now?: number) => 'harvested' | 'empty' | 'not-ready';
  toggleChristmasTheme: (enabled: boolean) => void;
  grantTestingCurrency: (coins: number, gems: number) => void;
};

const selectPersistedGameState = (state: GameState): GameSaveSnapshot => ({
  coins: state.coins,
  gems: state.gems,
  level: state.level,
  xp: state.xp,
  seeds: state.seeds,
  harvests: state.harvests,
  goldenCarrots: state.goldenCarrots,
  fertilizerInventory: state.fertilizerInventory,
  eventTickets: state.eventTickets,
  plots: Object.fromEntries(
    Object.entries(state.plots).map(([key, plot]) => [
      key,
      { ...plot, isGolden: plot.isGolden === true },
    ]),
  ),
  soilInventory: state.soilInventory,
  fenceInventory: state.fenceInventory,
  gardenSoilTiles: state.gardenSoilTiles,
  placedGardenFences: state.placedGardenFences,
  unlockedCells: state.unlockedCells,
  stallPositions: state.stallPositions,
  removedObstacles: state.removedObstacles,
  expandedParcels: state.expandedParcels,
  player: state.player,
  facing: state.facing,
  walkFrame: state.walkFrame,
  selectedSeed: state.selectedSeed,
  settings: state.settings,
  selectedCapybara: state.selectedCapybara,
  selectedHero: state.selectedHero,
  ownedHeroes: state.ownedHeroes,
  ownedOutfits: state.ownedOutfits,
  equippedOutfits: state.equippedOutfits,
  girlOwnedOutfits: state.girlOwnedOutfits,
  girlEquippedOutfits: state.girlEquippedOutfits,
  ownedDecorations: state.ownedDecorations,
  placedDecorations: state.placedDecorations,
  animalRequests: state.animalRequests,
  petCare: state.petCare,
  daily: state.daily,
  appliedFriendGiftIds: state.appliedFriendGiftIds,
  farmLot: state.farmLot,
  fishing: state.fishing,
  newYear: state.newYear,
});

const initialState = () => {
  const decorations = createStarterDecorations();
  return {
    coins: 500,
    gems: 0,
    level: 1,
    xp: 0,
    seeds: {
      carrot: 3,
      daisy: 0,
      strawberry: 0,
      sunflower: 0,
      cabbage: 0,
      corn: 0,
      eggplant: 0,
      pumpkin: 0,
      watermelon: 0,
      pineapple: 0,
    },
    harvests: {
      carrot: 0,
      daisy: 0,
      strawberry: 0,
      sunflower: 0,
      cabbage: 0,
      corn: 0,
      eggplant: 0,
      pumpkin: 0,
      watermelon: 0,
      pineapple: 0,
    },
    goldenCarrots: 0,
    fertilizerInventory: createEmptyFertilizerInventory(),
    eventTickets: 0,
    plots: createEmptyPlots(),
    soilInventory: 0,
    fenceInventory: 0,
    gardenSoilTiles: [],
    placedGardenFences: [],
    unlockedCells: [],
    stallPositions: { ...DEFAULT_STALL_POSITIONS },
    removedObstacles: [],
    expandedParcels: [],
    player: { col: 7, row: 6 },
    facing: 'up' as Direction,
    walkFrame: 0,
    selectedSeed: 'carrot' as CropType,
    settings: {
      musicEnabled: true,
      soundEnabled: true,
      musicVolume: DEFAULT_MUSIC_VOLUME,
      christmasThemeEnabled: true,
    },
    selectedCapybara: null as CapybaraType | null,
    selectedHero: null as HeroId | null,
    ownedHeroes: [] as HeroId[],
    ownedOutfits: [],
    equippedOutfits: createEmptyEquippedOutfits(),
    girlOwnedOutfits: [],
    girlEquippedOutfits: createEmptyGirlEquippedOutfits(),
    ownedDecorations: decorations.owned,
    placedDecorations: decorations.placed,
    animalRequests: createAnimalRequests(),
    petCare: createPetCareState(),
    daily: createDailyProgressState(),
    appliedFriendGiftIds: [],
    farmLot: createInitialFarmLotSave(),
    fishing: createFishingProgressState(),
    newYear: createNewYearProgressState(),
  };
};

const giveEmergencySeedIfNeeded = (
  state: Pick<GameState, 'coins' | 'seeds' | 'harvests' | 'goldenCarrots' | 'plots'>,
) => {
  const hasSeeds = Object.values(state.seeds).some((amount) => amount > 0);
  const hasHarvest =
    state.goldenCarrots > 0 || Object.values(state.harvests).some((amount) => amount > 0);
  const hasGrowingCrop = Object.values(state.plots).some((plot) => plot.crop !== null);
  if (state.coins < 100 && !hasSeeds && !hasHarvest && !hasGrowingCrop) {
    return { ...state.seeds, carrot: 1 };
  }
  return state.seeds;
};

// --- Save sanitizers used by persist merge ----------
// Persisted/cloud saves are untrusted input (older app versions, edited storage, partial writes).
// Every field is re-validated with a per-field fallback to the fresh-game default, so one bad
// value can neither crash planting/rendering nor poison an economy counter forever.
const CROP_TYPES: CropType[] = CROP_TYPES_LIST;

const nonNegativeIntOr = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;

const sanitizeCropCounts = (
  saved: Partial<Record<CropType, unknown>> | undefined,
  current: Record<CropType, number>,
): Record<CropType, number> =>
  Object.fromEntries(
    CROP_TYPES.map((crop) => [crop, nonNegativeIntOr(saved?.[crop], current[crop])]),
  ) as Record<CropType, number>;

const sanitizeCellArray = (value: unknown, fallback: GardenCell[]): GardenCell[] => {
  if (!Array.isArray(value)) return fallback;
  const seen = new Set<string>();
  const cells: GardenCell[] = [];
  for (const cell of value) {
    if (
      typeof cell !== 'object' ||
      cell === null ||
      !Number.isInteger((cell as GardenCell).col) ||
      !Number.isInteger((cell as GardenCell).row)
    ) {
      continue;
    }
    if (!isGardenCell(cell)) continue;
    const { col, row } = cell;
    const key = `${col},${row}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cells.push({ col, row });
  }
  return cells;
};

const sanitizeFenceArray = (
  value: unknown,
  fallback: GardenFencePlacement[],
): GardenFencePlacement[] => {
  if (!Array.isArray(value)) return fallback;
  const seen = new Set<string>();
  const fences: GardenFencePlacement[] = [];
  for (const fence of value) {
    if (
      typeof fence !== 'object' ||
      fence === null ||
      !Number.isInteger((fence as GardenFencePlacement).col) ||
      !Number.isInteger((fence as GardenFencePlacement).row) ||
      ((fence as GardenFencePlacement).orientation !== 'horizontal' &&
        (fence as GardenFencePlacement).orientation !== 'vertical')
    ) {
      continue;
    }
    const orientation = (fence as GardenFencePlacement).orientation;
    if (!isGardenCell(fence)) continue;
    const { col, row } = fence;
    const key = `${col},${row}`;
    if (seen.has(key)) continue;
    seen.add(key);
    fences.push({ col, row, orientation });
  }
  return fences;
};

const sanitizeStringIds = (value: unknown, fallback: string[]): string[] => {
  if (!Array.isArray(value)) return fallback;
  return [...new Set(value.filter((entry): entry is string => typeof entry === 'string'))];
};

const sanitizeOwnedIds = (
  value: unknown,
  fallback: string[],
  isKnownId: (id: string) => boolean,
): string[] => {
  if (!Array.isArray(value)) return fallback;
  return [
    ...new Set(
      value.filter(
        (entry): entry is string => typeof entry === 'string' && isKnownId(entry),
      ),
    ),
  ];
};

const sanitizePlacedDecorations = (
  value: unknown,
  current: PlacedDecorations,
): PlacedDecorations => {
  const record =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const placed = { ...current };
  for (const { category } of DECORATION_SPOTS) {
    const candidate = record[category];
    if (candidate === null) {
      placed[category] = null;
    } else if (
      typeof candidate === 'string' &&
      getDecorationItem(candidate)?.category === category
    ) {
      placed[category] = candidate;
    }
  }
  return placed;
};

const sanitizePlayerPosition = (value: unknown, fallback: PlayerPosition): PlayerPosition => {
  if (typeof value !== 'object' || value === null) return fallback;
  const { col, row } = value as Record<string, unknown>;
  return {
    col:
      typeof col === 'number' && Number.isFinite(col)
        ? Math.max(0, Math.min(GARDEN_COLS, col))
        : fallback.col,
    row:
      typeof row === 'number' && Number.isFinite(row)
        ? Math.max(0, Math.min(GARDEN_ROWS, row))
        : fallback.row,
  };
};

const sanitizeAnimalRequests = (
  saved: GameSaveSnapshot['animalRequests'] | undefined,
  current: GameSaveSnapshot['animalRequests'],
): GameSaveSnapshot['animalRequests'] => {
  const sanitizeOne = (
    entry: unknown,
    fallback: GameSaveSnapshot['animalRequests']['bunny'],
    signatureCrop: CropType,
  ): GameSaveSnapshot['animalRequests']['bunny'] => {
    if (typeof entry !== 'object' || entry === null) return fallback;
    const { quantity, crop, nextRequestAt, deliveries } = entry as Record<string, unknown>;
    const validCrop =
      typeof crop === 'string' && (CROP_TYPES as string[]).includes(crop)
        ? (crop as CropType)
        : null;
    const safeDeliveries =
      typeof deliveries === 'number' && Number.isSafeInteger(deliveries) && deliveries >= 0
        ? deliveries
        : 0;
    const validNext =
      nextRequestAt === null ||
      (typeof nextRequestAt === 'number' && Number.isFinite(nextRequestAt) && nextRequestAt >= 0)
        ? (nextRequestAt as number | null)
        : null;
    if (
      typeof quantity === 'number' &&
      Number.isSafeInteger(quantity) &&
      quantity >= 1 &&
      quantity <= 5
    ) {
      return {
        quantity,
        crop: validCrop ?? signatureCrop,
        nextRequestAt: null,
        deliveries: safeDeliveries,
      };
    }
    if (quantity === null) {
      return { quantity: null, crop: null, nextRequestAt: validNext, deliveries: safeDeliveries };
    }
    return {
      quantity: null,
      crop: null,
      nextRequestAt: validNext ?? Date.now() + ANIMAL_REQUEST_DELAY_MS,
      deliveries: safeDeliveries,
    };
  };
  return {
    bunny: sanitizeOne(saved?.bunny, current.bunny, 'carrot'),
    duck: sanitizeOne(saved?.duck, current.duck, 'strawberry'),
  };
};

const sanitizePetCare = (
  saved: Partial<PetCareState> | undefined,
  current: PetCareState,
): PetCareState => {
  const stat = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.min(100, value))
      : fallback;
  return {
    hunger: stat(saved?.hunger, current.hunger),
    cleanliness: stat(saved?.cleanliness, current.cleanliness),
    energy: stat(saved?.energy, current.energy),
    mood: stat(saved?.mood, current.mood),
    updatedAt:
      typeof saved?.updatedAt === 'number' &&
      Number.isFinite(saved.updatedAt) &&
      saved.updatedAt >= 0
        ? saved.updatedAt
        : current.updatedAt,
  };
};

const sanitizeDaily = (
  saved: Partial<DailyProgressState> | undefined,
  current: DailyProgressState,
): DailyProgressState => ({
  date: typeof saved?.date === 'string' && saved.date.length > 0 ? saved.date : current.date,
  giftClaimed: typeof saved?.giftClaimed === 'boolean' ? saved.giftClaimed : current.giftClaimed,
  taskProgress: Object.fromEntries(
    (Object.keys(DAILY_TASKS) as DailyTaskId[]).map((task) => {
      const value = saved?.taskProgress?.[task];
      return [
        task,
        typeof value === 'number' && Number.isFinite(value)
          ? Math.max(0, Math.min(DAILY_TASKS[task].goal, Math.floor(value)))
          : current.taskProgress[task],
      ];
    }),
  ) as DailyProgressState['taskProgress'],
});

// Set whenever zustand reports a hydration failure, so the opening sequence
// can refuse to boot (and never overwrite the save) instead of silently
// falling back to a fresh garden.
let saveLoadError: unknown = null;
export const getSaveLoadError = () => saveLoadError;

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      ...initialState(),
      commitPlayerPosition: (player, facing) => set({ player, facing }),
      waterFacingPlot: (context, now = Date.now()) => {
        const state = get();
        const key = facingPlotKey(context?.player ?? state.player, context?.facing ?? state.facing);
        const current = state.plots[key];
        if (!current?.crop) return 'empty';
        const currentPlot = advanceGrowth(current, now);
        if (currentPlot.stage >= 2) {
          if (currentPlot !== current) set({ plots: { ...state.plots, [key]: currentPlot } });
          return 'ripe';
        }
        const watered = applyWatering(currentPlot, now);
        if (!watered) return 'dry';
        set({ plots: { ...state.plots, [key]: watered } });
        get().recordDailyTask('water', now);
        recordStarPassAction('water');
        return 'watered';
      },
      plantOrHarvest: (context, now = Date.now()) => {
        const state = get();
        const key = facingPlotKey(context?.player ?? state.player, context?.facing ?? state.facing);
        const plot = state.plots[key];
        if (!plot) return 'empty';
        if (!plot.crop) {
          const crop = state.selectedSeed;
          const blocked = getPlantingBlockReason(crop, state.level, state.seeds);
          if (blocked) return blocked;
          set((current) => ({
            seeds: { ...current.seeds, [crop]: current.seeds[crop] - 1 },
            plots: {
              ...current.plots,
              [key]: {
                crop,
                stage: 0 as const,
                wateredUntil: null,
                fertilizer: null,
                growthDuration: null,
                isGolden: crop === 'carrot' && rollGoldenCarrot(),
              },
            },
          }));
          recordStarPassAction('plant');
          return 'planted';
        }
        const grown = advanceGrowth(plot, now);
        if (grown.stage < 2) {
          if (grown !== plot) set({ plots: { ...state.plots, [key]: grown } });
          return 'not-ripe';
        }
        const crop = grown.crop;
        if (!crop) return 'empty';
        const progression = awardExperience(state.level, state.xp, CROPS[crop].xp);
        const plots = {
          ...state.plots,
          [key]: {
            crop: null,
            stage: 0 as const,
            wateredUntil: null,
            fertilizer: null,
            growthDuration: null,
          },
        };
        const harvests = { ...state.harvests, [crop]: state.harvests[crop] + 1 };
        const goldenHarvest = grown.isGolden === true;
        set({
          plots,
          harvests: goldenHarvest ? state.harvests : harvests,
          goldenCarrots: state.goldenCarrots + (goldenHarvest ? 1 : 0),
          level: progression.level,
          xp: progression.xp,
          seeds: giveEmergencySeedIfNeeded({
            ...state,
            plots,
            harvests: goldenHarvest ? state.harvests : harvests,
            goldenCarrots: state.goldenCarrots + (goldenHarvest ? 1 : 0),
          }),
        });
        get().recordDailyTask('harvest', now);
        recordStarPassAction('harvest');
        return goldenHarvest ? 'golden-harvested' : 'harvested';
      },
      fertilizeFacingPlot: (fertilizer, context, now = Date.now()) => {
        const state = get();
        const key = facingPlotKey(context?.player ?? state.player, context?.facing ?? state.facing);
        const plot = state.plots[key];
        if (!plot?.crop) return 'empty';
        const currentPlot = advanceGrowth(plot, now);
        if (currentPlot.stage >= 2) {
          if (currentPlot !== plot) set({ plots: { ...state.plots, [key]: currentPlot } });
          return 'ripe';
        }
        if (currentPlot.fertilizer) {
          if (currentPlot !== plot) set({ plots: { ...state.plots, [key]: currentPlot } });
          return 'already-fertilized';
        }
        if (state.fertilizerInventory[fertilizer] <= 0) {
          if (currentPlot !== plot) set({ plots: { ...state.plots, [key]: currentPlot } });
          return 'no-fertilizer';
        }
        const fertilizedPlot = applyFertilizer(currentPlot, fertilizer, now);
        if (!fertilizedPlot) return 'empty';
        set({
          plots: { ...state.plots, [key]: fertilizedPlot },
          fertilizerInventory: {
            ...state.fertilizerInventory,
            [fertilizer]: state.fertilizerInventory[fertilizer] - 1,
          },
        });
        recordStarPassAction('fertilize');
        return 'fertilized';
      },
      selectSeed: (crop) => {
        if (CROPS[crop].unlockLevel <= get().level) set({ selectedSeed: crop });
      },
      buySeed: (crop, quantity = 1) => {
        const state = get();
        const purchase = purchaseSeeds(
          state.coins,
          state.seeds[crop],
          CROPS[crop].seedPrice,
          CROPS[crop].unlockLevel,
          state.level,
          quantity,
        );
        if (purchase.result === 'bought') {
          set({
            coins: purchase.coins,
            seeds: { ...state.seeds, [crop]: purchase.inventory },
          });
        }
        return purchase.result;
      },
      buyFertilizer: (fertilizer) => {
        const state = get();
        const purchase = purchaseFertilizer(
          state.coins,
          state.fertilizerInventory[fertilizer],
          fertilizer,
          state.level,
        );
        if (purchase.result === 'bought') {
          set({
            coins: purchase.coins,
            fertilizerInventory: {
              ...state.fertilizerInventory,
              [fertilizer]: purchase.inventory,
            },
          });
        }
        return purchase.result;
      },
      buyFertilizerWithGems: (fertilizer) => {
        const state = get();
        const purchase = purchaseFertilizerWithGems(
          state.gems,
          state.fertilizerInventory[fertilizer],
          fertilizer,
          state.level,
        );
        if (purchase.result === 'bought') {
          set({
            gems: purchase.gems,
            fertilizerInventory: {
              ...state.fertilizerInventory,
              [fertilizer]: purchase.inventory,
            },
          });
        }
        return purchase.result;
      },
      buySoilTile: () => {
        const state = get();
        const purchase = purchaseGardenItem(
          state.coins,
          state.soilInventory,
          GARDEN_SOIL_PRICE,
        );
        if (purchase.result === 'bought') {
          set({ coins: purchase.coins, soilInventory: purchase.inventory });
        }
        return purchase.result;
      },
      buyFenceSegment: () => {
        const state = get();
        const purchase = purchaseGardenItem(
          state.coins,
          state.fenceInventory,
          GARDEN_FENCE_PRICE,
        );
        if (purchase.result === 'bought') {
          set({ coins: purchase.coins, fenceInventory: purchase.inventory });
        }
        return purchase.result;
      },
      placeSoilTile: (cell, blockedCells = []) => {
        const state = get();
        if (state.soilInventory <= 0) return 'not-owned';
        if (
          !canPlaceGardenCell(
            cell,
            state.plots,
            state.placedGardenFences,
            [...state.gardenSoilTiles, ...blockedCells],
            state.unlockedCells,
          )
        ) {
          return 'blocked';
        }
        const key = `${cell.col},${cell.row}`;
        set({
          soilInventory: state.soilInventory - 1,
          gardenSoilTiles: [...state.gardenSoilTiles, cell],
          plots: {
            ...state.plots,
            [key]: {
              crop: null,
              stage: 0,
              wateredUntil: null,
              fertilizer: null,
              growthDuration: null,
            },
          },
        });
        return 'placed';
      },
      placeFenceSegment: (cell, orientation, blockedCells = []) => {
        const state = get();
        if (state.fenceInventory <= 0) return 'not-owned';
        if (
          !canPlaceGardenCell(
            cell,
            state.plots,
            state.placedGardenFences,
            [...state.gardenSoilTiles, ...blockedCells],
            state.unlockedCells,
          )
        ) {
          return 'blocked';
        }
        const fence = { ...cell, orientation };
        if (!canPlayerOccupy(state.player, [...state.placedGardenFences, fence], state.unlockedCells)) {
          return 'blocked';
        }
        set({
          fenceInventory: state.fenceInventory - 1,
          placedGardenFences: [...state.placedGardenFences, fence],
        });
        return 'placed';
      },
      removeObstacleAt: (cell) => {
        const state = get();
        const removal = removeObstacleAtCell(cell, state.removedObstacles, state.unlockedCells);
        if (removal.result !== 'removed') return 'none';
        set({
          removedObstacles: removal.removedObstacles,
          unlockedCells: removal.unlockedCells,
        });
        return 'removed';
      },
      // Removing empty purchased soil returns the tile to the soil inventory.
      removeSoilTile: (cell) => {
        const state = get();
        const isPurchased = state.gardenSoilTiles.some(
          (tile) => tile.col === cell.col && tile.row === cell.row,
        );
        if (!isPurchased) return 'none';
        const key = `${cell.col},${cell.row}`;
        if (state.plots[key]?.crop) return 'has-crop';
        const plots = { ...state.plots };
        delete plots[key];
        set({
          gardenSoilTiles: state.gardenSoilTiles.filter(
            (tile) => !(tile.col === cell.col && tile.row === cell.row),
          ),
          plots,
          soilInventory: state.soilInventory + 1,
        });
        return 'removed';
      },
      // Removing a placed fence returns the segment to the fence inventory.
      removeFenceAt: (cell) => {
        const state = get();
        const isPlaced = state.placedGardenFences.some(
          (fence) => fence.col === cell.col && fence.row === cell.row,
        );
        if (!isPlaced) return 'none';
        set({
          placedGardenFences: state.placedGardenFences.filter(
            (fence) => !(fence.col === cell.col && fence.row === cell.row),
          ),
          fenceInventory: state.fenceInventory + 1,
        });
        return 'removed';
      },
      // Shop stalls can be moved to any open grass so the player can organize the farm.
      moveStall: (stall, anchor) => {
        const state = get();
        const allowed = canPlaceStallAt(stall, anchor, {
          plots: state.plots,
          placedFences: state.placedGardenFences,
          soilTiles: state.gardenSoilTiles,
          unlockedCells: state.unlockedCells,
          player: state.player,
        });
        if (!allowed) return 'blocked';
        set({ stallPositions: { ...state.stallPositions, [stall]: { col: anchor.col, row: anchor.row } } });
        return 'moved';
      },
      buyLandParcel: (id) => {
        const state = get();
        const purchase = buyLandParcelRule(
          id,
          state.coins,
          state.expandedParcels,
          state.unlockedCells,
        );
        if (purchase.result === 'bought') {
          set({
            coins: purchase.coins,
            expandedParcels: purchase.expandedParcels,
            unlockedCells: purchase.unlockedCells,
          });
        }
        return purchase.result;
      },
      buyFarmLot: () => {
        const state = get();
        if (state.farmLot.owned) return 'owned';
        if (state.coins < FARM_LOT_PRICE) return 'poor';
        set({
          coins: state.coins - FARM_LOT_PRICE,
          farmLot: { ...state.farmLot, owned: true },
        });
        return 'bought';
      },
      buyFarmVehicle: (vehicle) => {
        const state = get();
        if (!state.farmLot.owned) return 'not-owned';
        const owned = vehicle === 'tractor' ? state.farmLot.tractorOwned : state.farmLot.snowTruckOwned;
        if (owned) return 'owned';
        const price = vehicle === 'tractor' ? FARM_TRACTOR_PRICE : FARM_SNOW_TRUCK_PRICE;
        if (state.coins < price) return 'poor';
        set({
          coins: state.coins - price,
          farmLot: {
            ...state.farmLot,
            [vehicle === 'tractor' ? 'tractorOwned' : 'snowTruckOwned']: true,
          },
        });
        return 'bought';
      },
      setFarmLot: (farmLot) => set({ farmLot: normalizeFarmLotSave(farmLot) }),
      confirmFarmPlow: (first, last) => {
        const state = get();
        const farm = state.farmLot;
        if (!farm.owned) return { result: 'not-owned', cells: [] };
        const cells = selectFarmPlowTiles(farm, first, last);
        if (cells.length === 0) return { result: 'empty', cells };
        const total =
          (farm.tractorOwned ? 0 : FARM_TRACTOR_PRICE) + cells.length * FARM_PLOW_TILE_PRICE;
        if (state.coins < total) return { result: 'poor', cells };
        const tilledKeys = new Set(farm.tilledTiles.map(getFarmCellKey));
        set({
          coins: state.coins - total,
          farmLot: {
            ...farm,
            tractorOwned: true,
            tilledTiles: [
              ...farm.tilledTiles,
              ...cells.filter((cell) => !tilledKeys.has(getFarmCellKey(cell))),
            ],
          },
        });
        return { result: 'plowed', cells };
      },
      tillFarmTile: (cell) => {
        const state = get();
        const farm = state.farmLot;
        const key = getFarmCellKey(cell);
        if (
          !farm.owned ||
          !isFarmFieldCell(cell) ||
          !farm.soilTiles.some((tile) => getFarmCellKey(tile) === key) ||
          farm.tilledTiles.some((tile) => getFarmCellKey(tile) === key) ||
          farm.crops[key]?.crop
        ) {
          return 'blocked';
        }
        const snowDepth = getChristmasSnowDepth(Date.now(), state.settings.christmasThemeEnabled);
        if (snowDepth && !isSnowCleared(farm, cell, getSnowSeasonKey(Date.now()))) return 'snowy';
        if (state.coins < FARM_PLOW_TILE_PRICE) return 'poor';
        set({
          coins: state.coins - FARM_PLOW_TILE_PRICE,
          farmLot: { ...farm, tilledTiles: [...farm.tilledTiles, cell] },
        });
        return 'tilled';
      },
      clearFarmSnowTile: (cell, seasonKey) => {
        const state = get();
        const farm = state.farmLot;
        const key = getFarmCellKey(cell);
        const now = Date.now();
        if (
          !farm.owned ||
          !farm.soilTiles.some((tile) => getFarmCellKey(tile) === key) ||
          !getChristmasSnowDepth(now, state.settings.christmasThemeEnabled) ||
          isSnowCleared(farm, cell, seasonKey)
        ) {
          return 'blocked';
        }
        set({
          farmLot: {
            ...farm,
            snowSeason: seasonKey,
            clearedSnowTiles: [
              ...new Set([
                ...(farm.snowSeason === seasonKey ? farm.clearedSnowTiles : []),
                key,
              ]),
            ],
          },
        });
        return 'cleared';
      },
      confirmFarmSnowClearing: (cells, seasonKey) => {
        const state = get();
        const farm = state.farmLot;
        if (!farm.owned) return { result: 'not-owned', cells: [] };
        const now = Date.now();
        if (!getChristmasSnowDepth(now, state.settings.christmasThemeEnabled)) {
          return { result: 'empty', cells: [] };
        }
        const selected = new Set(cells.map(getFarmCellKey));
        const clearable = farm.soilTiles.filter(
          (cell) => selected.has(getFarmCellKey(cell)) && !isSnowCleared(farm, cell, seasonKey),
        );
        if (clearable.length === 0) return { result: 'empty', cells: [] };
        if (!farm.snowTruckOwned && state.coins < FARM_SNOW_TRUCK_PRICE) {
          return { result: 'poor', cells: clearable };
        }
        set({
          coins: state.coins - (farm.snowTruckOwned ? 0 : FARM_SNOW_TRUCK_PRICE),
          farmLot: {
            ...farm,
            snowTruckOwned: true,
            snowSeason: seasonKey,
            clearedSnowTiles: [
              ...new Set([
                ...(farm.snowSeason === seasonKey ? farm.clearedSnowTiles : []),
                ...clearable.map(getFarmCellKey),
              ]),
            ],
          },
        });
        return { result: 'cleared', cells: clearable };
      },
      plantFarmCrop: (cell, now = Date.now()) => {
        const state = get();
        const farm = state.farmLot;
        const key = getFarmCellKey(cell);
        if (
          !farm.owned ||
          !isFarmFieldCell(cell) ||
          !farm.tilledTiles.some((tile) => getFarmCellKey(tile) === key)
        ) {
          return 'blocked';
        }
        const snowDepth = getChristmasSnowDepth(now, state.settings.christmasThemeEnabled);
        if (snowDepth && !isSnowCleared(farm, cell, getSnowSeasonKey(now))) return 'snowy';
        if (farm.crops[key]?.crop) return 'occupied';
        const crop = state.selectedSeed;
        const plantingBlock = getPlantingBlockReason(crop, state.level, state.seeds);
        if (plantingBlock) return plantingBlock;
        set({
          seeds: { ...state.seeds, [crop]: state.seeds[crop] - 1 },
          farmLot: {
            ...farm,
            crops: {
              ...farm.crops,
              [key]: { crop, plantedAt: now, wateredAt: null, fertilizer: null },
            },
          },
        });
        recordStarPassAction('plant');
        return 'planted';
      },
      waterFarmCrop: (cell, now = Date.now()) => {
        const state = get();
        const key = getFarmCellKey(cell);
        const plot = state.farmLot.crops[key];
        if (!plot?.crop) return 'empty';
        const growth = getFarmCropGrowth(plot, now);
        if (!growth) return 'empty';
        if (growth.ripe) return 'ripe';
        if (plot.wateredAt !== null) return 'already-watered';
        set({
          farmLot: {
            ...state.farmLot,
            crops: {
              ...state.farmLot.crops,
              [key]: { ...plot, wateredAt: now },
            },
          },
        });
        recordStarPassAction('farm_water');
        return 'watered';
      },
      fertilizeFarmCrop: (cell, fertilizer, now = Date.now()) => {
        const state = get();
        const key = getFarmCellKey(cell);
        const plot = state.farmLot.crops[key];
        if (!plot?.crop) return 'empty';
        const growth = getFarmCropGrowth(plot, now);
        if (growth?.ripe) return 'ripe';
        if (plot.fertilizer) return 'already-fertilized';
        if (state.fertilizerInventory[fertilizer] <= 0) return 'no-fertilizer';
        set({
          fertilizerInventory: {
            ...state.fertilizerInventory,
            [fertilizer]: state.fertilizerInventory[fertilizer] - 1,
          },
          farmLot: {
            ...state.farmLot,
            crops: {
              ...state.farmLot.crops,
              [key]: { ...plot, fertilizer },
            },
          },
        });
        recordStarPassAction('fertilize');
        return 'fertilized';
      },
      harvestFarmCrop: (cell, now = Date.now()) => {
        const state = get();
        const key = getFarmCellKey(cell);
        const plot = state.farmLot.crops[key];
        if (!plot?.crop) return 'empty';
        if (!getFarmCropGrowth(plot, now)?.ripe) return 'not-ripe';
        const crop = plot.crop;
        const farmLot = { ...state.farmLot, crops: { ...state.farmLot.crops } };
        delete farmLot.crops[key];
        const harvests = { ...state.harvests, [crop]: state.harvests[crop] + 1 };
        const progression = awardExperience(state.level, state.xp, CROPS[crop].xp);
        set({
          farmLot,
          harvests,
          level: progression.level,
          xp: progression.xp,
          seeds: giveEmergencySeedIfNeeded({
            ...state,
            plots: state.plots,
            harvests,
          }),
        });
        get().recordDailyTask('harvest', now);
        recordStarPassAction('farm_harvest');
        recordStarPassAction('harvest');
        return 'harvested';
      },
      plantFarmTree: (spot, type) => {
        const state = get();
        const farm = state.farmLot;
        if (!farm.owned || !isOrchardSpot(spot)) return 'blocked';
        if (farm.trees.some((tree) => tree.spot === spot)) return 'occupied';
        if (state.coins < FARM_TREE_PRICE) return 'poor';
        set({
          coins: state.coins - FARM_TREE_PRICE,
          farmLot: {
            ...farm,
            trees: [...farm.trees, { spot, type, wateredAt: null, fruitReadyAt: null }],
          },
        });
        return 'planted';
      },
      waterFarmTree: (spot, now = Date.now()) => {
        const farm = get().farmLot;
        const tree = farm.trees.find((item) => item.spot === spot);
        if (!tree) return 'empty';
        if (tree.wateredAt !== null) return 'already-watered';
        set({
          farmLot: {
            ...farm,
            trees: farm.trees.map((item) =>
              item.spot === spot ? { ...item, wateredAt: now } : item,
            ),
          },
        });
        recordStarPassAction('farm_water');
        return 'watered';
      },
      harvestFarmTree: (spot, now = Date.now()) => {
        const farm = get().farmLot;
        const tree = farm.trees.find((item) => item.spot === spot);
        if (!tree) return 'empty';
        if (!isFarmTreeFruitReady(tree, now)) return 'not-ready';
        set({
          farmLot: {
            ...farm,
            trees: farm.trees.map((item) =>
              item.spot === spot
                ? { ...item, fruitReadyAt: now + getFarmTreeFruitRegrowMs(item.type) }
                : item,
            ),
            fruitInventory: {
              ...farm.fruitInventory,
              [tree.type]: farm.fruitInventory[tree.type] + 1,
            },
          },
        });
        recordStarPassAction('harvest');
        return 'harvested';
      },
      toggleChristmasTheme: (enabled) =>
        set((state) => ({
          settings: { ...state.settings, christmasThemeEnabled: enabled },
        })),
      // Testing grant used by the account panel for the BRAD001 test account.
      grantTestingCurrency: (coins, gems) => {
        if (
          !Number.isSafeInteger(coins) ||
          coins < 0 ||
          !Number.isSafeInteger(gems) ||
          gems < 0
        ) {
          return;
        }
        set((state) => ({ coins: state.coins + coins, gems: state.gems + gems }));
      },
      sellHarvest: (crop) => get().sellHarvestBatch({ [crop]: get().harvests[crop] }).sold[crop],
      sellHarvestBatch: (requested, goldenCarrotsRequested = 0) => {
        const state = get();
        const sale = calculateHarvestSale(state.coins, state.harvests, requested);
        const goldenSale = calculateGoldenCarrotSale(
          state.goldenCarrots,
          goldenCarrotsRequested,
        );
        if (sale.totalSold === 0 && goldenSale.sold === 0) {
          return { coinsEarned: 0, sold: sale.sold, goldenCarrotsSold: 0, totalSold: 0 };
        }
        const coins = sale.coins + goldenSale.coinsEarned;
        const seeds = giveEmergencySeedIfNeeded({
          ...state,
          coins,
          harvests: sale.harvests,
          goldenCarrots: goldenSale.remaining,
        });
        set({
          coins,
          harvests: sale.harvests,
          goldenCarrots: goldenSale.remaining,
          seeds,
        });
        const totalSold = sale.totalSold + goldenSale.sold;
        if (totalSold > 0) recordStarPassAction('sell', totalSold);
        return {
          coinsEarned: sale.coinsEarned + goldenSale.coinsEarned,
          sold: sale.sold,
          goldenCarrotsSold: goldenSale.sold,
          totalSold,
        };
      },
      buyOutfit: (id) => {
        const item = getWardrobeItem(id);
        if (!item) return 'missing';
        const state = get();
        const purchase = purchaseWardrobeItem(state.ownedOutfits, state.coins, state.gems, item);
        if (purchase.result === 'bought') {
          set({ coins: purchase.coins, gems: purchase.gems, ownedOutfits: purchase.ownedItems });
        }
        return purchase.result;
      },
      equipOutfit: (id) => {
        const item = getWardrobeItem(id);
        if (!item) return 'missing';
        const state = get();
        const equippedOutfits = equipWardrobeItem(state.ownedOutfits, state.equippedOutfits, item);
        if (!equippedOutfits) return 'not-owned';
        set({ equippedOutfits });
        return 'equipped';
      },
      removeOutfit: (id) => {
        const item = getWardrobeItem(id);
        if (!item) return 'missing';
        const equippedOutfits = removeWardrobeItem(get().equippedOutfits, item);
        if (!equippedOutfits) return 'not-equipped';
        set({ equippedOutfits });
        return 'removed';
      },
      buyGirlOutfit: (id, bypassSeasonalGate = false) => {
        const item = getGirlWardrobeItem(id);
        if (!item) return 'missing';
        const state = get();
        const purchase = purchaseGirlWardrobeItem(
          state.girlOwnedOutfits,
          state.coins,
          state.gems,
          item,
          new Date(),
          bypassSeasonalGate,
        );
        if (purchase.result === 'bought') {
          set({
            coins: purchase.coins,
            gems: purchase.gems,
            girlOwnedOutfits: purchase.ownedItems,
          });
        }
        return purchase.result;
      },
      equipGirlOutfit: (id) => {
        const item = getGirlWardrobeItem(id);
        if (!item) return 'missing';
        const state = get();
        const girlEquippedOutfits = equipGirlWardrobeItem(
          state.girlOwnedOutfits,
          state.girlEquippedOutfits,
          item,
        );
        if (!girlEquippedOutfits) return 'not-owned';
        set({ girlEquippedOutfits });
        return 'equipped';
      },
      removeGirlOutfit: (id) => {
        const item = getGirlWardrobeItem(id);
        if (!item) return 'missing';
        const girlEquippedOutfits = removeGirlWardrobeItem(
          get().girlEquippedOutfits,
          item,
        );
        if (!girlEquippedOutfits) return 'not-equipped';
        set({ girlEquippedOutfits });
        return 'removed';
      },
      selectCapybara: (type) => set({ selectedCapybara: type }),
      selectHero: (hero) => {
        if (hero === null || get().ownedHeroes.includes(hero)) set({ selectedHero: hero });
      },
      unlockHero: (hero) =>
        set((state) => ({
          ownedHeroes: state.ownedHeroes.includes(hero)
            ? state.ownedHeroes
            : [...state.ownedHeroes, hero],
        })),
      buyDecoration: (id) => {
        const item = getDecorationItem(id);
        if (!item) return 'missing';
        const state = get();
        if (
          !state.ownedDecorations.includes(id) &&
          (item.rewardOnly || !isHolidayDecorationOnSale(id, new Date()))
        ) {
          return 'missing';
        }
        const purchase = purchaseDecorationItem(state.ownedDecorations, state.coins, item);
        if (purchase.result === 'bought') {
          set({ coins: purchase.coins, ownedDecorations: purchase.ownedItems });
        }
        return purchase.result;
      },
      placeDecoration: (id) => {
        const item = getDecorationItem(id);
        if (!item) return 'missing';
        const state = get();
        const placedDecorations = placeOwnedDecoration(
          state.ownedDecorations,
          state.placedDecorations,
          item,
        );
        if (!placedDecorations) return 'not-owned';
        set({ placedDecorations });
        return 'placed';
      },
      refreshAnimalRequests: (now = Date.now()) => {
        const state = get();
        let animalRequests = refreshAnimalRequestState(
          state.animalRequests,
          now,
          Math.random,
          state.level,
        );
        // An active fish request owns the animal's slot for the day: keep a
        // waiting crop entry waiting instead of rolling a crop request.
        const fishRequests = state.fishing.fishingRequests;
        if (fishRequests?.dateKey === getManilaDateKey(now)) {
          for (const animal of FISHING_REQUEST_ANIMALS) {
            if (fishRequests.byAnimal[animal] && animalRequests[animal].quantity !== null) {
              animalRequests = {
                ...animalRequests,
                [animal]: state.animalRequests[animal],
              };
            }
          }
        }
        if (animalRequests !== state.animalRequests) set({ animalRequests });
      },
      submitAnimalRequest: (animal, now = Date.now()) => {
        const state = get();
        const delivery = completeAnimalRequest(
          state.animalRequests,
          animal,
          state.harvests,
          now,
        );
        if (delivery.status !== 'delivered') return delivery;
        const progression = awardExperience(state.level, state.xp, delivery.xp);
        set({
          animalRequests: delivery.requests,
          harvests: delivery.harvests,
          coins: state.coins + delivery.coins,
          level: progression.level,
          xp: progression.xp,
        });
        recordStarPassAction('animal');
        return delivery;
      },
      tickPetCare: (now = Date.now()) => {
        const current = get().petCare;
        const petCare = decayPetCare(current, now);
        if (petCare !== current) set({ petCare });
      },
      feedCapy: (crop, now = Date.now()) => {
        const state = get();
        if (state.harvests[crop] <= 0) return false;
        set({
          harvests: { ...state.harvests, [crop]: state.harvests[crop] - 1 },
          petCare: restorePetCare(state.petCare, 'hunger', 25, now),
        });
        get().recordDailyTask('care', now);
        recordStarPassAction('care');
        return true;
      },
      payFriendGift: (contents) => {
        const state = get();
        const result = spendFriendGift(
          { coins: state.coins, gems: state.gems, seeds: state.seeds },
          contents,
        );
        if (result.kind !== 'paid') return result.kind;
        set(result.balances);
        return 'paid';
      },
      collectFriendCrop: (crop) => {
        if (!Object.prototype.hasOwnProperty.call(CROPS, crop)) return;
        set((state) => ({ harvests: { ...state.harvests, [crop]: state.harvests[crop] + 1 } }));
      },
      reconcileFriendCropCollection: (plotKey, crop, collectedAt) => {
        if (!isGardenPlotKey(plotKey)) return;
        const plot = get().plots[plotKey];
        if (!plot) return;
        const clearedPlot = clearFriendCollectedPlot(plot, crop, collectedAt);
        if (clearedPlot === plot) return;
        set((state) => ({
          plots: {
            ...state.plots,
            [plotKey]: clearedPlot,
          },
        }));
      },
      chargeGuardDogFeed: () =>
        set((state) => ({ coins: Math.max(0, state.coins - GUARD_DOG_FEED_PRICE) })),
      claimFriendGift: (giftId, contents) => {
        const state = get();
        const result = applyFriendGift(
          { coins: state.coins, gems: state.gems, seeds: state.seeds },
          state.appliedFriendGiftIds,
          giftId,
          contents,
        );
        if (result.kind !== 'applied') return result.kind;
        set({
          ...result.balances,
          appliedFriendGiftIds: result.appliedGiftIds,
        });
        return 'applied';
      },
      batheCapy: (now = Date.now()) => {
        const state = get();
        set({ petCare: restorePetCare(state.petCare, 'cleanliness', 100, now) });
        get().recordDailyTask('care', now);
        recordStarPassAction('care');
      },
      sleepCapy: (now = Date.now()) => {
        const state = get();
        set({ petCare: restorePetCare(state.petCare, 'energy', 100, now) });
        get().recordDailyTask('care', now);
        recordStarPassAction('care');
      },
      cuddleCapy: (now = Date.now()) => {
        const state = get();
        set({ petCare: restorePetCare(state.petCare, 'mood', 12, now) });
        get().recordDailyTask('care', now);
        recordStarPassAction('care');
      },
      startFishingCast: (now = Date.now()) => {
        const state = get();
        const outcome = startFishingCastRule(state.fishing, now);
        if (outcome.progress !== state.fishing) set({ fishing: outcome.progress });
        return {
          result: outcome.result,
          rodId: outcome.rodId,
          pendingCatch: outcome.catch,
        };
      },
      completeFishingCatch: (pending, now = Date.now()) => {
        const state = get();
        const { progress, record } = recordFishingCatch(state.fishing, pending, now);
        set({
          fishing: progress,
          petCare: restorePetCare(state.petCare, 'mood', getFishingMoodBoost(record.id), now),
        });
        recordStarPassAction('fish');
      },
      buyFishingRod: (rodId) => {
        const state = get();
        const purchase = buyFishingRodRule(state.fishing, state.coins, rodId);
        if (purchase.result === 'bought') {
          set({ fishing: purchase.progress, coins: purchase.coins });
        }
        return purchase.result;
      },
      equipFishingRod: (rodId) => {
        const state = get();
        const fishing = equipFishingRodRule(state.fishing, rodId);
        if (fishing !== state.fishing) set({ fishing });
      },
      refreshFishingRequests: (now = Date.now()) => {
        const state = get();
        const fishing = refreshFishingRequestsRule(state.fishing, now);
        if (fishing !== state.fishing) set({ fishing });
      },
      submitFishingRequest: (animal, now = Date.now()) => {
        const state = get();
        const delivery = completeFishingRequestRule(state.fishing, animal, now);
        if (delivery.status !== 'delivered') return delivery;
        set({
          fishing: delivery.progress,
          animalRequests: {
            ...state.animalRequests,
            [animal]: {
              ...state.animalRequests[animal],
              deliveries: (state.animalRequests[animal].deliveries ?? 0) + 1,
            },
          },
          coins: state.coins + delivery.rewardCoins,
        });
        recordStarPassAction('animal');
        return delivery;
      },
      sellFishingCatch: (selection) => {
        const state = get();
        const sale = sellFishingCatchBatchRule(state.fishing, selection);
        if (sale.totalSold > 0) {
          set({ fishing: sale.progress, coins: state.coins + sale.coinsEarned });
        }
        return { coinsEarned: sale.coinsEarned, totalSold: sale.totalSold };
      },
      claimNewYearReward: (now = Date.now()) => {
        const state = get();
        const isGirl = state.selectedCapybara === 'girl';
        const outcome = claimNewYearRewardRule(
          state.newYear,
          isGirl ? state.girlOwnedOutfits : state.ownedOutfits,
          state.coins,
          state.gems,
          now,
        );
        if (outcome.result === 'claimed') {
          // The reward ids are registered in both character catalogs, so
          // grant them to both owned lists — the reward belongs to the
          // player, and switching capybara keeps it wearable.
          const withReward = (owned: readonly string[]) => [
            ...new Set([...owned, ...NEW_YEAR_REWARD_OUTFIT_IDS]),
          ];
          set({
            newYear: outcome.progress,
            ownedOutfits: withReward(state.ownedOutfits),
            girlOwnedOutfits: withReward(state.girlOwnedOutfits),
            coins: outcome.coins,
            gems: outcome.gems,
          });
        }
        return outcome.result;
      },
      markNewYearCelebrationSeen: (yearKey) => {
        const state = get();
        const newYear = markNewYearCelebrationSeenRule(state.newYear, yearKey);
        if (newYear !== state.newYear) set({ newYear });
      },
      refreshDailyProgress: (now = Date.now()) => {
        const current = get().daily;
        const daily = refreshDailyProgressState(current, now);
        if (daily !== current) set({ daily });
      },
      claimDailyGift: (now = Date.now()) => {
        const state = get();
        const result = claimDailyGiftState(state.daily, now);
        if (result.progress !== state.daily || result.claimed) {
          set({
            daily: result.progress,
            coins: state.coins + result.coins,
            gems: state.gems + result.gems,
          });
        }
        return result.claimed;
      },
      recordDailyTask: (task, now = Date.now()) => {
        const state = get();
        const result = advanceDailyTask(state.daily, task, now);
        if (result.progress !== state.daily) {
          set({ daily: result.progress, gems: state.gems + result.gems });
        }
      },
      tickGrowth: (now = Date.now()) => {
        const state = get();
        let changed = false;
        const plots = { ...state.plots };
        for (const [key, plot] of Object.entries(state.plots)) {
          const advanced = advanceGrowth(plot, now);
          if (advanced !== plot) {
            plots[key] = advanced;
            changed = true;
          }
        }
        if (changed) set({ plots });
      },
      toggleMusic: (musicEnabled) => set((state) => ({ settings: { ...state.settings, musicEnabled } })),
      setMusicVolume: (musicVolume) =>
        set((state) => ({
          settings: { ...state.settings, musicVolume: Math.max(0, Math.min(1, musicVolume)) },
        })),
      toggleSound: (soundEnabled) => set((state) => ({ settings: { ...state.settings, soundEnabled } })),
      resetSave: () => set({ ...initialState(), settings: get().settings }),
    }),
    {
      name: 'capybaras-garden-save',
      storage: createJSONStorage(() => AsyncStorage),
      version: 11,
      migrate: (persistedState, version) => {
        if (version >= 11) return persistedState as PersistedGameState;
        const savedState =
          persistedState && typeof persistedState === 'object' && !Array.isArray(persistedState)
            ? (persistedState as Partial<PersistedGameState>)
            : {};
        const starterDecorations = createStarterDecorations();
        return {
          ...savedState,
          selectedHero: null,
          ownedHeroes: [],
          goldenCarrots: savedState.goldenCarrots ?? 0,
          eventTickets: savedState.eventTickets ?? 0,
          fertilizerInventory: {
            ...createEmptyFertilizerInventory(),
            ...savedState.fertilizerInventory,
          },
          // mergeSavedPlots drops non-garden keys and sanitizes each plot.
          plots: mergeSavedPlots(createEmptyPlots(), savedState.plots),
          // Merge sanitizers (fresh-game defaults) handle malformed values of these fields.
          petCare: savedState.petCare ?? createPetCareState(),
          daily: savedState.daily ?? createDailyProgressState(),
          soilInventory: savedState.soilInventory ?? 0,
          fenceInventory: savedState.fenceInventory ?? 0,
          gardenSoilTiles: savedState.gardenSoilTiles ?? [],
          placedGardenFences: savedState.placedGardenFences ?? [],
          unlockedCells: savedState.unlockedCells ?? [],
          stallPositions: normalizeStallPositions(savedState.stallPositions),
          removedObstacles: savedState.removedObstacles ?? [],
          expandedParcels: savedState.expandedParcels ?? [],
          appliedFriendGiftIds: savedState.appliedFriendGiftIds ?? [],
          farmLot: normalizeFarmLotSave(savedState.farmLot),
          fishing: normalizeFishingProgress(savedState.fishing),
          newYear: sanitizeNewYearProgress(savedState.newYear),
          ownedDecorations: savedState.ownedDecorations ?? starterDecorations.owned,
          placedDecorations: {
            ...starterDecorations.placed,
            ...savedState.placedDecorations,
          },
        } as PersistedGameState;
      },
      merge: (persistedState, currentState) => {
        if (
          !persistedState ||
          typeof persistedState !== 'object' ||
          Array.isArray(persistedState)
        ) {
          return currentState;
        }
        const savedState = persistedState as Partial<PersistedGameState>;
        const plots = mergeSavedPlots(currentState.plots, savedState.plots);

        return {
          ...currentState,
          ...savedState,
          coins: nonNegativeIntOr(savedState.coins, currentState.coins),
          gems: nonNegativeIntOr(savedState.gems, currentState.gems),
          level:
            typeof savedState.level === 'number' &&
            Number.isSafeInteger(savedState.level) &&
            savedState.level >= 1
              ? savedState.level
              : currentState.level,
          xp: nonNegativeIntOr(savedState.xp, currentState.xp),
          walkFrame: nonNegativeIntOr(savedState.walkFrame, currentState.walkFrame),
          seeds: sanitizeCropCounts(savedState.seeds, currentState.seeds),
          harvests: sanitizeCropCounts(savedState.harvests, currentState.harvests),
          goldenCarrots: nonNegativeIntOr(savedState.goldenCarrots, currentState.goldenCarrots),
          eventTickets: nonNegativeIntOr(savedState.eventTickets, currentState.eventTickets),
          fertilizerInventory: {
            basic: nonNegativeIntOr(
              savedState.fertilizerInventory?.basic,
              currentState.fertilizerInventory.basic,
            ),
            super: nonNegativeIntOr(
              savedState.fertilizerInventory?.super,
              currentState.fertilizerInventory.super,
            ),
          },
          plots,
          soilInventory: nonNegativeIntOr(savedState.soilInventory, currentState.soilInventory),
          fenceInventory: nonNegativeIntOr(savedState.fenceInventory, currentState.fenceInventory),
          gardenSoilTiles: sanitizeCellArray(
            savedState.gardenSoilTiles,
            currentState.gardenSoilTiles,
          ),
          placedGardenFences: sanitizeFenceArray(
            savedState.placedGardenFences,
            currentState.placedGardenFences,
          ),
          unlockedCells: sanitizeCellArray(savedState.unlockedCells, currentState.unlockedCells),
          stallPositions: normalizeStallPositions(savedState.stallPositions),
          removedObstacles: sanitizeStringIds(
            savedState.removedObstacles,
            currentState.removedObstacles,
          ),
          expandedParcels: sanitizeStringIds(
            savedState.expandedParcels,
            currentState.expandedParcels,
          ),
          player: sanitizePlayerPosition(savedState.player, currentState.player),
          facing:
            savedState.facing === 'up' ||
            savedState.facing === 'down' ||
            savedState.facing === 'left' ||
            savedState.facing === 'right'
              ? savedState.facing
              : currentState.facing,
          selectedSeed: CROP_TYPES.includes(savedState.selectedSeed as CropType)
            ? (savedState.selectedSeed as CropType)
            : currentState.selectedSeed,
          appliedFriendGiftIds: sanitizeStringIds(
            savedState.appliedFriendGiftIds,
            currentState.appliedFriendGiftIds,
          ),
          farmLot: normalizeFarmLotSave(savedState.farmLot),
          fishing: normalizeFishingProgress(savedState.fishing, currentState.fishing),
          newYear: sanitizeNewYearProgress(savedState.newYear, currentState.newYear),
          settings: {
            ...currentState.settings,
            ...savedState.settings,
            musicVolume:
              typeof savedState.settings?.musicVolume === 'number' &&
              Number.isFinite(savedState.settings.musicVolume)
                ? Math.max(0, Math.min(1, savedState.settings.musicVolume))
                : currentState.settings.musicVolume,
            christmasThemeEnabled:
              typeof savedState.settings?.christmasThemeEnabled === 'boolean'
                ? savedState.settings.christmasThemeEnabled
                : currentState.settings.christmasThemeEnabled,
          },
          ownedOutfits: sanitizeOwnedIds(
            savedState.ownedOutfits,
            currentState.ownedOutfits,
            (id) => getWardrobeItem(id) !== undefined,
          ),
          selectedCapybara: normalizeSavedCapybaraType(
            savedState.selectedCapybara,
            Object.prototype.hasOwnProperty.call(savedState, 'selectedCapybara'),
          ),
          ownedHeroes: Array.isArray(savedState.ownedHeroes)
            ? savedState.ownedHeroes.filter(
                (hero): hero is HeroId =>
                  typeof hero === 'string' &&
                  (HERO_FOLDERS as readonly string[]).includes(hero),
              )
            : currentState.ownedHeroes,
          selectedHero:
            typeof savedState.selectedHero === 'string' &&
            (HERO_FOLDERS as readonly string[]).includes(savedState.selectedHero) &&
            (savedState.ownedHeroes ?? currentState.ownedHeroes).includes(savedState.selectedHero as HeroId)
              ? (savedState.selectedHero as HeroId)
              : currentState.selectedHero,
          girlOwnedOutfits: sanitizeOwnedIds(
            savedState.girlOwnedOutfits,
            currentState.girlOwnedOutfits,
            (id) => getGirlWardrobeItem(id) !== undefined,
          ),
          girlEquippedOutfits: sanitizeGirlEquippedOutfits(
            savedState.girlEquippedOutfits,
          ),
          ownedDecorations: sanitizeOwnedIds(
            savedState.ownedDecorations,
            currentState.ownedDecorations,
            (id) => getDecorationItem(id) !== undefined,
          ),
          placedDecorations: sanitizePlacedDecorations(
            savedState.placedDecorations,
            currentState.placedDecorations,
          ),
          equippedOutfits: sanitizeEquippedOutfits(savedState.equippedOutfits),
          animalRequests: sanitizeAnimalRequests(savedState.animalRequests, currentState.animalRequests),
          petCare: sanitizePetCare(savedState.petCare, currentState.petCare),
          daily: sanitizeDaily(savedState.daily, currentState.daily),
        };
      },
      partialize: selectPersistedGameState,
      onRehydrateStorage: () => (_state, error) => {
        saveLoadError = error ?? null;
        if (error) console.error('Unable to load the garden save.', error);
      },
    },
  ),
);

export const GAME_SAVE_STORAGE_KEY = 'capybaras-garden-save';
const DEVICE_ID_STORAGE_KEY = 'capybaras-garden-device-id';
const DEVICE_SAVE_STORAGE_PREFIX = 'capybaras-garden-device-save:';
const ACTIVE_ACCOUNT_STORAGE_KEY = 'capybaras-garden-active-account';
let deviceIdPromise: Promise<string> | null = null;
let guestSaveTimer: ReturnType<typeof setTimeout> | undefined;

export const getGameSaveSnapshot = (): GameSaveSnapshot =>
  JSON.parse(JSON.stringify(selectPersistedGameState(useGameStore.getState()))) as GameSaveSnapshot;

export const getActiveSaveAccountId = () => AsyncStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY);

export const setActiveSaveAccountId = (userId: string | null) =>
  userId
    ? AsyncStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, userId)
    : AsyncStorage.removeItem(ACTIVE_ACCOUNT_STORAGE_KEY);

export const getDeviceId = () => {
  if (!deviceIdPromise) {
    deviceIdPromise = (async () => {
      const savedId = await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (savedId) return savedId;
      const createdId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, createdId);
      return createdId;
    })().catch((error: unknown) => {
      deviceIdPromise = null;
      throw error;
    });
  }
  return deviceIdPromise;
};

export const readDeviceGameSave = async (deviceId: string): Promise<GameSaveSnapshot | null> => {
  const serialized = await AsyncStorage.getItem(`${DEVICE_SAVE_STORAGE_PREFIX}${deviceId}`);
  if (!serialized) return null;
  const parsed: unknown = JSON.parse(serialized);
  if (!parsed || typeof parsed !== 'object' || !('state' in parsed)) {
    throw new Error('The saved guest copy is not a valid garden save.');
  }
  const state = parsed.state as Partial<GameSaveSnapshot>;
  return {
    ...state,
    fertilizerInventory: {
      ...createEmptyFertilizerInventory(),
      ...state.fertilizerInventory,
    },
    plots: Object.fromEntries(
      Object.entries(state.plots ?? {}).map(([key, plot]) => [
        key,
        {
          ...plot,
          fertilizer: plot.fertilizer ?? null,
          growthDuration: plot.growthDuration ?? null,
          isGolden: plot.isGolden === true,
        },
      ]),
    ),
    goldenCarrots: state.goldenCarrots ?? 0,
    eventTickets: state.eventTickets ?? 0,
    soilInventory: state.soilInventory ?? 0,
    fenceInventory: state.fenceInventory ?? 0,
    gardenSoilTiles: state.gardenSoilTiles ?? [],
    placedGardenFences: state.placedGardenFences ?? [],
    unlockedCells: state.unlockedCells ?? [],
    stallPositions: normalizeStallPositions(state.stallPositions),
    removedObstacles: state.removedObstacles ?? [],
    expandedParcels: state.expandedParcels ?? [],
    appliedFriendGiftIds: state.appliedFriendGiftIds ?? [],
    farmLot: normalizeFarmLotSave(state.farmLot),
    fishing: normalizeFishingProgress(state.fishing),
    newYear: sanitizeNewYearProgress(state.newYear),
    settings: {
      ...state.settings,
      musicVolume:
        typeof state.settings?.musicVolume === 'number' &&
        Number.isFinite(state.settings.musicVolume)
          ? Math.max(0, Math.min(1, state.settings.musicVolume))
          : DEFAULT_MUSIC_VOLUME,
      christmasThemeEnabled: state.settings?.christmasThemeEnabled !== false,
    },
  } as GameSaveSnapshot;
};

export const writeDeviceGameSave = async (deviceId: string, save: GameSaveSnapshot) =>
  AsyncStorage.setItem(
    `${DEVICE_SAVE_STORAGE_PREFIX}${deviceId}`,
    JSON.stringify({ state: save, version: 11 }),
  );

export const installGameSaveSnapshot = async (save: GameSaveSnapshot) => {
  await AsyncStorage.setItem(
    GAME_SAVE_STORAGE_KEY,
    JSON.stringify({ state: save, version: 11 }),
  );
  await useGameStore.persist.rehydrate();
};

useGameStore.subscribe(() => {
  if (guestSaveTimer) clearTimeout(guestSaveTimer);
  guestSaveTimer = setTimeout(() => {
    void (async () => {
      if (await AsyncStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY)) return;
      const deviceId = await getDeviceId();
      await writeDeviceGameSave(deviceId, getGameSaveSnapshot());
    })().catch((error: unknown) => {
      console.error('Unable to save the guest garden for this device.', error);
    });
  }, 700);
});

// Keep the walking and placement rules in step with the saved stall positions.
useGameStore.subscribe((state, previous) => {
  if (state.stallPositions !== previous.stallPositions) {
    setActiveStallPositions(state.stallPositions);
  }
});
