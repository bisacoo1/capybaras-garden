import test from 'node:test';
import assert from 'node:assert/strict';
import { getHeroDrawGemCost, HERO_DROP_RATES } from './heroDrawRules.ts';

test('hero draw drop rates total 100 percent with each listed probability', () => {
  assert.deepEqual(HERO_DROP_RATES.map(({ rate }) => rate), [0.1, 0.1, 25.46, 22.4, 20.37, 15.27, 8.15, 8.15]);
  assert.ok(Math.abs(HERO_DROP_RATES.reduce((sum, reward) => sum + reward.rate, 0) - 100) < 1e-9);
});

test('ticket balances are consumed before gems and only a paid single draw gets the daily discount', () => {
  assert.equal(getHeroDrawGemCost(1, 0, true), 75);
  assert.equal(getHeroDrawGemCost(1, 0, false), 150);
  assert.equal(getHeroDrawGemCost(1, 1, true), 0);
  assert.equal(getHeroDrawGemCost(10, 4, true), 810);
  assert.equal(getHeroDrawGemCost(10, 10, true), 0);
  assert.equal(getHeroDrawGemCost(10, 0, true), 1350);
});
