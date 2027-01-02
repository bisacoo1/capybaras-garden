// Pure simulation for the garden ambience layer (GardenAmbience.tsx):
// pollen, leaves, and ripe-crop glints, all driven by engine particle
// systems. No React Native imports here so the spawn logic is
// unit-testable in Node (gardenAmbienceSim.test.mjs).
//
// Positions are garden world units (24-unit tiles, 576×432 world) inside
// the visible rect the component passes each tick.

import {
  ParticleSystem,
  createRng,
  rngRange,
  type Particle,
  type Rng,
  type Vec2,
} from './engine/index.ts';
import { TILE_SIZE } from './gameRules.ts';
import {
  pickRipePlotCell,
  type RipePlotCell,
  type VisibleWorldRect,
} from './gardenAmbienceRules.ts';

const POLLEN_COLORS = ['#fffbe8', '#ffffff', '#e8f7c9', '#fff3b0'] as const;
const LEAF_COLORS = ['#5da244', '#79c84f', '#8fd16a', '#d9b45b'] as const;
const RIPE_GLINT_COLORS = ['#ffffff', '#ffe98a', '#fff6c9'] as const;
const GOLDEN_GLINT_COLORS = ['#ffd54a', '#ffb74d', '#fff3c4'] as const;

export type AmbienceSnapshot = {
  pollen: readonly Particle[];
  leaves: readonly Particle[];
  glints: readonly Particle[];
};

export type GardenAmbienceSimulation = {
  /** Advance spawns + physics by one fixed step. */
  update: (dt: number, visible: VisibleWorldRect, ripeCells: readonly RipePlotCell[]) => void;
  snapshot: () => AmbienceSnapshot;
};

const burstDirected = (
  system: ParticleSystem,
  at: Vec2,
  velocity: Vec2,
  options: {
    count?: number;
    life: [number, number];
    size: [number, number];
    colors: readonly string[];
    gravity?: number;
    drag?: number;
    spread?: number;
  },
): void => {
  const speed = Math.hypot(velocity.x, velocity.y);
  system.burst(at, {
    count: options.count ?? 1,
    speed: [speed, speed],
    angle: Math.atan2(velocity.y, velocity.x),
    spread: options.spread ?? 0.3,
    life: options.life,
    size: options.size,
    colors: options.colors,
    gravity: options.gravity ?? 0,
    drag: options.drag ?? 0,
  });
};

export const createGardenAmbienceSimulation = (): GardenAmbienceSimulation => {
  const rng: Rng = createRng(2027);
  const pollen = new ParticleSystem({ seed: 21, maxParticles: 120 });
  const leaves = new ParticleSystem({ seed: 22, maxParticles: 40 });
  const glints = new ParticleSystem({ seed: 23, maxParticles: 80 });

  let seeded = false;
  let pollenIn = 0.15;
  let leafIn = 1.2;
  let glintIn = 0.3;

  const spawnPollen = (visible: VisibleWorldRect) => {
    burstDirected(
      pollen,
      {
        x: rngRange(rng, visible.minX, visible.maxX),
        y: rngRange(rng, visible.minY, visible.maxY),
      },
      { x: rngRange(rng, -4, 10), y: rngRange(rng, 1, 5) },
      {
        life: [3.5, 6],
        size: [0.9, 1.9],
        colors: POLLEN_COLORS,
        gravity: 0.6,
        drag: 0.15,
        spread: 0.45,
      },
    );
  };

  const spawnLeaf = (visible: VisibleWorldRect) => {
    burstDirected(
      leaves,
      { x: rngRange(rng, visible.minX, visible.maxX), y: visible.minY - 4 },
      { x: rngRange(rng, -3, 7), y: rngRange(rng, 5, 9) },
      {
        life: [6, 9],
        size: [2, 3.4],
        colors: LEAF_COLORS,
        gravity: 2.2,
        drag: 0.4,
        spread: 0.35,
      },
    );
  };

  const spawnGlint = (ripeCells: readonly RipePlotCell[]) => {
    const cell = pickRipePlotCell(ripeCells, rng);
    if (!cell) return;
    burstDirected(
      glints,
      {
        x: (cell.col + rngRange(rng, 0.25, 0.75)) * TILE_SIZE,
        y: cell.row * TILE_SIZE + rngRange(rng, 1, 9),
      },
      { x: rngRange(rng, -2, 2), y: rngRange(rng, -6, -2) },
      {
        count: cell.golden ? 2 : 1,
        life: [0.7, 1.3],
        size: [1, 2],
        colors: cell.golden ? GOLDEN_GLINT_COLORS : RIPE_GLINT_COLORS,
        gravity: -1,
        drag: 0.8,
        spread: 0.5,
      },
    );
  };

  return {
    update: (dt, visible, ripeCells) => {
      if (!seeded) {
        // Seed a calm field of pollen on the first tick so the garden is
        // alive immediately instead of fading in over several seconds.
        seeded = true;
        for (let i = 0; i < 14; i += 1) spawnPollen(visible);
      }
      pollenIn -= dt;
      if (pollenIn <= 0) {
        spawnPollen(visible);
        pollenIn = rngRange(rng, 0.25, 0.6);
      }
      leafIn -= dt;
      if (leafIn <= 0) {
        spawnLeaf(visible);
        leafIn = rngRange(rng, 2.2, 4);
      }
      glintIn -= dt;
      if (glintIn <= 0) {
        spawnGlint(ripeCells);
        glintIn = rngRange(rng, 0.45, 0.95);
      }
      pollen.update(dt);
      leaves.update(dt);
      glints.update(dt);
    },
    snapshot: () => ({
      pollen: [...pollen.particles],
      leaves: [...leaves.particles],
      glints: [...glints.particles],
    }),
  };
};
