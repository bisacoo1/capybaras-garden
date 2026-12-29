import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampCameraAxis,
  getGardenCameraLayout,
  getGardenScale,
  getInitialGardenCamera,
  getPlayerCameraCenter,
} from './gardenCameraRules.ts';

test('camera scale preserves the original garden sprite size', () => {
  assert.equal(getGardenScale(390, 844, 1), 1);
  assert.equal(getGardenScale(390, 844, 2), 1);
  assert.ok(getGardenScale(844, 390, 1) > 1);
  assert.ok(getGardenScale(1920, 1080, 1) <= 4.8);
});

test('camera follows the player center and starts at the original garden core', () => {
  assert.deepEqual(getInitialGardenCamera(null), { col: 8, row: 4.5 });
  assert.deepEqual(getPlayerCameraCenter({ col: 20.25, row: 12.25 }), {
    col: 21,
    row: 13,
  });
});

test('camera clamps each axis without showing beyond the 24x18 world', () => {
  assert.equal(clampCameraAxis(-10, 10, 24), 5);
  assert.equal(clampCameraAxis(100, 10, 24), 19);
  assert.equal(clampCameraAxis(100, 30, 24), 12);

  const layout = getGardenCameraLayout({ col: 23, row: 17 }, 390, 390, 1);
  assert.ok(Math.abs(layout.camera.col - 15.875) < 1e-9);
  assert.ok(Math.abs(layout.camera.row - 9.875) < 1e-9);
  assert.ok(Math.abs(layout.offsetX + layout.tilePixels * 24 - 390) < 1e-9);
  assert.ok(Math.abs(layout.offsetY + layout.tilePixels * 18 - 390) < 1e-9);
});

test('a viewport larger than the world centers the complete garden', () => {
  const layout = getGardenCameraLayout({ col: 0, row: 0 }, 800, 800, 1);
  assert.deepEqual(layout.camera, { col: 12, row: 9 });
  assert.equal(layout.offsetX, 112);
  assert.equal(layout.offsetY, 184);
});
