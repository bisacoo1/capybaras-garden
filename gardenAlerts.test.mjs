import assert from 'node:assert/strict';
import test from 'node:test';
import { planGardenAlerts, CAPPY_HUNGRY_THRESHOLD, MAX_GARDEN_ALERTS } from './gardenAlertRules.ts';
import { PET_CARE_HOUR_MS, createPetCareState } from './gameRules.ts';

const emptyPlot = { crop: null, stage: 0, wateredUntil: null, fertilizer: null, growthDuration: null };
const care = (hunger, updatedAt) => ({ hunger, cleanliness: 100, energy: 100, mood: 100, updatedAt });
const NOW = 1_800_000_000_000;

test('a watered stage-1 plot schedules a ripe alert at its finish time', () => {
  const plots = { '5,4': { ...emptyPlot, crop: 'carrot', stage: 1, wateredUntil: NOW + 60_000 } };
  const alerts = planGardenAlerts({ plots, petCare: createPetCareState(NOW), now: NOW });
  const ripe = alerts.find((alert) => alert.title === 'Your garden is ready');
  assert.equal(ripe.at, NOW + 60_000);
  assert.match(ripe.body, /Carrot is ripe/);
});

test('plots that are not watered, not stage 1, or already finished get no ripe alert', () => {
  const plots = {
    '5,4': { ...emptyPlot, crop: 'carrot', stage: 0, wateredUntil: NOW + 60_000 },
    '6,4': { ...emptyPlot, crop: 'daisy', stage: 1, wateredUntil: null },
    '7,4': { ...emptyPlot, crop: 'daisy', stage: 2, wateredUntil: null },
    '8,4': { ...emptyPlot, crop: 'daisy', stage: 1, wateredUntil: NOW - 1 },
  };
  const alerts = planGardenAlerts({ plots, petCare: createPetCareState(NOW), now: NOW });
  assert.equal(alerts.filter((alert) => alert.title === 'Your garden is ready').length, 0);
});

test('hunger alert fires on the first whole hour where hunger drops below the threshold', () => {
  // 100 hunger, -4 per hour: 28 after 18 hours, 32 after 17 hours.
  const petCare = care(100, NOW);
  const [alert] = planGardenAlerts({ plots: {}, petCare, now: NOW });
  assert.equal(alert.at, NOW + 18 * PET_CARE_HOUR_MS);
  assert.equal(alert.title, 'Cappy is hungry');
});

test('hunger crossing is measured from the last decayed update, not from now', () => {
  const petCare = care(60, NOW - 5 * PET_CARE_HOUR_MS);
  // 60 - 4*5 = 40 at now; need 3 more hours to fall below 30 (40 -> 36 -> 32 -> 28).
  const [alert] = planGardenAlerts({ plots: {}, petCare, now: NOW });
  assert.equal(alert.at, NOW + 3 * PET_CARE_HOUR_MS);
});

test('already-hungry Cappy gets a one-hour reminder instead of an immediate alert', () => {
  const petCare = care(CAPPY_HUNGRY_THRESHOLD - 1, NOW);
  const [alert] = planGardenAlerts({ plots: {}, petCare, now: NOW });
  assert.equal(alert.at, NOW + PET_CARE_HOUR_MS);
});

test('alerts are sorted nearest first and capped', () => {
  const plots = {};
  for (let i = 0; i < 30; i++) {
    plots[`${i % 10},${Math.floor(i / 10)}`] = {
      ...emptyPlot,
      crop: 'carrot',
      stage: 1,
      wateredUntil: NOW + (30 - i) * 1000,
    };
  }
  const alerts = planGardenAlerts({ plots, petCare: createPetCareState(NOW), now: NOW });
  assert.equal(alerts.length, MAX_GARDEN_ALERTS);
  for (let i = 1; i < alerts.length; i++) assert.ok(alerts[i - 1].at <= alerts[i].at);
  assert.equal(alerts[0].at, NOW + 1000);
});

test('alert ids are unique so rescheduling never duplicates a notification', () => {
  const plots = {
    '5,4': { ...emptyPlot, crop: 'carrot', stage: 1, wateredUntil: NOW + 1000 },
    '6,4': { ...emptyPlot, crop: 'carrot', stage: 1, wateredUntil: NOW + 1000 },
  };
  const alerts = planGardenAlerts({ plots, petCare: createPetCareState(NOW), now: NOW });
  assert.equal(new Set(alerts.map((alert) => alert.id)).size, alerts.length);
});

test('garden alerts do not throw on plots with unknown crops', () => {
  const plots = {
    '5,4': { crop: 'banana', stage: 1, wateredUntil: NOW + 60_000, fertilizer: null, growthDuration: null, isGolden: false },
  };
  assert.doesNotThrow(() => planGardenAlerts({ plots, petCare: createPetCareState(NOW), now: NOW }));
});
