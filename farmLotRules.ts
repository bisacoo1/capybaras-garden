import {
  CROPS,
  FERTILIZERS,
  type CropType,
  type FertilizerType,
  type PlayerPosition,
} from './gameRules';

export type FarmTreeType = 'apple' | 'orange' | 'mango';
export type FarmEdge = 'top' | 'right' | 'bottom' | 'left';
export type FarmCell = { col: number; row: number };
export type FarmFence = FarmCell & { edge: FarmEdge };
export type FarmCropPlot = {
  crop: CropType | null;
  plantedAt: number | null;
  wateredAt: number | null;
  fertilizer: FertilizerType | null;
};
export type FarmTree = {
  spot: string;
  type: FarmTreeType;
  wateredAt: number | null;
  fruitReadyAt: number | null;
};
export type FarmLotSave = {
  owned: boolean;
  tractorOwned: boolean;
  snowTruckOwned: boolean;
  player: PlayerPosition;
  soilTiles: FarmCell[];
  tilledTiles: FarmCell[];
  fences: FarmFence[];
  crops: Record<string, FarmCropPlot>;
  trees: FarmTree[];
  fruitInventory: Record<FarmTreeType, number>;
  snowSeason: string | null;
  clearedSnowTiles: string[];
};

export const FARM_LOT_PRICE = 2000;
export const FARM_TRACTOR_PRICE = 1500;
export const FARM_SNOW_TRUCK_PRICE = 800;
export const FARM_PLOW_TILE_PRICE = 10;
export const FARM_TREE_PRICE = 500;
export const FARM_TREE_STAGE_MS = 10 * 60 * 1000;
export const FARM_CROP_GROW_MS = 30 * 60 * 1000;
export const FARM_WORLD_COLS = 28;
export const FARM_WORLD_ROWS = 22;
export const FARM_FIELD = { left: 4, top: 0, width: 20, height: 15 } as const;
export const FARM_GATE = { col: 12, row: 13 } as const;
const LEGACY_FARM_FIELD = { left: 8, top: 6, width: 10, height: 8 } as const;
export const FARM_ORCHARD_SPOTS = [
  { col: 10, row: 2 },
  { col: 13, row: 2 },
  { col: 16, row: 2 },
  { col: 19, row: 2 },
  { col: 20, row: 7 },
  { col: 20, row: 10 },
  { col: 20, row: 13 },
] as const;
export const FARM_PARKING = { left: 9, top: 16, width: 8, height: 4 } as const;
export const FARM_TRACTOR_START = { col: 10, row: 17 } as const;
export const FARM_SNOW_TRUCK_START = { col: 14, row: 17 } as const;

const cropTypes: CropType[] = Object.keys(CROPS) as CropType[];
const treeTypes: FarmTreeType[] = ['apple', 'orange', 'mango'];
const fertilizerTypes: FertilizerType[] = ['basic', 'super'];
const edges: FarmEdge[] = ['top', 'right', 'bottom', 'left'];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isFarmCell = (value: unknown): value is FarmCell =>
  isRecord(value) &&
  Number.isInteger(value.col) &&
  Number.isInteger(value.row) &&
  Number(value.col) >= 0 &&
  Number(value.col) < FARM_WORLD_COLS &&
  Number(value.row) >= 0 &&
  Number(value.row) < FARM_WORLD_ROWS;
const isFarmFence = (value: unknown): value is FarmFence => {
  if (!isRecord(value)) return false;
  const edge = value.edge;
  return isFarmCell(value) && typeof edge === 'string' && edges.includes(edge as FarmEdge);
};
const isFarmCrop = (value: unknown): value is CropType =>
  typeof value === 'string' && cropTypes.includes(value as CropType);
const isTreeType = (value: unknown): value is FarmTreeType =>
  typeof value === 'string' && treeTypes.includes(value as FarmTreeType);
const cellKey = (cell: FarmCell) => `${cell.col},${cell.row}`;
const cellKeys = (cells: readonly FarmCell[]) => new Set(cells.map(cellKey));
const isInsideFarmField = (
  cell: FarmCell,
  field: { left: number; top: number; width: number; height: number },
) =>
  cell.col > field.left &&
  cell.col < field.left + field.width - 1 &&
  cell.row > field.top &&
  cell.row < field.top + field.height - 1;
const makeFieldCells = (): FarmCell[] =>
  Array.from({ length: FARM_FIELD.height - 2 }, (_, row) =>
    Array.from({ length: FARM_FIELD.width - 2 }, (_, col) => ({
      col: FARM_FIELD.left + col + 1,
      row: FARM_FIELD.top + row + 1,
    })),
  )
    .flat()
    .filter((cell) => !(cell.col === FARM_GATE.col && cell.row === FARM_GATE.row));
