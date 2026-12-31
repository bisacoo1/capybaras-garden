import { getManilaParts } from './seasonalTheme';

// Pure logic for the opening sequence (native splash -> B-rad intro ->
// loading screen -> title). Kept free of React Native imports so the Node
// tests can exercise it directly.

export const LOADING_TIPS = [
  'Fertilizer makes your crops grow faster.',
  'A sleeping guard dog lets visitors pick your crops!',
  'Better rods catch rarer fish.',
  'Carrots sometimes turn golden.',
  'Visit friends and send them gifts.',
] as const;

export const OPENING_WEIGHTS = {
  images: 0.5,
  media: 0.2, // sounds + fonts
  save: 0.15,
  server: 0.15, // session + server time + maintenance flag
} as const;

export type LoadingArtKey = 'farm' | 'fishing' | 'winter' | 'newyear';

// The loading art follows the Philippine (Manila) calendar: the New Year art
// runs Dec 30-Jan 3, winter art for the rest of December, and farm/fishing
// at random otherwise.
export function getLoadingArtKey(
  input: Date | number = new Date(),
  random: () => number = Math.random,
): LoadingArtKey {
  const { month, day } = getManilaParts(input);
  if ((month === 12 && day >= 30) || (month === 1 && day <= 3)) return 'newyear';
  if (month === 12) return 'winter';
  return random() < 0.5 ? 'farm' : 'fishing';
}

const clamp01 = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

export type OpeningChunkFractions = {
  images: number; // 0..1 finished
  media: number; // 0..1 finished (sounds + fonts)
  save: number; // 0..1 finished
  server: number; // 0..1 finished
};

// The bar's target progress: each chunk contributes its weight times the
// fraction of that chunk that has finished.
export function weightedProgress(parts: OpeningChunkFractions): number {
  return clamp01(
    OPENING_WEIGHTS.images * clamp01(parts.images) +
      OPENING_WEIGHTS.media * clamp01(parts.media) +
      OPENING_WEIGHTS.save * clamp01(parts.save) +
      OPENING_WEIGHTS.server * clamp01(parts.server),
  );
}

// Moves the displayed progress smoothly toward the target. The exponential
// approach means it eases out near the target, and it can never move
// backwards or past the target even if the target is reported late.
export function smoothProgress(
  current: number,
  target: number,
  dtMs: number,
  ratePerSecond = 3.5,
): number {
  const from = clamp01(current);
  const to = clamp01(target);
  if (to <= from) return from;
  if (!(dtMs > 0)) return from;
  const blend = 1 - Math.exp(-ratePerSecond * (dtMs / 1000));
  const next = from + (to - from) * blend;
  return to - next < 0.0005 ? to : next;
}

// Runner walk cycle: frames 1..4 at 8 fps.
export function runnerFrameAt(elapsedMs: number, fps = 8): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return Math.floor((elapsedMs / 1000) * fps) % 4;
}

// A new tip index that never repeats the tip already on screen.
export function pickTipIndex(
  current: number,
  random: () => number = Math.random,
  count: number = LOADING_TIPS.length,
): number {
  if (count <= 1) return 0;
  let next = Math.floor(random() * count);
  if (!Number.isFinite(next) || next < 0) next = 0;
  if (next >= count) next = count - 1;
  if (next === current) next = (current + 1) % count;
  return next;
}

// Validates the raw zustand-persist payload without touching it. A missing
// save (fresh install) is fine; anything present must parse to an object
// holding a `state` object. Corrupt data must be reported, never replaced.
export function isValidPersistedSave(raw: string | null): boolean {
  if (raw === null) return true;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const state = (parsed as { state?: unknown }).state;
    return Boolean(state) && typeof state === 'object' && !Array.isArray(state);
  } catch {
    return false;
  }
}

export const OPENING_CANVAS = { width: 1920, height: 1080 } as const;

export type CanvasFit = {
  scale: number;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
};

// Fits the 1920x1080 canvas inside any screen (letterboxed, centered). The
// caller fills the leftover bands with the same art scaled to cover.
export function fitCanvas(screenWidth: number, screenHeight: number): CanvasFit {
  const safeWidth = Math.max(1, screenWidth);
  const safeHeight = Math.max(1, screenHeight);
  const scale = Math.min(safeWidth / OPENING_CANVAS.width, safeHeight / OPENING_CANVAS.height);
  const width = OPENING_CANVAS.width * scale;
  const height = OPENING_CANVAS.height * scale;
  return {
    scale,
    width,
    height,
    offsetX: (safeWidth - width) / 2,
    offsetY: (safeHeight - height) / 2,
  };
}

// Set once the intro has played through on this device. Until then every
// launch is treated as the very first one (the intro cannot be skipped).
export const INTRO_SEEN_STORAGE_KEY = 'capybaras-garden-intro-seen';
