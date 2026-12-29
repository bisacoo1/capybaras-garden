import {
  GARDEN_COLS,
  GARDEN_PATH_CELLS,
  GARDEN_ROWS,
  GARDEN_SCENERY_CELLS,
  MARKET_STALL_CELLS,
  PLOT_CELLS,
  SEED_STALL_CELLS,
  TILE_SIZE,
  getStallFootprint,
  isPlayableGardenCell,
  isUnlockedGardenCell,
  type GardenCell,
  type GardenFencePlacement,
  type GardenPlot,
  type PlayerPosition,
  type StallPositions,
} from './gameRules.ts';
import { OBSTACLES } from './landRules.ts';

/**
 * The village has a 44 by 44 logical buildable grid. Grid coordinates are kept
 * in the same space as the farming/save rules; only the screen projection is
 * isometric. This means existing saves do not need to be translated.
 */
export const BUILDABLE_GRID_COLS = GARDEN_COLS;
export const BUILDABLE_GRID_ROWS = GARDEN_ROWS;
export const BUILDABLE_GRID_TILES = BUILDABLE_GRID_COLS * BUILDABLE_GRID_ROWS;

// A 2:1 isometric tile is two half-tile widths wide and one half-tile height
// high. TILE_SIZE remains the logical size used by the existing game rules.
export const ISO_HALF_TILE_WIDTH = TILE_SIZE;
export const ISO_HALF_TILE_HEIGHT = TILE_SIZE / 2;
export const ISO_TILE_WIDTH = ISO_HALF_TILE_WIDTH * 2;
export const ISO_TILE_HEIGHT = ISO_HALF_TILE_HEIGHT * 2;

export const isBuildableGardenCell = (col: number, row: number): boolean =>
  isPlayableGardenCell(col, row) &&
  col < BUILDABLE_GRID_COLS &&
  row < BUILDABLE_GRID_ROWS;

export type BuildingFootprintSize = 1 | 2 | 3 | 4;

export type BuildingId =
  | 'townHall'
  | 'armyCamps'
  | 'eagleArtillery'
  | 'heroHall'
  | 'workshop'
  | 'cannon'
  | 'archerTower'
  | 'xBow'
  | 'infernoTower'
  | 'clanCastle'
  | 'storage'
  | 'collector'
  | 'barracks'
  | 'laboratory'
  | 'buildersHut'
  | 'hiddenTesla'
  | 'giantBomb'
  | 'airBomb'
  | 'seekingAirMine'
  | 'tornadoTrap'
  | 'heroBanner'
  | 'wall'
  | 'bomb'
  | 'springTrap'
  | 'skeletonTrap'
  | 'decoration';

export type BuildingCategory = 'building' | 'defense' | 'trap' | 'decoration';

export type BuildingDefinition = {
  id: BuildingId;
  label: string;
  size: BuildingFootprintSize;
  cols: number;
  rows: number;
  tiles: number;
  category: BuildingCategory;
  description: string;
};

const defineBuilding = (
  id: BuildingId,
  label: string,
  size: BuildingFootprintSize,
  category: BuildingCategory,
  description: string,
): BuildingDefinition => ({
  id,
  label,
  size,
  cols: size,
  rows: size,
  tiles: size * size,
  category,
  description,
});

/** Common Clash-style building footprints, grouped exactly by the blueprint. */
export const COMMON_BUILDING_FOOTPRINTS: Record<
  BuildingFootprintSize,
  readonly BuildingId[]
> = {
  4: ['townHall', 'armyCamps', 'eagleArtillery', 'heroHall', 'workshop'],
  3: [
    'cannon',
    'archerTower',
    'xBow',
    'infernoTower',
    'clanCastle',
    'storage',
    'collector',
    'barracks',
    'laboratory',
  ],
  2: [
    'buildersHut',
    'hiddenTesla',
    'giantBomb',
    'airBomb',
    'seekingAirMine',
    'tornadoTrap',
    'heroBanner',
  ],
  1: ['wall', 'bomb', 'springTrap', 'skeletonTrap', 'decoration'],
};