const makeInitialFences = (
  field: { left: number; top: number; width: number; height: number },
): FarmFence[] => {
  const left = field.left + 1;
  const right = field.left + field.width - 2;
  const top = field.top + 1;
  const bottom = field.top + field.height - 2;
  const fences: FarmFence[] = [];
  for (let col = left; col <= right; col += 1) {
    fences.push({ col, row: top, edge: 'top' });
    if (
      !(
        col === FARM_GATE.col &&
        (bottom === FARM_GATE.row || bottom === FARM_GATE.row - 1)
      )
    ) {
      fences.push({ col, row: bottom, edge: 'bottom' });
    }
  }
  for (let row = top; row <= bottom; row += 1) {
    fences.push({ col: left, row, edge: 'left' });
    fences.push({ col: right, row, edge: 'right' });
  }
  return fences;
};
const sameFences = (left: readonly FarmFence[], right: readonly FarmFence[]) =>
  left.length === right.length &&
  left.every(
    (fence, index) =>
      fence.col === right[index].col &&
      fence.row === right[index].row &&
      fence.edge === right[index].edge,
  );
const initialFarmFences = makeInitialFences(FARM_FIELD);
const legacyInitialFarmFences = makeInitialFences(LEGACY_FARM_FIELD);

export const createInitialFarmLotSave = (): FarmLotSave => {
  const soilTiles = makeFieldCells();
  const tilledTiles = soilTiles.filter(
    (cell) => cell.col <= FARM_FIELD.left + 2 && cell.row <= FARM_FIELD.top + 3,
  );
  return {
    owned: false,
    tractorOwned: false,
    snowTruckOwned: false,
    player: { col: FARM_GATE.col, row: FARM_GATE.row + 1 },
    soilTiles,
    tilledTiles,
    fences: initialFarmFences,
    crops: {},
    trees: [],
    fruitInventory: { apple: 0, orange: 0, mango: 0 },
    snowSeason: null,
    clearedSnowTiles: [],
  };
};

export const isFarmFieldCell = (cell: FarmCell) =>
  isInsideFarmField(cell, FARM_FIELD) &&
  !(cell.col === FARM_GATE.col && cell.row === FARM_GATE.row);

export const isOrchardSpot = (spot: string) =>
  FARM_ORCHARD_SPOTS.some((cell) => cellKey(cell) === spot);

export const isFarmOrchardMarkerCell = (cell: FarmCell, spot: FarmCell) =>
  Math.hypot(cell.col + 0.5 - spot.col, cell.row + 0.5 - spot.row) <= Math.SQRT1_2 + 0.001;

