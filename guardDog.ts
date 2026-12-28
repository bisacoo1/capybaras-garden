import {
  advanceGrowth,
  CROPS,
  GARDEN_COLS,
  GARDEN_PLOT_KEY_PATTERN,
  GARDEN_ROWS,
  type CropType,
  type Direction,
  type GardenCell,
  type GardenFencePlacement,
  type GardenPlot,
  PLOT_CELLS,
  type PlayerPosition,
} from './gameRules.ts';
import { EXPANSION_PARCEL_IDS, LAND_PARCELS } from './landRules.ts';
import type { EquippedOutfits } from './wardrobe.ts';
import {
  sanitizeGirlEquippedOutfits,
  type CapybaraType,
  type GirlEquippedOutfits,
} from './girlWardrobe.ts';

export type GuardDogStatus = {
  isAwake: boolean;
  awakeUntil: string | null;
  freeFeedAvailable: boolean;
};

export type FriendGarden = {
  ownerId: string;
  ownerNickname: string;
  plots: Record<string, GardenPlot>;
  gardenSoilTiles: GardenCell[];
  placedGardenFences: GardenFencePlacement[];
  expandedParcels: string[];
  player: PlayerPosition;
  facing: Direction;
  capybaraType: CapybaraType;
  equippedOutfits: EquippedOutfits;
  girlEquippedOutfits: GirlEquippedOutfits;
  dog: GuardDogStatus;
};

export type GuardDogFeedResult = GuardDogStatus & {
  wasFree: boolean;
  coins: number;
};

export type GuardDogCollectionNotice = {
  noticeId: number;
  visitorNickname: string;
  crop: CropType;
  plotKey: string;
  collectedAt: string;
};

export type FriendCropCollectionResult =
  | { status: 'collected'; crop: CropType; visitorHarvest: number; dog: GuardDogStatus }
  | { status: 'guarded'; dog: GuardDogStatus }
  | { status: 'not-collectable' }
  | { status: 'not-ripe' }
  | { status: 'empty' };