// A shorter alias is useful to screens and tests that call this the building
// footprint table rather than the blueprint table.
export const BUILDING_FOOTPRINTS = COMMON_BUILDING_FOOTPRINTS;

const BUILDING_DEFINITIONS: readonly BuildingDefinition[] = [
  defineBuilding('townHall', 'Town Hall', 4, 'building', 'The heart of the village.'),
  defineBuilding('armyCamps', 'Army Camps', 4, 'building', 'Trains and houses the raiding party.'),
  defineBuilding('eagleArtillery', 'Eagle Artillery', 4, 'defense', 'Heavy long-range village defense.'),
  defineBuilding('heroHall', 'Hero Hall', 4, 'building', 'A home for village heroes.'),
  defineBuilding('workshop', 'Workshop', 4, 'building', 'Builds and upgrades village equipment.'),
  defineBuilding('cannon', 'Cannon', 3, 'defense', 'A dependable close-range defense.'),
  defineBuilding('archerTower', 'Archer Tower', 3, 'defense', 'Fires arrows at incoming raiders.'),
  defineBuilding('xBow', 'X-Bow', 3, 'defense', 'A powerful multi-shot defense.'),
  defineBuilding('infernoTower', 'Inferno Tower', 3, 'defense', 'Burns attackers with a concentrated beam.'),
  defineBuilding('clanCastle', 'Clan Castle', 3, 'building', 'Houses the clan and its troops.'),
  defineBuilding('storage', 'Storage', 3, 'building', 'Keeps village resources safe.'),
  defineBuilding('collector', 'Collector', 3, 'building', 'Collects coins and elixir.'),
  defineBuilding('barracks', 'Barracks', 3, 'building', 'Trains the village raiding troops.'),
  defineBuilding('laboratory', 'Laboratory', 3, 'building', 'Researches troop upgrades.'),
  defineBuilding('buildersHut', "Builder's Hut", 2, 'building', 'Houses a village builder.'),
  defineBuilding('hiddenTesla', 'Hidden Tesla', 2, 'defense', 'A concealed close-range defense.'),
  defineBuilding('giantBomb', 'Giant Bomb', 2, 'trap', 'A large single-use area trap.'),
  defineBuilding('airBomb', 'Air Bomb', 2, 'trap', 'A trap for attacking air troops.'),
  defineBuilding('seekingAirMine', 'Seeking Air Mine', 2, 'trap', 'A homing defense against air troops.'),
  defineBuilding('tornadoTrap', 'Tornado Trap', 2, 'trap', 'Lifts and scatters ground troops.'),
  defineBuilding('heroBanner', 'Hero Banner', 2, 'decoration', 'Displays a village hero banner.'),
  defineBuilding('wall', 'Wall', 1, 'building', 'A single-tile village wall segment.'),
  defineBuilding('bomb', 'Bomb', 1, 'trap', 'A single-tile explosive trap.'),
  defineBuilding('springTrap', 'Spring Trap', 1, 'trap', 'Launches troops away from the village.'),
  defineBuilding('skeletonTrap', 'Skeleton Trap', 1, 'trap', 'Releases skeletons to defend the village.'),
  defineBuilding('decoration', 'Decoration', 1, 'decoration', 'A small village decoration.'),
];

export const COMMON_BUILDINGS: readonly BuildingDefinition[] = BUILDING_DEFINITIONS;
export const BUILDING_CATALOG = COMMON_BUILDINGS;
export const BUILDINGS: Readonly<Record<BuildingId, BuildingDefinition>> =
  Object.fromEntries(BUILDING_DEFINITIONS.map((building) => [building.id, building])) as Record<
    BuildingId,
    BuildingDefinition
  >;

const normalizeBuildingId = (id: string): string =>
  id.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

