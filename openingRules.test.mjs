import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTRO_SEEN_STORAGE_KEY,
  LOADING_TIPS,
  OPENING_WEIGHTS,
  fitCanvas,
  getLoadingArtKey,
  isValidPersistedSave,
  pickTipIndex,
  runnerFrameAt,
  smoothProgress,
  weightedProgress,
} from './openingRules.ts';

test('loading tips match the spec list', () => {
  assert.deepEqual([...LOADING_TIPS], [
    'Fertilizer makes your crops grow faster.',
    'A sleeping guard dog lets visitors pick your crops!',
    'Better rods catch rarer fish.',
    'Carrots sometimes turn golden.',
    'Visit friends and send them gifts.',
  ]);
});

test('opening weights add up to the whole bar', () => {
  const total =
    OPENING_WEIGHTS.images + OPENING_WEIGHTS.media + OPENING_WEIGHTS.save + OPENING_WEIGHTS.server;
  assert.ok(Math.abs(total - 1) < 1e-9);
});

test('loading art follows the Manila calendar', () => {
  const alwaysFarm = () => 0;
  // Dec 29 23:59 Manila is still winter art.
  assert.equal(getLoadingArtKey(Date.UTC(2026, 11, 29, 15, 59), alwaysFarm), 'winter');
  // Dec 30 00:00 Manila switches to New Year art.
  assert.equal(getLoadingArtKey(Date.UTC(2026, 11, 29, 16, 0), alwaysFarm), 'newyear');
  // Jan 3 23:59 Manila is the last New Year moment.
  assert.equal(getLoadingArtKey(Date.UTC(2027, 0, 3, 15, 59), alwaysFarm), 'newyear');
  // Jan 4 00:00 Manila falls back to the random pair.
  assert.equal(getLoadingArtKey(Date.UTC(2027, 0, 3, 16, 0), alwaysFarm), 'farm');
  // The rest of December is winter, whenever in the day.
  assert.equal(getLoadingArtKey(Date.UTC(2026, 11, 1, 4, 0), alwaysFarm), 'winter');
  assert.equal(getLoadingArtKey(Date.UTC(2026, 11, 15, 12, 0), alwaysFarm), 'winter');
});

test('loading art is farm or fishing at random outside December season', () => {
  const june = Date.UTC(2026, 5, 15, 4, 0); // Jun 15 noon Manila
  assert.equal(getLoadingArtKey(june, () => 0), 'farm');
  assert.equal(getLoadingArtKey(june, () => 0.49), 'farm');
  assert.equal(getLoadingArtKey(june, () => 0.5), 'fishing');
  assert.equal(getLoadingArtKey(june, () => 0.999), 'fishing');
});

test('weighted progress sums the finished chunks and clamps', () => {
  assert.equal(weightedProgress({ images: 0, media: 0, save: 0, server: 0 }), 0);
  assert.equal(weightedProgress({ images: 1, media: 1, save: 1, server: 1 }), 1);
  assert.equal(weightedProgress({ images: 1, media: 0, save: 0, server: 0 }), 0.5);
  assert.equal(weightedProgress({ images: 0.5, media: 1, save: 1, server: 1 }), 0.75);
  assert.equal(weightedProgress({ images: 5, media: 1, save: 1, server: 1 }), 1);
  assert.equal(weightedProgress({ images: -2, media: 0, save: 0, server: 0 }), 0);
});

test('smooth progress eases toward the target and never goes backwards', () => {
  assert.equal(smoothProgress(0, 1, 0), 0);
  let value = 0;
  for (let i = 0; i < 200; i += 1) {
    const next = smoothProgress(value, 1, 50);
    assert.ok(next >= value, 'never backwards');
    assert.ok(next <= 1, 'never past the target');
    value = next;
  }
  assert.equal(value, 1, 'eventually snaps to the target');
  assert.equal(smoothProgress(0.8, 0.5, 1000), 0.8, 'a lower target never pulls it back');
  assert.equal(smoothProgress(0.4, 0.4, 1000), 0.4);
});

test('runner cycles four frames at 8 fps', () => {
  assert.equal(runnerFrameAt(0), 0);
  assert.equal(runnerFrameAt(124), 0);
  assert.equal(runnerFrameAt(125), 1);
  assert.equal(runnerFrameAt(250), 2);
  assert.equal(runnerFrameAt(499), 3);
  assert.equal(runnerFrameAt(500), 0);
  assert.equal(runnerFrameAt(1125), 1);
  assert.equal(runnerFrameAt(-100), 0);
  assert.equal(runnerFrameAt(NaN), 0);
});

test('tips rotate without repeating the current one', () => {
  for (let current = 0; current < LOADING_TIPS.length; current += 1) {
    for (const roll of [0, 0.19, 0.2, 0.39, 0.4, 0.6, 0.8, 0.999]) {
      const next = pickTipIndex(current, () => roll);
      assert.notEqual(next, current);
      assert.ok(next >= 0 && next < LOADING_TIPS.length);
    }
  }
  assert.equal(pickTipIndex(0, () => 0.99, 1), 0);
});

test('persisted save validation accepts fresh installs and real saves only', () => {
  assert.equal(isValidPersistedSave(null), true, 'no save yet is a fresh install, not corruption');
  assert.equal(isValidPersistedSave('{"state":{"coins":10},"version":10}'), true);
  assert.equal(isValidPersistedSave('not json{{'), false);
  assert.equal(isValidPersistedSave(''), false);
  assert.equal(isValidPersistedSave('{}'), false);
  assert.equal(isValidPersistedSave('{"state":[]}'), false);
  assert.equal(isValidPersistedSave('{"state":null}'), false);
  assert.equal(isValidPersistedSave('[1,2]'), false);
  assert.equal(isValidPersistedSave('"hello"'), false);
});

test('canvas fit centers 1920x1080 inside any screen', () => {
  assert.deepEqual(fitCanvas(1920, 1080), {
    scale: 1,
    width: 1920,
    height: 1080,
    offsetX: 0,
    offsetY: 0,
  });
  assert.deepEqual(fitCanvas(3840, 1080), {
    scale: 1,
    width: 1920,
    height: 1080,
    offsetX: 960,
    offsetY: 0,
  });
  assert.deepEqual(fitCanvas(960, 540), {
    scale: 0.5,
    width: 960,
    height: 540,
    offsetX: 0,
    offsetY: 0,
  });
  assert.deepEqual(fitCanvas(1080, 1920), {
    scale: 0.5625,
    width: 1080,
    height: 607.5,
    offsetX: 0,
    offsetY: 656.25,
  });
  assert.equal(INTRO_SEEN_STORAGE_KEY, 'capybaras-garden-intro-seen');
});
