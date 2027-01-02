// Pure helpers for the garden ambience layer (GardenAmbience.tsx): which
// part of the world is on screen, and which plots are ripe enough to glint.
// Kept renderer-free and unit-tested like the other *Rules modules.

import {
  GARDEN_COLS,
  GARDEN_ROWS,
  TILE_SIZE,
  type GardenPlot,
} from './gameRules.ts';
import type { Rng } from './engine/math.ts';

export const GARDEN_WORLD_WIDTH = GARDEN_COLS * TILE_SIZE;
export const GARDEN_WORLD_HEIGHT = GARDEN_ROWS * TILE_SIZE;

export type VisibleWorldRect = { minX: number; minY: number; maxX: number; maxY: number };

const clampWorld = (value: number, max: number): number =>
  Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0));

/**
 * The world-space rectangle currently visible through the garden camera
 * (same offset/scale convention as gardenCameraRules), clamped to the
 * playable world so ambient particles only spawn where they can be seen.
 */
export const getVisibleWorldRect = (options: {
  offsetX: number;
  offsetY: number;
  scale: number;
  width: number;
  height: number;
}): VisibleWorldRect => {
  const { offsetX, offsetY, scale, width, height } = options;
  if (!(scale > 0) || !Number.isFinite(scale)) {
    return { minX: 0, minY: 0, maxX: GARDEN_WORLD_WIDTH, maxY: GARDEN_WORLD_HEIGHT };
  }
  const minX = clampWorld(-offsetX / scale, GARDEN_WORLD_WIDTH);
  const minY = clampWorld(-offsetY / scale, GARDEN_WORLD_HEIGHT);
  const maxX = Math.max(minX, clampWorld((width - offsetX) / scale, GARDEN_WORLD_WIDTH));
  const maxY = Math.max(minY, clampWorld((height - offsetY) / scale, GARDEN_WORLD_HEIGHT));
  return { minX, minY, maxX, maxY };
};

export type RipePlotCell = { col: number; row: number; golden: boolean };

/**
 * Plots whose crop is ready to harvest (stage 2), with golden carrots
 * flagged so the ambience can give them a richer glint. Malformed keys are
 * skipped — plot records cross the save/network trust boundary.
 */
export const getRipePlotCells = (
  plots: Readonly<Record<string, GardenPlot | undefined>>,
): RipePlotCell[] => {
  const cells: RipePlotCell[] = [];
  for (const [key, plot] of Object.entries(plots)) {
    if (!plot?.crop || plot.stage !== 2) continue;
    const [colRaw, rowRaw] = key.split(',');
    const col = Number(colRaw);
    const row = Number(rowRaw);
    if (!Number.isInteger(col) || !Number.isInteger(row)) continue;
    cells.push({
      col,
      row,
      golden: plot.crop === 'carrot' && plot.isGolden === true,
    });
  }
  return cells;
};

/** Random ripe cell via the supplied RNG (seeded in game code), or null. */
export const pickRipePlotCell = (
  cells: readonly RipePlotCell[],
  rng: Rng,
): RipePlotCell | null => {
  if (cells.length === 0) return null;
  const index = Math.min(cells.length - 1, Math.floor(rng() * cells.length));
  return cells[index] ?? null;
};