const BUILDING_IDS_BY_NORMALIZED_ID = new Map<string, BuildingId>();
for (const building of BUILDING_DEFINITIONS) {
  BUILDING_IDS_BY_NORMALIZED_ID.set(normalizeBuildingId(building.id), building.id);
  BUILDING_IDS_BY_NORMALIZED_ID.set(normalizeBuildingId(building.label), building.id);
}

// Accept the singular/plural spellings used by the blueprint and older code.
const BUILDING_ALIASES: Record<string, BuildingId> = {
  armyCamp: 'armyCamps',
  cannons: 'cannon',
  archerTowers: 'archerTower',
  xBows: 'xBow',
  infernoTowers: 'infernoTower',
  storages: 'storage',
  collectors: 'collector',
  buildersHuts: 'buildersHut',
  hiddenTeslas: 'hiddenTesla',
  giantBombs: 'giantBomb',
  airBombs: 'airBomb',
  seekingAirMines: 'seekingAirMine',
  heroBanners: 'heroBanner',
  walls: 'wall',
  bombs: 'bomb',
  springTraps: 'springTrap',
  skeletonTraps: 'skeletonTrap',
  decorations: 'decoration',
};
for (const [alias, id] of Object.entries(BUILDING_ALIASES)) {
  BUILDING_IDS_BY_NORMALIZED_ID.set(normalizeBuildingId(alias), id);
}

export const getBuildingDefinition = (id: string): BuildingDefinition | undefined => {
  if (typeof id !== 'string') return undefined;
  const normalized = normalizeBuildingId(id);
  const canonical = BUILDING_IDS_BY_NORMALIZED_ID.get(normalized);
  return canonical ? BUILDINGS[canonical] : undefined;
};

export const getBuildingFootprint = (
  building: BuildingId | BuildingDefinition | BuildingFootprintSize,
): { cols: number; rows: number; tiles: number } | null => {
  if (typeof building === 'number') {
    return building === 1 || building === 2 || building === 3 || building === 4
      ? { cols: building, rows: building, tiles: building * building }
      : null;
  }
  const definition =
    typeof building === 'string' ? getBuildingDefinition(building) : building;
  if (!definition) return null;
  return { cols: definition.cols, rows: definition.rows, tiles: definition.tiles };
};

export type PlacedBuilding = {
  id: string;
  kind: BuildingId;
  /** Top-left logical grid cell of the footprint. */
  col: number;
  row: number;
};

let buildingIdCounter = 0;
export const createBuildingId = (): string => {
  buildingIdCounter += 1;
  return `building-${Date.now()}-${buildingIdCounter}`;
};

export const getBuildingCells = (
  anchor: GardenCell,
  building: BuildingId | BuildingDefinition | BuildingFootprintSize,
): GardenCell[] => {
  const footprint = getBuildingFootprint(building);
  if (!footprint || !Number.isInteger(anchor.col) || !Number.isInteger(anchor.row)) return [];
  const cells: GardenCell[] = [];
  for (let rowOffset = 0; rowOffset < footprint.rows; rowOffset += 1) {
    for (let colOffset = 0; colOffset < footprint.cols; colOffset += 1) {
      cells.push({ col: anchor.col + colOffset, row: anchor.row + rowOffset });
    }
  }
  return cells;
};

export const isBuildingAnchorInBounds = (
  anchor: GardenCell,
  building: BuildingId | BuildingDefinition | BuildingFootprintSize,
): boolean => {
  const cells = getBuildingCells(anchor, building);
  return cells.length > 0 && cells.every((cell) => isBuildableGardenCell(cell.col, cell.row));
};

export type BuildingPlacementContext = {
  plots?: Record<string, GardenPlot>;
  placedFences?: readonly GardenFencePlacement[];
  gardenSoilTiles?: readonly GardenCell[];
  otherBuildings?: readonly PlacedBuilding[];
  otherDefenses?: readonly { col: number; row: number; kind?: string }[];
  blockedCells?: readonly GardenCell[];
  player?: PlayerPosition;
  stallPositions?: StallPositions;
  removedObstacles?: readonly string[];
  /** When supplied, expansion cells must be unlocked as in the farming rules. */
  unlockedCells?: readonly GardenCell[];
  /** Fixed paths, plots, scenery, ponds, and stalls are blocked by default. */
  includeFixedScenery?: boolean;
};

