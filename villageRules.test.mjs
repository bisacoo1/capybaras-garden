import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILDABLE_GRID_COLS,
  BUILDABLE_GRID_ROWS,
  BUILDABLE_GRID_TILES,
  BUILDING_FOOTPRINTS,
  COMMON_BUILDINGS,
  canPlaceBuilding,
  getBuildingCells,
  getBuildingDefinition,
  isoCameraOffset,
  isoCellCorners,
  isoCellFromScreen,
  isoCellPath,
  isoGridDimensions,
  isoProject,
  isoSpriteRect,
  isoUnproject,
  sanitizePlacedBuildings,
} from './villageRules.ts';

const layout = { offsetX: 100, offsetY: 50, scale: 2, tileSize: 24 };

test('the village is a 44x44 buildable grid', () => {
  assert.equal(BUILDABLE_GRID_COLS, 44);
  assert.equal(BUILDABLE_GRID_ROWS, 44);
  assert.equal(BUILDABLE_GRID_TILES, 1936);
});

test('the common blueprint contains every requested footprint group', () => {
  assert.deepEqual(BUILDING_FOOTPRINTS[4], [
    'townHall',
    'armyCamps',
    'eagleArtillery',
    'heroHall',
    'workshop',
  ]);
  assert.deepEqual(BUILDING_FOOTPRINTS[3], [
    'cannon',
    'archerTower',
    'xBow',
    'infernoTower',
    'clanCastle',
    'storage',
    'collector',
    'barracks',
    'laboratory',
  ]);
  assert.deepEqual(BUILDING_FOOTPRINTS[2], [
    'buildersHut',
    'hiddenTesla',
    'giantBomb',
    'airBomb',
    'seekingAirMine',
    'tornadoTrap',
    'heroBanner',
  ]);
  assert.deepEqual(BUILDING_FOOTPRINTS[1], [
    'wall',
    'bomb',
    'springTrap',
    'skeletonTrap',
    'decoration',
  ]);
  assert.equal(COMMON_BUILDINGS.length, 26);
  for (const building of COMMON_BUILDINGS) {
    assert.equal(building.tiles, building.size * building.size);
    assert.equal(building.cols, building.size);
    assert.equal(building.rows, building.size);
  }
});

test('building ids accept blueprint plural aliases', () => {
  assert.equal(getBuildingDefinition('Army Camp')?.id, 'armyCamps');
  assert.equal(getBuildingDefinition('x-bows')?.id, 'xBow');
  assert.equal(getBuildingDefinition('Builder’s Huts')?.id, 'buildersHut');
  assert.equal(getBuildingDefinition('not a building'), undefined);
});

test('footprint cells expand from the top-left anchor in row-major order', () => {
  assert.deepEqual(getBuildingCells({ col: 4, row: 5 }, 2), [
    { col: 4, row: 5 },
    { col: 5, row: 5 },
    { col: 4, row: 6 },
    { col: 5, row: 6 },
  ]);
  assert.equal(getBuildingCells({ col: 41, row: 40 }, 'townHall').length, 16);
  assert.equal(getBuildingCells({ col: 41, row: 40 }, 'townHall').some((cell) => cell.col >= 44 || cell.row >= 44), true);
});

test('building placement checks every footprint cell and all occupied buildings', () => {
  const context = {
    plots: {},
    placedFences: [],
    gardenSoilTiles: [],
    otherBuildings: [],
    blockedCells: [],
    includeFixedScenery: false,
  };
  assert.equal(canPlaceBuilding('townHall', { col: 0, row: 0 }, context), true);
  assert.equal(canPlaceBuilding('townHall', { col: 41, row: 0 }, context), false, 'overflows east edge');
  assert.equal(canPlaceBuilding('townHall', { col: 0, row: 41 }, context), false, 'overflows south edge');
  assert.equal(canPlaceBuilding('wall', { col: 2, row: 2 }, context), true);
  assert.equal(
    canPlaceBuilding('wall', { col: 2, row: 2 }, { ...context, blockedCells: [{ col: 2, row: 2 }] }),
    false,
  );
  assert.equal(
    canPlaceBuilding('wall', { col: 2, row: 2 }, {
      ...context,
      otherBuildings: [{ id: 'b1', kind: 'townHall', col: 0, row: 0 }],
    }),
    false,
    'a wall cannot overlap another building footprint',
  );
});

test('building placement respects the existing expansion unlock gate', () => {
  const context = { includeFixedScenery: false, unlockedCells: [] };
  assert.equal(canPlaceBuilding('wall', { col: 20, row: 20 }, context), false);
  assert.equal(
    canPlaceBuilding('wall', { col: 20, row: 20 }, {
      ...context,
      unlockedCells: [{ col: 20, row: 20 }],
    }),
    true,
  );
});

test('fixed garden paths and plots remain clear during building placement', () => {
  const context = { includeFixedScenery: true };
  assert.equal(canPlaceBuilding('wall', { col: 7, row: 3 }, context), false, 'village path');
  assert.equal(canPlaceBuilding('wall', { col: 5, row: 4 }, context), false, 'garden plot');
});

test('sanitizing saves drops invalid and overlapping buildings', () => {
  const saved = [
    { id: 'a', kind: 'townHall', col: 0, row: 0 },
    { id: 'b', kind: 'wall', col: 1, row: 1 },
    { id: 'c', kind: 'unknown', col: 4, row: 4 },
    { id: 'a', kind: 'wall', col: 8, row: 8 },
  ];
  assert.deepEqual(sanitizePlacedBuildings(saved), [
    { id: 'a', kind: 'townHall', col: 0, row: 0 },
  ]);
});

test('isometric projection forms a diamond and round-trips screen coordinates', () => {
  const topLeft = isoProject(0, 0, layout);
  const topRight = isoProject(1, 0, layout);
  const bottom = isoProject(1, 1, layout);
  const bottomLeft = isoProject(0, 1, layout);
  assert.deepEqual(topLeft, { x: 100, y: 50 });
  assert.deepEqual(topRight, { x: 148, y: 74 });
  assert.deepEqual(bottom, { x: 100, y: 98 });
  assert.deepEqual(bottomLeft, { x: 52, y: 74 });
  assert.deepEqual(isoCellCorners(0, 0, layout), [topLeft, topRight, bottom, bottomLeft]);
  assert.match(isoCellPath(0, 0, layout), / Z$/);

  const center = isoProject(0.5, 0.5, layout);
  const roundTrip = isoUnproject(center, layout);
  assert.ok(Math.abs(roundTrip.col - 0.5) < 1e-9);
  assert.ok(Math.abs(roundTrip.row - 0.5) < 1e-9);
  assert.deepEqual(isoCellFromScreen(center.x, center.y, layout), { col: 0, row: 0 });
});

test('upright sprite rectangles keep their aspect ratio around the projected center', () => {
  const rect = isoSpriteRect(0, 0, 24, 24, layout);
  assert.deepEqual(rect, { left: 76, top: 50, width: 48, height: 48 });
  assert.deepEqual(
    { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
    isoProject(0.5, 0.5, layout),
  );
});

test('isometric grid dimensions and camera offsets describe the whole diamond', () => {
  assert.deepEqual(isoGridDimensions(44, 44, 24), { width: 2112, height: 1056 });
  const offset = isoCameraOffset({ col: 22, row: 22 }, 400, 800, 1);
  assert.deepEqual(offset, { offsetX: 200, offsetY: -128 });
  const center = isoProject(22, 22, { ...offset, scale: 1 });
  assert.deepEqual(center, { x: 200, y: 400 });
});
