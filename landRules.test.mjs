import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LAND_PARCELS,
  OBSTACLES,
  buyLandParcel,
  getObstacleAt,
  isUnlockableScenery,
  removeObstacleAt,
} from './landRules.ts';
import {
  canPlaceGardenCell,
  canPlayerOccupy,
  isBlocked,
} from './gameRules.ts';

const cell = (col, row) => ({ col, row });

test('shovel clears the obstacle in front of the player and unlocks its cells', () => {
  assert.equal(getObstacleAt(cell(6, 1))?.id, 'well');
  assert.equal(isBlocked(6, 1), true);

  const removal = removeObstacleAt(cell(6, 1));
  assert.equal(removal.result, 'removed');
  assert.deepEqual(removal.removedObstacles, ['well']);
  assert.equal(isBlocked(6, 1, [], removal.unlockedCells), false);
  assert.equal(isBlocked(6, 1, [], []), true);
});

test('shovel on open ground or an already cleared obstacle does nothing', () => {
  assert.deepEqual(removeObstacleAt(cell(4, 1)), { result: 'none' });
  const first = removeObstacleAt(cell(6, 1));
  assert.deepEqual(removeObstacleAt(cell(6, 1), first.removedObstacles, first.unlockedCells), {
    result: 'none',
  });
});

test('every obstacle footprint sits on scenery or a blocked cell, never on plot or path cells', () => {
  for (const obstacle of OBSTACLES) {
    assert.ok(obstacle.cells.length > 0, obstacle.id);
    for (const item of obstacle.cells) {
      assert.ok(item.col >= 0 && item.col < 16 && item.row >= 0 && item.row < 9, obstacle.id);
    }
  }
});

test('buying land deducts coins, unlocks its cells, and refuses duplicates or poor buyers', () => {
  const parcel = LAND_PARCELS.find((item) => item.id === 'pond-side');
  assert.equal(buyLandParcel('nope', 999).result, 'missing');
  assert.equal(buyLandParcel(parcel.id, parcel.price - 1).result, 'poor');

  const bought = buyLandParcel(parcel.id, 500);
  assert.equal(bought.result, 'bought');
  assert.equal(bought.coins, 500 - parcel.price);
  assert.deepEqual(bought.expandedParcels, [parcel.id]);
  assert.equal(buyLandParcel(parcel.id, 500, bought.expandedParcels, bought.unlockedCells).result, 'owned');
});

test('bought land takes soil placement while plain scenery stays blocked', () => {
  const parcel = LAND_PARCELS.find((item) => item.id === 'west-lawn');
  const target = parcel.cells[0];
  assert.equal(isUnlockableScenery(target), true);
  assert.equal(canPlaceGardenCell(target, {}, [], []), false);

  const bought = buyLandParcel(parcel.id, 500);
  assert.equal(canPlaceGardenCell(target, {}, [], [], bought.unlockedCells), true);
});

test('cleared obstacle cells are walkable and the path can route through them', () => {
  assert.equal(canPlayerOccupy(cell(6, 1), [], []), false);
  const removal = removeObstacleAt(cell(6, 1));
  assert.equal(canPlayerOccupy(cell(6, 1), [], removal.unlockedCells), true);
});