const cellKey = ({ col, row }: GardenCell): string => `${col},${row}`;
const cellsOverlap = (left: readonly GardenCell[], right: readonly GardenCell[]): boolean => {
  const rightKeys = new Set(right.map(cellKey));
  return left.some((cell) => rightKeys.has(cellKey(cell)));
};

const fixedSceneryCells = (context: BuildingPlacementContext): GardenCell[] => {
  if (context.includeFixedScenery === false) return [];
  const stalls = context.stallPositions
    ? [getStallFootprint(context.stallPositions.market), getStallFootprint(context.stallPositions.seed)].flat()
    : [...MARKET_STALL_CELLS, ...SEED_STALL_CELLS];
  const obstacles = OBSTACLES.filter(
    (obstacle) => !context.removedObstacles?.includes(obstacle.id),
  ).flatMap((obstacle) => [...obstacle.cells]);
  return [
    ...PLOT_CELLS,
    ...GARDEN_PATH_CELLS,
    ...GARDEN_SCENERY_CELLS,
    ...stalls,
    ...obstacles,
  ];
};

export type DefenseFootprint = {
  kind?: string;
  /** Explicitly persisted so legacy anchor-based saves remain 1x1. */
  footprintSize?: 1 | 3;
};

export const getDefenseFootprintSize = (defense: DefenseFootprint): 1 | 3 =>
  defense.footprintSize ?? (defense.kind === 'archerTower' ? 3 : 1);

const defenseCells = (defense: DefenseFootprint & GardenCell): GardenCell[] =>
  getBuildingCells(defense, getDefenseFootprintSize(defense));

/**
 * Checks the complete footprint, not just its anchor. Unlike the old farming
 * parcel gate, this deliberately allows every cell in the 44x44 buildable
 * grid; fixed paths/scenery and other placed elements still block a footprint.
 */
export const canPlaceBuilding = (
  building: BuildingId | BuildingDefinition,
  anchor: GardenCell,
  context: BuildingPlacementContext = {},
): boolean => {
  const definition = typeof building === 'string' ? getBuildingDefinition(building) : building;
  if (!definition || !isBuildingAnchorInBounds(anchor, definition)) return false;
  const cells = getBuildingCells(anchor, definition);
  if (
    context.unlockedCells &&
    cells.some((cell) => !isUnlockedGardenCell(cell, context.unlockedCells))
  ) {
    return false;
  }
  const cellKeys = new Set(cells.map(cellKey));
  const hasBlockedCell = (blocked: readonly GardenCell[] = []) =>
    blocked.some((cell) => cellKeys.has(cellKey(cell)));

  if (hasBlockedCell(context.blockedCells)) return false;
  if (hasBlockedCell(context.gardenSoilTiles)) return false;
  if (hasBlockedCell(context.placedFences)) return false;
  if (hasBlockedCell(fixedSceneryCells(context))) return false;
  if (context.plots && cells.some((cell) => context.plots?.[cellKey(cell)])) return false;
  if (context.player) {
    const playerCell = {
      col: Math.floor(context.player.col + 0.75),
      row: Math.floor(context.player.row + 0.75),
    };
    if (cellKeys.has(cellKey(playerCell))) return false;
  }
  for (const other of context.otherBuildings ?? []) {
    const definitionForOther = getBuildingDefinition(other.kind);
    if (!definitionForOther) continue;
    if (cellsOverlap(cells, getBuildingCells(other, definitionForOther))) return false;
  }
  for (const defense of context.otherDefenses ?? []) {
    if (cellsOverlap(cells, defenseCells(defense))) return false;
  }
  return true;
};

// Anchor-first alias for screens that describe the operation as placing at a cell.
export const canPlaceBuildingAt = (
  anchor: GardenCell,
  building: BuildingId | BuildingDefinition,
  context: BuildingPlacementContext = {},
): boolean => canPlaceBuilding(building, anchor, context);