export const clearFriendCollectedPlot = (
  plot: GardenPlot,
  crop: CropType,
  collectedAt: string,
): GardenPlot => {
  const collectedAtMs = Date.parse(collectedAt);
  if (
    plot.crop !== crop ||
    !Number.isFinite(collectedAtMs) ||
    advanceGrowth(plot, collectedAtMs).stage < 2
  ) {
    return plot;
  }
  return {
    crop: null,
    stage: 0,
    wateredUntil: null,
    fertilizer: null,
    growthDuration: null,
    isGolden: false,
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export const parseGuardDogCollectionNotices = (
  value: unknown,
): GuardDogCollectionNotice[] | null => {
  if (!Array.isArray(value)) return null;
  const notices: GuardDogCollectionNotice[] = [];
  for (const entry of value) {
    if (
      !isRecord(entry) ||
      !Number.isSafeInteger(entry.notice_id) ||
      Number(entry.notice_id) < 1 ||
      typeof entry.visitor_nickname !== 'string' ||
      typeof entry.crop !== 'string' ||
      !Object.prototype.hasOwnProperty.call(CROPS, entry.crop) ||
      typeof entry.plot_key !== 'string' ||
      !GARDEN_PLOT_KEY_PATTERN.test(entry.plot_key) ||
      typeof entry.collected_at !== 'string' ||
      !Number.isFinite(Date.parse(entry.collected_at))
    ) {
      return null;
    }
    notices.push({
      noticeId: Number(entry.notice_id),
      visitorNickname: entry.visitor_nickname,
      crop: entry.crop as CropType,
      plotKey: entry.plot_key,
      collectedAt: entry.collected_at,
    });
  }
  return notices;
};

const parseCell = (value: unknown): GardenCell | null => {
  if (!isRecord(value) || !Number.isInteger(value.col) || !Number.isInteger(value.row)) {
    return null;
  }
  const { col, row } = value;
  if (!isFiniteNumber(col) || !isFiniteNumber(row) || col < 0 || col >= GARDEN_COLS || row < 0 || row >= GARDEN_ROWS) {
    return null;
  }
  return { col, row };
};

export const parseGuardDogStatus = (value: unknown): GuardDogStatus | null => {
  if (
    !isRecord(value) ||
    typeof value.is_awake !== 'boolean' ||
    typeof value.free_feed_available !== 'boolean' ||
    (value.awake_until !== null && typeof value.awake_until !== 'string')
  ) {
    return null;
  }
  return {
    isAwake: value.is_awake,
    awakeUntil: value.awake_until,
    freeFeedAvailable: value.free_feed_available,
  };
};

export const parseGuardDogFeedResult = (value: unknown): GuardDogFeedResult | null => {
  const status = parseGuardDogStatus(value);
  if (
    !status ||
    !isRecord(value) ||
    typeof value.free_feed !== 'boolean' ||
    !Number.isSafeInteger(value.coins) ||
    Number(value.coins) < 0
  ) {
    return null;
  }
  return { ...status, wasFree: value.free_feed, coins: Number(value.coins) };
};

export const parseFriendCropCollectionResult = (
  value: unknown,
): FriendCropCollectionResult | null => {
  if (!isRecord(value) || typeof value.status !== 'string') return null;
  if (value.status === 'not_collectable') return { status: 'not-collectable' };
  if (value.status === 'empty' || value.status === 'not_ripe') {
    return { status: value.status === 'empty' ? 'empty' : 'not-ripe' };
  }
  const dog = parseGuardDogStatus(value.dog_status);
  if (value.status === 'guarded') return dog ? { status: 'guarded', dog } : null;
  if (
    value.status !== 'collected' ||
    typeof value.crop !== 'string' ||
    !Object.prototype.hasOwnProperty.call(CROPS, value.crop) ||
    !Number.isSafeInteger(value.visitor_harvest) ||
    Number(value.visitor_harvest) < 1 ||
    !dog
  ) {
    return null;
  }
  return {
    status: 'collected',
    crop: value.crop as CropType,
    visitorHarvest: Number(value.visitor_harvest),
    dog,
  };
};

export const parseFriendGarden = (value: unknown): FriendGarden | null => {
  if (!isRecord(value) || typeof value.owner_id !== 'string' || typeof value.owner_nickname !== 'string') {
    return null;
  }
  if (!isRecord(value.player) || !isFiniteNumber(value.player.col) || !isFiniteNumber(value.player.row)) {
    return null;
  }
  if (!['up', 'down', 'left', 'right'].includes(String(value.facing))) return null;
  // This view is read-only, so entries that fail validation are skipped instead of hiding the
  // whole garden. Skipped entries are logged so the cause can be found.
  const skipped: string[] = [];
  const gardenSoilTiles: GardenCell[] = [];
  for (const tile of Array.isArray(value.garden_soil_tiles) ? value.garden_soil_tiles : []) {
    const cell = parseCell(tile);
    if (cell) gardenSoilTiles.push(cell);
    else skipped.push(`soil tile ${JSON.stringify(tile)}`);
  }
  if (!Array.isArray(value.placed_garden_fences)) return null;
  const validPlotKeys = new Set(
    [...PLOT_CELLS, ...gardenSoilTiles].map(({ col, row }) => `${col},${row}`),
  );
  const placedGardenFences: GardenFencePlacement[] = [];
  for (const fence of value.placed_garden_fences) {
    const cell = parseCell(fence);
    if (
      !cell ||
      !isRecord(fence) ||
      (fence.orientation !== 'horizontal' && fence.orientation !== 'vertical')
    ) {
      skipped.push(`fence ${JSON.stringify(fence)}`);
      continue;
    }
    placedGardenFences.push({ ...cell, orientation: fence.orientation });
  }
  if (!isRecord(value.plots) || !isRecord(value.equipped_outfits)) return null;

  const plots: Record<string, GardenPlot> = {};
  for (const [key, plot] of Object.entries(value.plots)) {
    const crop = isRecord(plot) ? plot.crop : undefined;
    if (
      !validPlotKeys.has(key) ||
      !isRecord(plot) ||
      (crop !== null &&
        (typeof crop !== 'string' || !Object.prototype.hasOwnProperty.call(CROPS, crop)))
    ) {
      skipped.push(`plot ${key} ${JSON.stringify(plot)}`);
      continue;
    }
    if (
      !Number.isInteger(plot.stage) ||
      ![0, 1, 2].includes(Number(plot.stage)) ||
      (plot.wateredUntil !== undefined &&
        plot.wateredUntil !== null &&
        (!isFiniteNumber(plot.wateredUntil) || plot.wateredUntil < 0)) ||
      (plot.fertilizer !== undefined &&
        plot.fertilizer !== null &&
        plot.fertilizer !== 'none' &&
        plot.fertilizer !== 'basic' &&
        plot.fertilizer !== 'super') ||
      (plot.growthDuration !== undefined &&
        plot.growthDuration !== null &&
        (!isFiniteNumber(plot.growthDuration) || plot.growthDuration < 0)) ||
      (plot.isGolden !== undefined && typeof plot.isGolden !== 'boolean')
    ) {
      skipped.push(`plot ${key} ${JSON.stringify(plot)}`);
      continue;
    }
    plots[key] = {
      crop: crop as CropType | null,
      stage: Number(plot.stage) as GardenPlot['stage'],
      wateredUntil: isFiniteNumber(plot.wateredUntil) ? plot.wateredUntil : null,
      fertilizer:
        plot.fertilizer === 'basic' || plot.fertilizer === 'super' ? plot.fertilizer : null,
      growthDuration: isFiniteNumber(plot.growthDuration) ? plot.growthDuration : null,
      isGolden: plot.isGolden === true,
    };
  }

  // Older saves can lack some outfit slots, so a missing slot counts as empty.
  const outfits: Record<string, unknown> = isRecord(value.equipped_outfits)
    ? value.equipped_outfits
    : {};
  if (
    !['body', 'neck', 'face', 'head'].every(
      (slot) => outfits[slot] === undefined || outfits[slot] === null || typeof outfits[slot] === 'string',
    )
  ) {
    return null;
  }
  const dog = parseGuardDogStatus(value.dog_status);
  if (!dog) return null;
  // Which expansion parcels the friend owns: reported by newer servers, or
  // inferred when they have built (soil/fences) inside a parcel's rect.
  const reportedParcels = Array.isArray(value.expanded_parcels)
    ? value.expanded_parcels.filter((entry): entry is string => typeof entry === 'string')
    : null;
  const expandedParcels =
    reportedParcels ??
    EXPANSION_PARCEL_IDS.filter((id) => {
      const parcel = LAND_PARCELS.find((item) => item.id === id);
      if (!parcel) return false;
      const parcelKeys = new Set(parcel.cells.map(({ col, row }) => `${col},${row}`));
      return [...gardenSoilTiles, ...placedGardenFences].some((cell) =>
        parcelKeys.has(`${cell.col},${cell.row}`),
      );
    });
  if (skipped.length > 0) {
    console.warn(`Friend garden: skipped ${skipped.length} invalid entries`, skipped);
  }

  return {
    ownerId: value.owner_id,
    ownerNickname: value.owner_nickname,
    plots,
    gardenSoilTiles,
    placedGardenFences,
    expandedParcels,
    player: { col: value.player.col, row: value.player.row },
    facing: value.facing as Direction,
    capybaraType: value.capybara_type === 'girl' ? 'girl' : 'boy',
    equippedOutfits: {
      body: (outfits.body as string | null | undefined) ?? null,
      neck: (outfits.neck as string | null | undefined) ?? null,
      face: (outfits.face as string | null | undefined) ?? null,
      head: (outfits.head as string | null | undefined) ?? null,
    },
    girlEquippedOutfits: sanitizeGirlEquippedOutfits(value.girl_equipped_outfits),
    dog,
  };
};
