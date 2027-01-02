import test from 'node:test';
import assert from 'node:assert/strict';
import { getHeroFrame, HERO_ANIMATION_FRAME_MS } from './heroRules.ts';

test('hero walk cycles by direction and keeps side movement facing left', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((frame) => getHeroFrame('walk', frame, 'left')),
    ['walk_1', 'walk_2', 'walk_3', 'walk_4', 'walk_1'],
  );
  assert.equal(getHeroFrame('walk', 0, 'right'), 'walk_1');
  assert.equal(getHeroFrame('walk', 0, 'up'), 'back_1');
  assert.equal(getHeroFrame('walk', 0, 'down'), 'front_1');
});

test('hero one-shot power animation holds its last frame', () => {
  assert.equal(getHeroFrame('power', 0), 'power_1');
  assert.equal(getHeroFrame('power', 3), 'power_4');
  assert.equal(getHeroFrame('power', 20), 'power_4');
  assert.equal(HERO_ANIMATION_FRAME_MS.powerHold, 400);
});

test('hero animation frame timings match the art direction', () => {
  assert.deepEqual(HERO_ANIMATION_FRAME_MS, {
    walk: 150, eat: 250, happy: 250, bath: 400, sleep: 700, power: 130, powerHold: 400,
  });
  assert.equal(getHeroFrame('idle', 0), 'sitting');
  assert.equal(getHeroFrame('fishing-happy', 0), 'fishing_happy');
});
