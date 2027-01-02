import assert from 'node:assert/strict';
import test from 'node:test';
import { createGardenAmbienceSimulation } from './gardenAmbienceSim.ts';

const VISIBLE = { minX: 0, minY: 0, maxX: 576, maxY: 432 };
const DT = 1 / 60;

const runTicks = (sim, ticks, ripe = []) => {
  for (let i = 0; i < ticks; i += 1) sim.update(DT, VISIBLE, ripe);
};

test('pollen is seeded on the first tick and keeps drifting', () => {
  const sim = createGardenAmbienceSimulation();
  runTicks(sim, 30);
  const snap = sim.snapshot();
  assert.ok(snap.pollen.length > 0, 'pollen seeded');
  for (const p of snap.pollen) {
    assert.ok(p.position.x >= 0 && p.position.x <= 576, 'pollen inside the world width');
    assert.ok(p.position.y >= 0 && p.position.y <= 432, 'pollen inside the world height');
  }
});

test('leaves spawn from the top edge over time and counts stay capped', () => {
  const sim = createGardenAmbienceSimulation();
  runTicks(sim, 600); // 10 simulated seconds
  const snap = sim.snapshot();
  assert.ok(snap.leaves.length > 0, 'leaves have spawned');
  assert.ok(snap.pollen.length <= 120, 'pollen stays capped');
  assert.ok(snap.leaves.length <= 40, 'leaves stay capped');
});

test('ripe plots glint over time (including golden bursts)', () => {
  const sim = createGardenAmbienceSimulation();
  const ripe = [{ col: 2, row: 3, golden: true }];
  let sawGlint = false;
  for (let i = 0; i < 600; i += 1) {
    sim.update(DT, VISIBLE, ripe);
    if (sim.snapshot().glints.length > 0) sawGlint = true;
  }
  assert.ok(sawGlint, 'glints appear over ripe plots');
});

test('no ripe plots means no glints', () => {
  const sim = createGardenAmbienceSimulation();
  runTicks(sim, 300, []);
  assert.equal(sim.snapshot().glints.length, 0);
});
