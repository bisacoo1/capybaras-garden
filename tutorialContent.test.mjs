import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BUTTON_GUIDE, TUTORIAL_STEPS } from './tutorialContent.ts';

// Every button the guide describes must exist in the screen that hosts it.
const SOURCES = {
  Garden: ['GardenScreen.tsx'],
  House: ['HouseScreen.tsx'],
  Menu: ['App.tsx'],
  Farm: ['FarmLotScene.tsx'],
};
const read = (files) => files.map((file) => readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')).join('\n');

test('tutorial has a title and body for every step', () => {
  assert.ok(TUTORIAL_STEPS.length >= 5);
  for (const step of TUTORIAL_STEPS) {
    assert.ok(step.title.trim().length > 0, 'step title');
    assert.ok(step.body.trim().length > 40, `step body too short: ${step.title}`);
  }
});

test('every documented button text exists in the screen that shows it', () => {
  for (const entry of BUTTON_GUIDE) {
    const source = read(SOURCES[entry.where]);
    assert.ok(
      source.includes(entry.sourceText),
      `${entry.where} "${entry.name}": "${entry.sourceText}" not found in ${SOURCES[entry.where].join(', ')}`,
    );
  }
});

test('button guide covers the main garden, house, farm, and menu controls', () => {
  for (const where of ['Garden', 'House', 'Farm', 'Menu']) {
    assert.ok(BUTTON_GUIDE.some((entry) => entry.where === where), `no ${where} entries`);
  }
  const names = BUTTON_GUIDE.map((entry) => entry.name);
  for (const required of [
    'Water',
    'Plant or harvest',
    'Market stall',
    'Farm Lot vendor',
    'Farm seed inventory',
    'Farm build controls',
    'Bed',
    'Bathtub',
    'Play',
  ]) {
    assert.ok(names.includes(required), `missing ${required}`);
  }
});

test('every guide entry has a description', () => {
  for (const entry of BUTTON_GUIDE) assert.ok(entry.what.trim().length >= 10, entry.name);
});