export const normalizeFarmLotSave = (value: unknown): FarmLotSave => {
  const defaults = createInitialFarmLotSave();
  if (!isRecord(value)) return defaults;

  const rawSoilTiles = Array.isArray(value.soilTiles)
    ? value.soilTiles.filter(isFarmCell).filter(isFarmFieldCell)
    : defaults.soilTiles;
  // Dedupe: a duplicated soil tile would otherwise be charged twice when plowing a selection.
  const seenSoilKeys = new Set<string>();
  const dedupedSoilTiles = rawSoilTiles.filter((cell) => {
    const key = cellKey(cell);
    if (seenSoilKeys.has(key)) return false;
    seenSoilKeys.add(key);
    return true;
  });
  const rawSoilKeys = cellKeys(dedupedSoilTiles);
  const soilTiles = [
    ...dedupedSoilTiles,
    ...defaults.soilTiles.filter((cell) => !rawSoilKeys.has(cellKey(cell))),
  ];
  const soilKeys = cellKeys(soilTiles);
  const tilledTiles = Array.isArray(value.tilledTiles)
    ? value.tilledTiles
        .filter(isFarmCell)
        .filter((cell) => soilKeys.has(cellKey(cell)))
        .filter((cell, index, all) => all.findIndex((item) => cellKey(item) === cellKey(cell)) === index)
    : defaults.tilledTiles;
  const rawFences = Array.isArray(value.fences) ? value.fences.filter(isFarmFence) : null;
  const dedupedFences =
    rawFences === null
      ? null
      : rawFences.filter(
          (fence, index, all) =>
            all.findIndex(
              (item) => item.col === fence.col && item.row === fence.row && item.edge === fence.edge,
            ) === index,
        );
  const fences =
    dedupedFences === null || sameFences(dedupedFences, legacyInitialFarmFences)
      ? initialFarmFences
      : dedupedFences;
  const crops: FarmLotSave['crops'] = {};
  if (isRecord(value.crops)) {
    for (const [key, plot] of Object.entries(value.crops)) {
      const match = /^(\d+),(\d+)$/.exec(key);
      if (!match || !isRecord(plot) || !soilKeys.has(key)) continue;
      // Missing keys (older/partial saves) count as null; only present-but-malformed values drop the plot.
      const plantedAt = plot.plantedAt === null || plot.plantedAt === undefined ? null : plot.plantedAt;
      const wateredAt = plot.wateredAt === null || plot.wateredAt === undefined ? null : plot.wateredAt;
      const fertilizer = plot.fertilizer === undefined ? null : plot.fertilizer;
      if (
        (plot.crop !== null && !isFarmCrop(plot.crop)) ||
        (plot.crop === null && (plantedAt !== null || wateredAt !== null)) ||
        (plot.crop !== null && (!isFiniteNumber(plantedAt) || plantedAt < 0)) ||
        (wateredAt !== null && (!isFiniteNumber(wateredAt) || wateredAt < 0)) ||
        (fertilizer !== null && !fertilizerTypes.includes(fertilizer as FertilizerType))
      ) {
        continue;
      }
      crops[key] = {
        crop: plot.crop as CropType | null,
        plantedAt: plantedAt as number | null,
        wateredAt: wateredAt as number | null,
        fertilizer: fertilizer as FertilizerType | null,
      };
    }
  }
  const trees: FarmTree[] = [];
  if (Array.isArray(value.trees)) {
    for (const tree of value.trees) {
      // Missing wateredAt/fruitReadyAt keys (partial saves) count as null rather than dropping the tree.
      const wateredAt = isRecord(tree) && tree.wateredAt !== undefined ? tree.wateredAt : null;
      const fruitReadyAt =
        isRecord(tree) && tree.fruitReadyAt !== undefined ? tree.fruitReadyAt : null;
      if (
        !isRecord(tree) ||
        typeof tree.spot !== 'string' ||
        !isOrchardSpot(tree.spot) ||
        !isTreeType(tree.type) ||
        (wateredAt !== null && (!isFiniteNumber(wateredAt) || wateredAt < 0)) ||
        (fruitReadyAt !== null && (!isFiniteNumber(fruitReadyAt) || fruitReadyAt < 0)) ||
        trees.some((existing) => existing.spot === tree.spot)
      ) {
        continue;
      }
      trees.push({
        spot: tree.spot,
        type: tree.type,
        wateredAt: wateredAt as number | null,
        fruitReadyAt: fruitReadyAt as number | null,
      });
    }
  }
  const rawFruit = isRecord(value.fruitInventory) ? value.fruitInventory : {};
  const fruitInventory = Object.fromEntries(
    treeTypes.map((type) => [
      type,
      Number.isSafeInteger(rawFruit[type]) && Number(rawFruit[type]) >= 0
        ? Number(rawFruit[type])
        : 0,
    ]),
  ) as FarmLotSave['fruitInventory'];
  const rawPlayer = isRecord(value.player) ? value.player : defaults.player;

  return {
    owned: value.owned === true,
    tractorOwned: value.tractorOwned === true,
    snowTruckOwned: value.snowTruckOwned === true,
    player: {
      col: isFiniteNumber(rawPlayer.col)
        ? Math.max(0, Math.min(FARM_WORLD_COLS - 1, rawPlayer.col))
        : defaults.player.col,
      row: isFiniteNumber(rawPlayer.row)
        ? Math.max(0, Math.min(FARM_WORLD_ROWS - 1, rawPlayer.row))
        : defaults.player.row,
    },
    soilTiles,
    tilledTiles,
    fences,
    crops,
    trees,
    fruitInventory,
    snowSeason: typeof value.snowSeason === 'string' ? value.snowSeason : null,
    clearedSnowTiles: Array.isArray(value.clearedSnowTiles)
      ? [...new Set(value.clearedSnowTiles.filter((key) => /^\d+,\d+$/.test(key)))]
      : [],
  };
};

