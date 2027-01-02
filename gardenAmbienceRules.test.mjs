import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getRipePlotCells,
  getVisibleWorldRect,
  pickRipePlotCell,
} from './gardenAmbienceRules.ts';

// World is 24x18 tiles at 24 units: 576 x 432.
test('visible rect converts camera offset/scale into world units', () => {
  assert.deepEqual(
    getVisibleWorldRect({ offsetX: -240, offsetY: -120, scale: 2, width: 800, height: 400 }),
    { minX: 120, minY: 60, maxX: 520, maxY: 260 },
  );
});

test('visible rect clamps to the world and falls back on a bad scale', () => {
  // Panned past the far corner: never spawns particles off-world.
  assert.deepEqual(
    getVisibleWorldRect({ offsetX: -5000, offsetY: -5000, scale: 1, width: 800, height: 600 }),
    { minX: 576, minY: 432, maxX: 576, maxY: 432 },
  );
  // Panned past the near corner.
  const near = getVisibleWorldRect({ offsetX: 300, offsetY: 300, scale: 1, width: 800, height: 600 });
  assert.equal(near.minX, 0);
  assert.equal(near.minY, 0);

  assert.deepEqual(
    getVisibleWorldRect({ offsetX: 0, offsetY: 0, scale: 0, width: 800, height: 400 }),
    { minX: 0, minY: 0, maxX: 576, maxY: 432 },
  );
});

test('ripe cells include stage-2 crops, flag golden carrots, skip the rest', () => {
  const plots = {
    '1,2': { crop: 'carrot', stage: 2, wateredUntil: null, isGolden: true },
    '3,4': { crop: 'pumpkin', stage: 2, wateredUntil: null },
    '5,6': { crop: 'corn', stage: 1, wateredUntil: null },
    '7,8': { crop: null, stage: 2, wateredUntil: null },
    '9,10': { crop: 'carrot', stage: 2, wateredUntil: null },
    'bad-key': { crop: 'daisy', stage: 2, wateredUntil: null },
    '11,12': undefined,
  };
  assert.deepEqual(getRipePlotCells(plots), [
    { col: 1, row: 2, golden: true },
    { col: 3, row: 4, golden: false },
    { col: 9, row: 10, golden: false },
  ]);
});

test('picking a ripe cell honors the rng and handles empty gardens', () => {
  const cells = [
    { col: 1, row: 2, golden: false },
    { col: 3, row: 4, golden: false },
  ];
  assert.deepEqual(pickRipePlotCell(cells, () => 0), cells[0]);
  assert.deepEqual(pickRipePlotCell(cells, () => 0.99), cells[1]);
  assert.deepEqual(pickRipePlotCell(cells, () => 1), cells[1]); // clamped, never out of range
  assert.equal(pickRipePlotCell([], () => 0.5), null);
});
