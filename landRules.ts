import { GARDEN_SCENERY_CELLS, type GardenCell } from './gameRules.ts';

// Land rules: obstacles the shovel can clear, and parcels the player can buy to expand the farm.
// Cleared or bought cells are stored in `unlockedCells`, which the movement and placement rules in
// gameRules.ts treat as open ground.

const cellsInRect = (colStart: number, colEnd: number, rowStart: number, rowEnd: number) =>
  Array.from({ length: colEnd - colStart + 1 }, (_, c) =>
    Array.from({ length: rowEnd - rowStart + 1 }, (_, r) => ({
      col: colStart + c,
      row: rowStart + r,
    })),
  ).flat();

export type ObstacleId =
  | 'left-tree'
  | 'right-tree'
  | 'well'
  | 'north-fence'
  | 'sunflower-left'
  | 'sunflower-right'
  | 'daisy-left'
  | 'daisy-right';

export const OBSTACLES: readonly { id: ObstacleId; label: string; cells: readonly GardenCell[] }[] = [
  { id: 'left-tree', label: 'Apple tree', cells: cellsInRect(0, 2, 0, 3) },
  {
    id: 'right-tree',
    label: 'Apple tree',
    cells: [...cellsInRect(13, 15, 1, 3), { col: 13, row: 4 }, { col: 14, row: 4 }],
  },
  { id: 'well', label: 'Well', cells: cellsInRect(5, 7, 0, 2) },
  { id: 'north-fence', label: 'Fence', cells: cellsInRect(8, 10, 2, 2) },
  { id: 'sunflower-left', label: 'Sunflower', cells: [{ col: 4, row: 3 }] },
  { id: 'daisy-left', label: 'Daisy', cells: [{ col: 4, row: 6 }] },
  { id: 'sunflower-right', label: 'Sunflower', cells: [{ col: 9, row: 7 }] },
  { id: 'daisy-right', label: 'Daisy', cells: [{ col: 9, row: 8 }] },
];

export type LandParcelId = 'pond-side' | 'west-lawn' | 'south-meadow' | 'east-meadow';

export const LAND_PARCELS: readonly {
  id: LandParcelId;
  label: string;
  cells: readonly GardenCell[];
  price: number;
}[] = [
  { id: 'pond-side', label: 'Pond side', cells: [{ col: 4, row: 3 }], price: 100 },
  { id: 'west-lawn', label: 'West lawn', cells: [{ col: 4, row: 6 }], price: 100 },
  {
    id: 'south-meadow',
    label: 'South meadow',
    cells: [
      { col: 9, row: 7 },
      { col: 9, row: 8 },
    ],
    price: 150,
  },
  {
    id: 'east-meadow',
    label: 'East meadow',
    cells: [
      { col: 12, row: 7 },
      { col: 13, row: 7 },
    ],
    price: 150,
  },
];

const sameCell = (a: GardenCell, b: GardenCell) => a.col === b.col && a.row === b.row;

const withCells = (existing: readonly GardenCell[], added: readonly GardenCell[]) => {
  const next = [...existing];
  for (const cell of added) {
    if (!next.some((item) => sameCell(item, cell))) next.push(cell);
  }
  return next;
};

// Every scenery cell that is not part of an obstacle footprint is available for expansion.
// The land parcels above only use cells from this set so expansion never opens a blocked cell.
export const isUnlockableScenery = (cell: GardenCell) =>
  GARDEN_SCENERY_CELLS.some((item) => sameCell(item, cell)) &&
  !OBSTACLES.some((obstacle) => obstacle.cells.some((item) => sameCell(item, cell)));

export const getObstacleAt = (cell: GardenCell, removedObstacles: readonly string[] = []) =>
  OBSTACLES.find(
    (obstacle) =>
      !removedObstacles.includes(obstacle.id) &&
      obstacle.cells.some((item) => sameCell(item, cell)),
  ) ?? null;

export type ShovelResult =
  | { result: 'removed'; removedObstacles: string[]; unlockedCells: GardenCell[]; label: string }
  | { result: 'none' };

// Removing an obstacle is free. The cleared cells become open ground, so the player can then buy
// soil for them.
export const removeObstacleAt = (
  cell: GardenCell,
  removedObstacles: readonly string[] = [],
  unlockedCells: readonly GardenCell[] = [],
): ShovelResult => {
  const obstacle = getObstacleAt(cell, removedObstacles);
  if (!obstacle) return { result: 'none' };
  return {
    result: 'removed',
    removedObstacles: [...removedObstacles, obstacle.id],
    unlockedCells: withCells(unlockedCells, obstacle.cells),
    label: obstacle.label,
  };
};

export type LandPurchaseResult =
  | { result: 'bought'; coins: number; expandedParcels: string[]; unlockedCells: GardenCell[] }
  | { result: 'owned' | 'poor' | 'missing' };

export const buyLandParcel = (
  id: string,
  coins: number,
  expandedParcels: readonly string[] = [],
  unlockedCells: readonly GardenCell[] = [],
): LandPurchaseResult => {
  const parcel = LAND_PARCELS.find((item) => item.id === id);
  if (!parcel) return { result: 'missing' };
  if (expandedParcels.includes(parcel.id)) return { result: 'owned' };
  if (coins < parcel.price) return { result: 'poor' };
  return {
    result: 'bought',
    coins: coins - parcel.price,
    expandedParcels: [...expandedParcels, parcel.id],
    unlockedCells: withCells(unlockedCells, parcel.cells),
  };
};
