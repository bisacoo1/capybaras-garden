import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyEquippedOutfits,
  sanitizeEquippedOutfits,
} from './wardrobe.ts';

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