export const buildingAtCell = (
  cell: GardenCell,
  buildings: readonly PlacedBuilding[],
): PlacedBuilding | undefined =>
  buildings.find((building) => {
    const definition = getBuildingDefinition(building.kind);
    return definition
      ? getBuildingCells(building, definition).some(
          (footprintCell) => footprintCell.col === cell.col && footprintCell.row === cell.row,
        )
      : false;
  });

export const sanitizePlacedBuildings = (
  value: unknown,
  fallback: readonly PlacedBuilding[] = [],
): PlacedBuilding[] => {
  if (!Array.isArray(value)) return [...fallback];
  const seen = new Set<string>();
  const result: PlacedBuilding[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as Partial<PlacedBuilding>;
    const definition = typeof candidate.kind === 'string' ? getBuildingDefinition(candidate.kind) : undefined;
    if (
      !definition ||
      typeof candidate.id !== 'string' ||
      typeof candidate.col !== 'number' ||
      !Number.isInteger(candidate.col) ||
      typeof candidate.row !== 'number' ||
      !Number.isInteger(candidate.row) ||
      !isBuildingAnchorInBounds(candidate as GardenCell, definition) ||
      seen.has(candidate.id)
    ) {
      continue;
    }
    seen.add(candidate.id);
    result.push({ id: candidate.id, kind: definition.id, col: candidate.col, row: candidate.row });
  }
  // Do not restore overlapping footprints from malformed or older saves.
  return result.filter((building, index) =>
    result
      .slice(0, index)
      .every((other) => !cellsOverlap(getBuildingCells(building, building.kind), getBuildingCells(other, other.kind))),
  );
};

// --- Isometric projection -------------------------------------------------

export type IsoPoint = { x: number; y: number };
export type IsoGridPoint = { col: number; row: number };
export type IsoLayout = {
  /** Screen position of logical grid coordinate (0, 0), the top corner. */
  offsetX: number;
  offsetY: number;
  scale: number;
  tileSize?: number;
};
export type IsoRect = { left: number; top: number; width: number; height: number };

const isoTileSize = (layout: IsoLayout): number => layout.tileSize ?? TILE_SIZE;

/** Project a logical grid coordinate to its isometric screen coordinate. */
export const isoProject = (col: number, row: number, layout: IsoLayout): IsoPoint => {
  const tileSize = isoTileSize(layout);
  return {
    x: layout.offsetX + (col - row) * tileSize * layout.scale,
    y: layout.offsetY + (col + row) * (tileSize / 2) * layout.scale,
  };
};

export const isoProjectPoint = (point: IsoGridPoint, layout: IsoLayout): IsoPoint =>
  isoProject(point.col, point.row, layout);

/** Project a point expressed in the old logical pixel coordinate space. */
export const isoProjectWorld = (x: number, y: number, layout: IsoLayout): IsoPoint => {
  const tileSize = isoTileSize(layout);
  return isoProject(x / tileSize, y / tileSize, layout);
};

/** Inverse of isoProject; returned coordinates are continuous grid coordinates. */
export const isoUnproject = (point: IsoPoint, layout: IsoLayout): IsoGridPoint | null => {
  const tileSize = isoTileSize(layout);
  if (!Number.isFinite(layout.scale) || layout.scale <= 0 || tileSize <= 0) return null;
  const dx = (point.x - layout.offsetX) / (tileSize * layout.scale);
  const dy = (point.y - layout.offsetY) / ((tileSize / 2) * layout.scale);
  return { col: (dy + dx) / 2, row: (dy - dx) / 2 };
};

/** Convert a screen-space drag into logical grid deltas. */
export const isoScreenDeltaToGrid = (
  dx: number,
  dy: number,
  scale: number,
  tileSize = TILE_SIZE,
): IsoGridPoint => {
  if (!Number.isFinite(scale) || scale <= 0 || tileSize <= 0) return { col: 0, row: 0 };
  const horizontal = dx / (tileSize * scale);
  const vertical = dy / ((tileSize / 2) * scale);
  return { col: (vertical + horizontal) / 2, row: (vertical - horizontal) / 2 };
};

