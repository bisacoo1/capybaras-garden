// Pure math helpers for the garden engine. No React Native imports in this
// module (or any engine core file) so the whole core runs — and is tested —
// under plain Node, same as gameRules.ts / gardenCameraRules.ts.

export type Vec2 = { x: number; y: number };

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Frame-rate independent smoothing: damp(0, 10, dt) moves toward 10 by a
 * fraction that depends on elapsed time, not on how often update() ran.
 * `lambda` is roughly "how snappy" the approach is (2 = lazy, 10 = stiff).
 */
export const damp = (a: number, b: number, lambda: number, dt: number): number =>
  lerp(a, b, 1 - Math.exp(-lambda * Math.max(0, dt)));

export const vec = (x = 0, y = 0): Vec2 => ({ x, y });

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });

export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });

export const scaleVec = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });

export const length = (a: Vec2): number => Math.hypot(a.x, a.y);

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Returns {0,0} for a zero vector instead of NaNs. */
export const normalize = (a: Vec2): Vec2 => {
  const len = length(a);
  return len > 0 ? { x: a.x / len, y: a.y / len } : { x: 0, y: 0 };
};

/** Move `from` toward `to` by at most `maxDelta`. Never overshoots. */
export const moveToward = (from: Vec2, to: Vec2, maxDelta: number): Vec2 => {
  const delta = sub(to, from);
  const dist = length(delta);
  if (dist <= maxDelta || dist === 0) return { ...to };
  return add(from, scaleVec(delta, maxDelta / dist));
};

/**
 * Deterministic RNG (mulberry32). Gameplay that must be reproducible — daily
 * spawns, wander targets — should seed this instead of calling Math.random,
 * so bugs can be replayed from a seed.
 */
export type Rng = () => number;

export const createRng = (seed: number): Rng => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const rngRange = (rng: Rng, min: number, max: number): number =>
  min + rng() * (max - min);

export const rngInt = (rng: Rng, minInclusive: number, maxInclusive: number): number =>
  Math.floor(rngRange(rng, minInclusive, maxInclusive + 1));
