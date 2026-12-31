import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyEquippedOutfits,
  sanitizeEquippedOutfits,
} from './wardrobe.ts';
import {
  GIRL_WARDROBE_OUTFITS,
  createEmptyGirlEquippedOutfits,
  equipGirlWardrobeItem,
  getGirlWardrobeItem,
  isGirlWardrobeItemOnSale,
  normalizeSavedCapybaraType,
  purchaseGirlWardrobeItem,
  sanitizeGirlEquippedOutfits,
} from './girlWardrobe.ts';

test('sanitizeEquippedOutfits keeps valid catalog ids in their own slots', () => {
  const result = sanitizeEquippedOutfits({
    body: 'overalls',
    neck: 'blue_scarf',
    face: 'sunglasses',
    head: 'straw_hat',
  });
  assert.deepEqual(result, {
    body: 'overalls',
    neck: 'blue_scarf',
    face: 'sunglasses',
    head: 'straw_hat',
  });
});

test('sanitizeEquippedOutfits drops ids in the wrong slot and unknown ids', () => {
  const result = sanitizeEquippedOutfits({
    body: 'straw_hat', // head item claimed as body
    neck: 'not_a_real_item',
    face: 'raincoat', // body item claimed as face
    head: 'crown',
  });
  assert.deepEqual(result, {
    body: null,
    neck: null,
    face: null,
    head: 'crown',
  });
});

test('sanitizeEquippedOutfits tolerates junk payloads', () => {
  const empty = createEmptyEquippedOutfits();
  assert.deepEqual(sanitizeEquippedOutfits(undefined), empty);
  assert.deepEqual(sanitizeEquippedOutfits(null), empty);
  assert.deepEqual(sanitizeEquippedOutfits('straw_hat'), empty);
  assert.deepEqual(sanitizeEquippedOutfits(42), empty);
  assert.deepEqual(sanitizeEquippedOutfits({ body: 7, head: {} }), empty);
});

test('girl wardrobe prices and slots match their category', () => {
  const items = Object.fromEntries(GIRL_WARDROBE_OUTFITS.map((item) => [item.id, item]));
  assert.equal(items.blue_bow.price, 100);
  assert.equal(items.pink_bow.price, 100);
  assert.equal(items.hair_clips.price, 100);
  assert.equal(items.flower_crown.price, 20);
  assert.equal(items.flower_crown.currency, 'gems');
  assert.equal(items.handbag.price, 150);
  assert.equal(items.pink_dress.price, 300);
  assert.equal(items.xmas_dress.price, 300);
  assert.equal(items.xmas_bow_hat.price, 200);
  assert.equal(items.princess_gown.price, 80);
  assert.equal(items.princess_gown.currency, 'gems');
  assert.equal(
    new Set(GIRL_WARDROBE_OUTFITS.map((item) => item.id)).size,
    GIRL_WARDROBE_OUTFITS.length,
  );
  assert.deepEqual(createEmptyGirlEquippedOutfits(), {
    dress: null,
    accessory: null,
    head: null,
  });
});

test('Christmas girl items are sold only from December 1 through January 6', () => {
  const dress = getGirlWardrobeItem('xmas_dress');
  const hat = getGirlWardrobeItem('xmas_bow_hat');
  const regularItem = getGirlWardrobeItem('pink_dress');
  assert.ok(dress && hat && regularItem);
  assert.equal(isGirlWardrobeItemOnSale(dress, new Date(2026, 10, 30)), false);
  assert.equal(isGirlWardrobeItemOnSale(dress, new Date(2026, 11, 1)), true);
  assert.equal(isGirlWardrobeItemOnSale(hat, new Date(2027, 0, 6)), true);
  assert.equal(isGirlWardrobeItemOnSale(hat, new Date(2027, 0, 7)), false);
  assert.equal(isGirlWardrobeItemOnSale(regularItem, new Date(2027, 5, 1)), true);
  assert.equal(purchaseGirlWardrobeItem([], 1000, 0, dress, new Date(2026, 10, 30)).result, 'unavailable');
  assert.equal(
    purchaseGirlWardrobeItem(['xmas_dress'], 0, 0, dress, new Date(2026, 10, 30)).result,
    'owned',
  );
});

test('New Year girl items mirror the boy catalog and sell only during the event', () => {
  const hat = getGirlWardrobeItem('party_hat_blue');
  const glasses = getGirlWardrobeItem('star_glasses');
  const crown = getGirlWardrobeItem('gold_crown_2027');
  assert.ok(hat && glasses && crown);
  assert.equal(hat.slot, 'head');
  assert.equal(hat.price, 250);
  assert.equal(hat.seasonal, 'newyear');
  assert.equal(glasses.slot, 'accessory');
  assert.equal(crown.slot, 'head');
  assert.equal(crown.price, 150);
  assert.equal(crown.currency, 'gems');
  // Manila window: opens Dec 30 8 PM PH (12:00 UTC), closes Jan 3 4 PM PH (16:00 UTC).
  const inEvent = new Date(Date.UTC(2026, 11, 31, 8, 0));
  const beforeLaunch = new Date(Date.UTC(2026, 11, 30, 11, 0));
  const afterEvent = new Date(Date.UTC(2027, 0, 3, 17, 0));
  assert.equal(isGirlWardrobeItemOnSale(hat, inEvent), true);
  assert.equal(isGirlWardrobeItemOnSale(hat, beforeLaunch), false);
  assert.equal(isGirlWardrobeItemOnSale(hat, afterEvent), false);
  assert.equal(purchaseGirlWardrobeItem([], 1000, 0, hat, beforeLaunch).result, 'unavailable');
  assert.equal(purchaseGirlWardrobeItem([], 1000, 0, hat, inEvent).result, 'bought');
  // Tester preview bypass can buy out of season.
  assert.equal(purchaseGirlWardrobeItem([], 1000, 0, hat, beforeLaunch, true).result, 'bought');
});

test('premium girl outfits are priced in gems and spent from the gem balance', () => {
  const gown = getGirlWardrobeItem('princess_gown');
  assert.ok(gown);
  const poor = purchaseGirlWardrobeItem([], 99999, 79, gown, new Date(2027, 5, 1));
  assert.equal(poor.result, 'poor');
  assert.equal(poor.gems, 79);
  const bought = purchaseGirlWardrobeItem([], 99999, 80, gown, new Date(2027, 5, 1));
  assert.equal(bought.result, 'bought');
  assert.equal(bought.gems, 0);
  assert.equal(bought.coins, 99999, 'coins are untouched by gem purchases');
  assert.deepEqual(bought.ownedItems, ['princess_gown']);
});

test('girl outfit state is sanitized and equipped by slot without touching boy data', () => {
  const dress = getGirlWardrobeItem('pink_dress');
  const head = getGirlWardrobeItem('tiara');
  assert.ok(dress && head);
  const clean = sanitizeGirlEquippedOutfits({
    dress: 'pink_dress',
    accessory: 'tiara',
    head: 'tiara',
    unknown: 'handbag',
  });
  assert.deepEqual(clean, { dress: 'pink_dress', accessory: null, head: 'tiara' });
  assert.deepEqual(equipGirlWardrobeItem(['pink_dress', 'princess_gown'], clean, {
    ...dress,
    id: 'princess_gown',
  }), { dress: 'princess_gown', accessory: null, head: 'tiara' });
  assert.equal(normalizeSavedCapybaraType(undefined, false), 'boy');
  assert.equal(normalizeSavedCapybaraType(null, true), null);
  assert.equal(normalizeSavedCapybaraType('girl', true), 'girl');
});