export const isFarmLotSave = (value: unknown): value is FarmLotSave => {
  if (!isRecord(value)) return false;
  const fruitInventory = value['fruitInventory'];
  if (!isRecord(fruitInventory)) return false;
  return (
    typeof value.owned === 'boolean' &&
    typeof value.tractorOwned === 'boolean' &&
    typeof value.snowTruckOwned === 'boolean' &&
    isRecord(value.player) &&
    isFiniteNumber(value.player.col) &&
    isFiniteNumber(value.player.row) &&
    Array.isArray(value.soilTiles) &&
    value.soilTiles.every((cell) => isFarmCell(cell) && isFarmFieldCell(cell)) &&
    Array.isArray(value.tilledTiles) &&
    value.tilledTiles.every((cell) => isFarmCell(cell)) &&
    Array.isArray(value.fences) &&
    value.fences.every(isFarmFence) &&
    isRecord(value.crops) &&
    Object.entries(value.crops).every(
      ([key, plot]) =>
        /^\d+,\d+$/.test(key) &&
        isRecord(plot) &&
        (plot.crop === null || isFarmCrop(plot.crop)) &&
        // Missing keys count as null (matches normalizeFarmLotSave).
        (plot.plantedAt === undefined || plot.plantedAt === null || isFiniteNumber(plot.plantedAt)) &&
        (plot.wateredAt === undefined || plot.wateredAt === null || isFiniteNumber(plot.wateredAt)) &&
        (plot.fertilizer === undefined ||
          plot.fertilizer === null ||
          fertilizerTypes.includes(plot.fertilizer as FertilizerType)),
    ) &&
    Array.isArray(value.trees) &&
    value.trees.every(
      (tree) =>
        isRecord(tree) &&
        typeof tree.spot === 'string' &&
        isOrchardSpot(tree.spot) &&
        isTreeType(tree.type) &&
        (tree.wateredAt === undefined || tree.wateredAt === null || isFiniteNumber(tree.wateredAt)) &&
        (tree.fruitReadyAt === undefined ||
          tree.fruitReadyAt === null ||
          isFiniteNumber(tree.fruitReadyAt)),
    ) &&
    treeTypes.every(
      (type) =>
        Number.isSafeInteger(fruitInventory[type]) && Number(fruitInventory[type]) >= 0,
    ) &&
    (value.snowSeason === null || typeof value.snowSeason === 'string') &&
    Array.isArray(value.clearedSnowTiles) &&
    value.clearedSnowTiles.every((key) => typeof key === 'string' && /^\d+,\d+$/.test(key))
  );
};

export const getFarmTreeStage = (tree: FarmTree, now: number) => {
  if (!isFiniteNumber(tree.wateredAt) || !isFiniteNumber(now) || now < tree.wateredAt) return 0;
  return Math.min(3, Math.floor((now - tree.wateredAt) / FARM_TREE_STAGE_MS));
};

export const getFarmTreeFruitRegrowMs = (type: FarmTreeType) =>
  type === 'apple' ? 8 * 60 * 60 * 1000 : type === 'orange' ? 12 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

export const isFarmTreeFruitReady = (tree: FarmTree, now: number) =>
  getFarmTreeStage(tree, now) === 3 &&
  (tree.fruitReadyAt === null || now >= tree.fruitReadyAt);

export const getFarmTreeGrowth = (
  tree: FarmTree,
  now: number,
): { progress: number; needsWater: boolean; ripe: boolean } => {
  if (!isFiniteNumber(tree.wateredAt) || !isFiniteNumber(now) || now < tree.wateredAt) {
    return { progress: 0, needsWater: true, ripe: false };
  }

  const ripe = isFarmTreeFruitReady(tree, now);
  if (isFiniteNumber(tree.fruitReadyAt)) {
    const regrowMs = getFarmTreeFruitRegrowMs(tree.type);
    const regrowStartedAt = tree.fruitReadyAt - regrowMs;
    return {
      progress: Math.min(1, Math.max(0, (now - regrowStartedAt) / regrowMs)),
      needsWater: false,
      ripe,
    };
  }

  return {
    progress: Math.min(1, Math.max(0, (now - tree.wateredAt) / (FARM_TREE_STAGE_MS * 3))),
    needsWater: false,
    ripe,
  };
};

export const getFarmCropGrowth = (
  plot: FarmCropPlot,
  now: number,
): { progress: number; stage: 0 | 1 | 2; needsWater: boolean; ripe: boolean } | null => {
  if (!plot.crop || !Object.prototype.hasOwnProperty.call(CROPS, plot.crop)) return null;
  if (!isFiniteNumber(plot.wateredAt)) {
    return { progress: 0, stage: 0, needsWater: true, ripe: false };
  }
  const reduction = plot.fertilizer ? FERTILIZERS[plot.fertilizer]?.growthReduction ?? 0 : 0;
  const growthMs = FARM_CROP_GROW_MS * (1 - reduction);
  const elapsed = isFiniteNumber(now) ? Math.max(0, now - plot.wateredAt) : 0;
  return {
    progress: Math.min(1, elapsed / growthMs),
    stage: Math.min(2, Math.floor((elapsed / growthMs) * 3)) as 0 | 1 | 2,
    needsWater: false,
    ripe: elapsed >= growthMs,
  };
};