export const isoCellFromScreen = (
  x: number,
  y: number,
  layout: IsoLayout,
): GardenCell | null => {
  const point = isoUnproject({ x, y }, layout);
  if (!point) return null;
  const col = Math.floor(point.col);
  const row = Math.floor(point.row);
  return isBuildableGardenCell(col, row) ? { col, row } : null;
};

/** Top, right, bottom, left corners of one logical grid cell. */
export const isoCellCorners = (
  col: number,
  row: number,
  layout: IsoLayout,
): [IsoPoint, IsoPoint, IsoPoint, IsoPoint] => [
  isoProject(col, row, layout),
  isoProject(col + 1, row, layout),
  isoProject(col + 1, row + 1, layout),
  isoProject(col, row + 1, layout),
];

export const isoCellCenter = (cell: GardenCell, layout: IsoLayout): IsoPoint =>
  isoProject(cell.col + 0.5, cell.row + 0.5, layout);

export const isoCellPath = (col: number, row: number, layout: IsoLayout): string => {
  const [top, right, bottom, left] = isoCellCorners(col, row, layout);
  return `M ${top.x} ${top.y} L ${right.x} ${right.y} L ${bottom.x} ${bottom.y} L ${left.x} ${left.y} Z`;
};

/** Bounding rectangle of a logical pixel rectangle after isometric projection. */
export const isoWorldRect = (
  x: number,
  y: number,
  width: number,
  height: number,
  layout: IsoLayout,
): IsoRect => {
  const corners = [
    isoProjectWorld(x, y, layout),
    isoProjectWorld(x + width, y, layout),
    isoProjectWorld(x + width, y + height, layout),
    isoProjectWorld(x, y + height, layout),
  ];
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return {
    left,
    top,
    width: Math.max(...xs) - left,
    height: Math.max(...ys) - top,
  };
};

export const isoFootprintRect = (
  anchor: GardenCell,
  building: BuildingId | BuildingDefinition | BuildingFootprintSize,
  layout: IsoLayout,
): IsoRect | null => {
  const footprint = getBuildingFootprint(building);
  if (!footprint) return null;
  const tileSize = isoTileSize(layout);
  return isoWorldRect(
    anchor.col * tileSize,
    anchor.row * tileSize,
    footprint.cols * tileSize,
    footprint.rows * tileSize,
    layout,
  );
};

/** Screen rectangle for an upright sprite centred on a logical world rect. */
export const isoSpriteRect = (
  x: number,
  y: number,
  width: number,
  height: number,
  layout: IsoLayout,
): IsoRect => {
  const center = isoProjectWorld(x + width / 2, y + height / 2, layout);
  const scaledWidth = width * layout.scale;
  const scaledHeight = height * layout.scale;
  return {
    left: center.x - scaledWidth / 2,
    top: center.y - scaledHeight / 2,
    width: scaledWidth,
    height: scaledHeight,
  };
};

/** Offset that puts a logical grid centre at the centre of the viewport. */
export const isoCameraOffset = (
  center: IsoGridPoint,
  viewportWidth: number,
  viewportHeight: number,
  scale: number,
  tileSize = TILE_SIZE,
): { offsetX: number; offsetY: number } => ({
  offsetX: viewportWidth / 2 - (center.col - center.row) * tileSize * scale,
  offsetY: viewportHeight / 2 - (center.col + center.row) * (tileSize / 2) * scale,
});

/** Unscaled bounding-box dimensions of an isometric rectangular grid. */
export const isoGridDimensions = (
  cols = BUILDABLE_GRID_COLS,
  rows = BUILDABLE_GRID_ROWS,
  tileSize = TILE_SIZE,
): { width: number; height: number } => ({
  width: (cols + rows) * tileSize,
  height: (cols + rows) * (tileSize / 2),
});
