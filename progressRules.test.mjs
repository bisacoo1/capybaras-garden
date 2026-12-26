import assert from 'node:assert/strict';
import test from 'node:test';
import { getPlantingBlockReason, mergeSavedPlots, createEmptyPlots } from './gameRules.ts';
import {
  HOLIDAY_DECORATION_IDS,
  isHolidayDecoration,
  isHolidayDecorationOnSale,
  purchaseDecorationItem,
} from './decorationRules.ts';

const seeds = { carrot: 2, daisy: 2, strawberry: 2, sunflower: 2 };
const noSeeds = { carrot: 0, daisy: 0, strawberry: 0, sunflower: 0 };

test('planting is blocked by level before seed count', () => {
  assert.equal(getPlantingBlockReason('sunflower', 2, noSeeds), 'locked');
  assert.equal(getPlantingBlockReason('sunflower', 2, seeds), 'locked');
  assert.equal(getPlantingBlockReason('daisy', 1, seeds), 'locked');
});

test('planting reports missing seeds only for unlocked crops', () => {
  assert.equal(getPlantingBlockReason('carrot', 1, noSeeds), 'no-seeds');
  assert.equal(getPlantingBlockReason('sunflower', 3, noSeeds), 'no-seeds');
});

test('planting is allowed once the level and seeds are both there', () => {
  assert.equal(getPlantingBlockReason('sunflower', 3, seeds), null);
  assert.equal(getPlantingBlockReason('carrot', 1, seeds), null);
});

test('merging saved plots drops plot keys the save does not contain', () => {
  const current = createEmptyPlots();
  current['9,4'] = { crop: 'carrot', stage: 1, wateredUntil: 5, fertilizer: null, growthDuration: null };
  const saved = { '5,4': { crop: 'daisy', stage: 0, wateredUntil: null, fertilizer: null, growthDuration: null } };
  const merged = mergeSavedPlots(current, saved);
  assert.equal(merged['9,4'], undefined, 'stale plot from the other account must not survive');
  assert.equal(merged['5,4'].crop, 'daisy');
});

test('merging with no saved plots falls back to the default garden plots', () => {
  // Regression: returning {} left every plot unplantable for saves missing the plots key.
  assert.deepEqual(mergeSavedPlots(createEmptyPlots(), undefined), createEmptyPlots());
});

test('holiday decorations are on sale only during the Christmas season', () => {
  assert.ok(HOLIDAY_DECORATION_IDS.includes('christmas_tree'));
  assert.equal(isHolidayDecoration('christmas_tree'), true);
  assert.equal(isHolidayDecoration('oak'), false);
  assert.equal(isHolidayDecorationOnSale('wreath', new Date(2026, 11, 25)), true);
  assert.equal(isHolidayDecorationOnSale('wreath', new Date(2027, 0, 3)), true);
  assert.equal(isHolidayDecorationOnSale('wreath', new Date(2026, 6, 4)), false);
  assert.equal(isHolidayDecorationOnSale('pink_flowers', new Date(2026, 6, 4)), true);
});

test('owned holiday decorations can still be placed off-season by id', () => {
  const offSeason = new Date(2026, 6, 4);
  assert.equal(isHolidayDecorationOnSale('stocking', offSeason), false);
  const repeat = purchaseDecorationItem(['stocking'], 0, { id: 'stocking', price: 150 });
  assert.equal(repeat.result, 'owned');
});

test('purchase rules still charge once and block repeat buys', () => {
  const first = purchaseDecorationItem([], 300, { id: 'wreath', price: 250 });
  assert.equal(first.result, 'bought');
  assert.equal(first.coins, 50);
  assert.equal(purchaseDecorationItem(first.ownedItems, first.coins, { id: 'wreath', price: 250 }).result, 'owned');
});

test('every holiday decoration id exists in the decoration catalog', async () => {
  const { readFileSync } = await import('node:fs');
  const catalog = JSON.parse(readFileSync(new URL('./assets_new/decoration/decor.json', import.meta.url), 'utf8'));
  const ids = new Set(catalog.map((item) => item.id));
  for (const id of HOLIDAY_DECORATION_IDS) assert.ok(ids.has(id), `${id} missing from decor.json`);
});
