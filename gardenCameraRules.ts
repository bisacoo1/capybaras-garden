import {
  GARDEN_CORE_COLS,
  GARDEN_CORE_ROWS,
  GARDEN_COLS,
  GARDEN_ROWS,
  TILE_SIZE,
  type GardenCell,
  type PlayerPosition,
} from './gameRules.ts';

export const MAX_GARDEN_SCALE = 192 / 40;

export type GardenCameraCenter = { col: number; row: number };
export type GardenCameraLayout = {
  scale: number;
  tilePixels: number;
  offsetX: number;
  offsetY: number;
  camera: GardenCameraCenter;
};

export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export const clampCameraAxis = (value: number, visibleTiles: number, worldTiles: number) => {
  if (!Number.isFinite(value)) return worldTiles / 2;
  if (visibleTiles >= worldTiles) return worldTiles / 2;
  return clamp(value, visibleTiles / 2, worldTiles - visibleTiles / 2);
};

// Keep the old garden's on-screen sprite scale. The larger world is viewed through
// a camera instead of being shrunk to fit the same viewport.
export const getGardenScale = (width: number, height: number, pixelRatio = 1) => {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const safePixelRatio = pixelRatio > 0 && Number.isFinite(pixelRatio) ? pixelRatio : 1;
  const rawScale = Math.min(
    safeWidth / (GARDEN_CORE_COLS * TILE_SIZE),
    safeHeight / (GARDEN_CORE_ROWS * TILE_SIZE),
    MAX_GARDEN_SCALE,
  );
  return Math.max(1, Math.floor(TILE_SIZE * rawScale * safePixelRatio)) /
    (TILE_SIZE * safePixelRatio);
};

export const clampGardenCamera = (
  center: GardenCameraCenter,
  viewportWidth: number,
  viewportHeight: number,
  scale: number,
): GardenCameraCenter => {
  const safeScale = scale > 0 && Number.isFinite(scale) ? scale : 1;
  return {
    col: clampCameraAxis(center.col, viewportWidth / (TILE_SIZE * safeScale), GARDEN_COLS),
    row: clampCameraAxis(center.row, viewportHeight / (TILE_SIZE * safeScale), GARDEN_ROWS),
  };
};

// Include the grass just outside the playable world when a wide or tall
// viewport exposes it. This keeps the background seamless without changing
// the world bounds or shrinking/enlarging the existing sprites.
export const getVisibleTileRange = (
  offset: number,
  viewportSize: number,
  tilePixels: number,
): { first: number; last: number } => ({
  first: Math.floor(-offset / tilePixels) - 1,
  last: Math.ceil((viewportSize - offset) / tilePixels) + 1,
});

export const getGardenCameraLayout = (
  center: GardenCameraCenter,
  viewportWidth: number,
  viewportHeight: number,
  scale: number,
): GardenCameraLayout => {
  const bounded = clampGardenCamera(center, viewportWidth, viewportHeight, scale);
  return {
    scale,
    tilePixels: TILE_SIZE * scale,
    offsetX: viewportWidth / 2 - bounded.col * TILE_SIZE * scale,
    offsetY: viewportHeight / 2 - bounded.row * TILE_SIZE * scale,
    camera: bounded,
  };
};

export const getGardenCellAtScreen = (
  screenX: number,
  screenY: number,
  layout: Pick<GardenCameraLayout, 'offsetX' | 'offsetY' | 'scale'>,
): GardenCell | null => {
  if (layout.scale <= 0 || !Number.isFinite(layout.scale)) return null;
  const worldX = (screenX - layout.offsetX) / layout.scale;
  const worldY = (screenY - layout.offsetY) / layout.scale;
  if (
    worldX < 0 ||
    worldX >= GARDEN_COLS * TILE_SIZE ||
    worldY < 0 ||
    worldY >= GARDEN_ROWS * TILE_SIZE
  ) {
    return null;
  }
  return {
    col: Math.floor(worldX / TILE_SIZE),
    row: Math.floor(worldY / TILE_SIZE),
  };
};

export const getPlayerCameraCenter = (player: PlayerPosition): GardenCameraCenter => ({
  col: player.col + 0.75,
  row: player.row + 0.75,
});

export const getInitialGardenCamera = (player: PlayerPosition | null): GardenCameraCenter =>
  player
    ? getPlayerCameraCenter(player)
    : { col: GARDEN_CORE_COLS / 2, row: GARDEN_CORE_ROWS / 2 };