export const getChristmasSnowDepth = (
  now: number,
  christmasEnabled: boolean,
): 'light' | 'heavy' | null => {
  if (!christmasEnabled) return null;
  const date = new Date(now);
  const month = date.getMonth();
  if (!((month === 11) || (month === 0 && date.getDate() <= 6))) return null;
  const seasonYear = month === 11 ? date.getFullYear() : date.getFullYear() - 1;
  const start = new Date(seasonYear, 11, 1).getTime();
  return now - start < 24 * 60 * 60 * 1000 ? 'light' : 'heavy';
};

export const getSnowSeasonKey = (now: number): string | null => {
  const date = new Date(now);
  if (date.getMonth() === 11) return String(date.getFullYear());
  if (date.getMonth() === 0 && date.getDate() <= 6) return String(date.getFullYear() - 1);
  return null;
};

export const isSnowCleared = (
  farm: Pick<FarmLotSave, 'snowSeason' | 'clearedSnowTiles'>,
  cell: FarmCell,
  seasonKey: string | null,
) =>
  seasonKey !== null &&
  farm.snowSeason === seasonKey &&
  farm.clearedSnowTiles.includes(cellKey(cell));

export const selectFarmPlowTiles = (
  farm: Pick<FarmLotSave, 'soilTiles' | 'tilledTiles' | 'crops'>,
  first: FarmCell,
  last: FarmCell,
) => {
  const minCol = Math.min(first.col, last.col);
  const maxCol = Math.max(first.col, last.col);
  const minRow = Math.min(first.row, last.row);
  const maxRow = Math.max(first.row, last.row);
  const tilled = cellKeys(farm.tilledTiles);
  return farm.soilTiles.filter((cell) => {
    const key = cellKey(cell);
    return (
      cell.col >= minCol &&
      cell.col <= maxCol &&
      cell.row >= minRow &&
      cell.row <= maxRow &&
      !tilled.has(key) &&
      farm.crops[key]?.crop == null
    );
  });
};

export const findFarmPath = (
  start: PlayerPosition,
  destination: FarmCell,
  fences: readonly FarmFence[],
): FarmCell[] | null => {
  const startCell = {
    col: Math.max(0, Math.min(FARM_WORLD_COLS - 1, Math.floor(start.col + 0.75))),
    row: Math.max(0, Math.min(FARM_WORLD_ROWS - 1, Math.floor(start.row + 0.75))),
  };
  if (
    destination.col < 0 ||
    destination.col >= FARM_WORLD_COLS ||
    destination.row < 0 ||
    destination.row >= FARM_WORLD_ROWS
  ) {
    return null;
  }
  const key = cellKey;
  const queue = [startCell];
  const previous = new Map<string, FarmCell | null>([[key(startCell), null]]);
  const directions: { col: number; row: number; from: FarmEdge; to: FarmEdge }[] = [
    { col: 0, row: -1, from: 'top', to: 'bottom' },
    { col: 1, row: 0, from: 'right', to: 'left' },
    { col: 0, row: 1, from: 'bottom', to: 'top' },
    { col: -1, row: 0, from: 'left', to: 'right' },
  ];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    if (current.col === destination.col && current.row === destination.row) break;
    for (const direction of directions) {
      const next = { col: current.col + direction.col, row: current.row + direction.row };
      const nextKey = key(next);
      if (
        next.col < 0 ||
        next.col >= FARM_WORLD_COLS ||
        next.row < 0 ||
        next.row >= FARM_WORLD_ROWS ||
        previous.has(nextKey) ||
        fences.some(
          (fence) =>
            (fence.col === current.col &&
              fence.row === current.row &&
              fence.edge === direction.from) ||
            (fence.col === next.col &&
              fence.row === next.row &&
              fence.edge === direction.to),
        )
      ) {
        continue;
      }
      previous.set(nextKey, current);
      queue.push(next);
    }
  }
  if (!previous.has(key(destination))) return null;
  const path: FarmCell[] = [];
  let current: FarmCell | null = destination;
  while (current && key(current) !== key(startCell)) {
    path.push(current);
    current = previous.get(key(current)) ?? null;
  }
  return path.reverse();
};

export const getFarmPlowTotal = (tractorOwned: boolean, tileCount: number) =>
  (tractorOwned ? 0 : FARM_TRACTOR_PRICE) + tileCount * FARM_PLOW_TILE_PRICE;

export const getFarmCellKey = cellKey;
