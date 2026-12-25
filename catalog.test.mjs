import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';

// decoration.ts imports PNG assets through require(), so read its spot list from source instead.
const decorationSource = readFileSync(new URL('./decoration.ts', import.meta.url), 'utf8');
const decorSpots = [...decorationSource.matchAll(/\{ category: '(\w+)', label: '[^']*' \}/g)].map(
  (match) => match[1],
);
const decorCatalog = JSON.parse(
  readFileSync(new URL('./assets_new/decoration/decor.json', import.meta.url), 'utf8'),
);

test('decoration catalog has spot categories for every item', () => {
  assert.ok(decorSpots.length >= 7, 'expected the decoration spot list to be readable');
  for (const item of decorCatalog) {
    assert.ok(
      decorSpots.includes(item.category),
      `${item.id} uses category "${item.category}", which is not a decoration spot and would be hidden in the shop`,
    );
  }
});

test('decoration catalog ids are unique and prices are non-negative integers', () => {
  const ids = decorCatalog.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate decoration id');
  for (const item of decorCatalog) {
    assert.ok(Number.isSafeInteger(item.price) && item.price >= 0, `${item.id} has an invalid price`);
  }
});

test('decoration catalog image files exist', () => {
  for (const item of decorCatalog) {
    const path = new URL(`./assets_new/decoration/${item.file}`, import.meta.url);
    assert.ok(existsSync(path), `${item.id} points to missing file ${item.file}`);
  }
});
