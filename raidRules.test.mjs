import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canLaunchRaid,
  canPlaceDefenseAt,
  canTrainTroop,
  countDeployedTroops,
  countPlacedDefenses,
  createEmptyRaidForce,
  createEmptyPlacedDefenses,
  defenseDeploymentsFromPlaced,
  DEFENSES,
  MAX_WRECCKED_PLOTS,
  raidCooldownRemainingMs,
  repairCostFor,
  resolvePositionalRaid,
  resolveRaid,
  RAID_DAMAGE_CAP_PERCENT,
  searchRaidTargets,
  targetCooldownRemainingMs,
  totalAttackPower,
  totalDefenseStrength,
  TROOPS,
  troopTrainRemainingMs,
  TROOP_TYPES,
} from './raidRules.ts';

const harvests = { carrot: 10, daisy: 5, strawberry: 7, sunflower: 3 };

test('empty force resolves as a defeat with no damage', () => {
  const result = resolveRaid(createEmptyRaidForce(), { archerTowers: 1, crewGuards: 0, guardDogAwake: true, fences: 0 }, harvests);

  assert.equal(result.outcome, 'defeat');
  assert.equal(result.damagePercent, 0);
  assert.equal(result.totalCropsLooted, 0);
  assert.equal(result.troopsDeployed, 0);
});

test('overwhelming force wins and deals capped damage', () => {
  const force = { barbarian: 10, archer: 0, giant: 5, bomber: 0, rifle: 0 };
  const defense = { archerTowers: 0, crewGuards: 0, guardDogAwake: false, fences: 0 };

  const result = resolveRaid(force, defense, harvests);

  assert.equal(result.outcome, 'win');
  assert.equal(result.damagePercent, RAID_DAMAGE_CAP_PERCENT);
  assert.equal(result.damageCapped, true);
});

test('strong defense repels a weak attack with no loot or wreckage', () => {
  const force = { barbarian: 1, archer: 1, giant: 0, bomber: 0, rifle: 0 };
  const defense = { archerTowers: 2, crewGuards: 2, guardDogAwake: true, fences: 6 };

  const result = resolveRaid(force, defense, harvests);

  assert.equal(result.outcome, 'defeat');
  assert.equal(result.damagePercent, 0);
  assert.equal(result.totalCropsLooted, 0);
  assert.equal(result.wreckedPlots, 0);
  assert.equal(result.wreckedFences, 0);
  assert.equal(result.troopsLost.barbarian, 1);
  assert.equal(result.troopsLost.archer, 1);
});

test('a winning raid loots a bounded fraction of the harvest', () => {
  const force = { barbarian: 5, archer: 5, giant: 0, bomber: 0, rifle: 0 };
  const defense = { archerTowers: 0, crewGuards: 0, guardDogAwake: false, fences: 0 };

  const result = resolveRaid(force, defense, harvests);

  assert.equal(result.outcome, 'win');
  const expectedMax = Math.floor(25 * 0.25);
  assert.ok(result.totalCropsLooted > 0 && result.totalCropsLooted <= expectedMax,
    `loot ${result.totalCropsLooted} within (0, ${expectedMax}]`);
  const lootSum = Object.values(result.cropsLooted).reduce((a, b) => a + b, 0);
  assert.equal(lootSum, result.totalCropsLooted);
});

test('wreckage is bounded by the caps', () => {
  const force = { barbarian: 10, archer: 10, giant: 10, bomber: 10, rifle: 10 };
  const defense = { archerTowers: 0, crewGuards: 0, guardDogAwake: false, fences: 0 };

  const result = resolveRaid(force, defense, harvests);

  assert.equal(result.outcome, 'win');
  assert.ok(result.wreckedPlots >= 1 && result.wreckedPlots <= MAX_WRECCKED_PLOTS);
  assert.ok(result.wreckedFences >= 0 && result.wreckedFences <= 4);
});

test('attack power and defense strength sum per unit', () => {
  const force = { barbarian: 2, archer: 1, giant: 0, bomber: 0, rifle: 0 };
  const expected = TROOPS.barbarian.attack * 2 + TROOPS.archer.attack;
  assert.equal(totalAttackPower(force), expected);

  const defense = { archerTowers: 1, crewGuards: 1, guardDogAwake: true, fences: 2 };
  const expectedStrength =
    DEFENSES.archerTower.strength +
    DEFENSES.crewGuard.strength +
    DEFENSES.guardDog.strength +
    2 * DEFENSES.fence.strength;
  assert.equal(totalDefenseStrength(defense), expectedStrength);
});

test('asleep guard dog contributes no defense strength', () => {
  const awake = { archerTowers: 0, crewGuards: 0, guardDogAwake: true, fences: 0 };
  const asleep = { archerTowers: 0, crewGuards: 0, guardDogAwake: false, fences: 0 };

  assert.equal(totalDefenseStrength(awake), DEFENSES.guardDog.strength);
  assert.equal(totalDefenseStrength(asleep), 0);
});

test('a raid that just barely overpowers the defense still wins with partial damage', () => {
  // 3 giants (35 each) = 105 power vs. 1 tower (40) + 2 guards (50) + 1 fence (10) = 100 strength.
  // Ratio 105/205 ~ 0.51 => 26% damage, a narrow win below the cap.
  const force = { barbarian: 0, archer: 0, giant: 3, bomber: 0, rifle: 0 };
  const defense = { archerTowers: 1, crewGuards: 2, guardDogAwake: false, fences: 1 };
  assert.equal(totalAttackPower(force), 105);
  assert.equal(totalDefenseStrength(defense), 100);

  const result = resolveRaid(force, defense, harvests);

  assert.equal(result.outcome, 'win');
  assert.equal(result.damagePercent, 26);
  assert.equal(result.damageCapped, false);
});

test('equal force and defense strength resolves as a defeat', () => {
  // A tie goes to the defender: the garden holds.
  const force = { barbarian: 5, archer: 0, giant: 0, bomber: 0, rifle: 0 };
  const defense = { archerTowers: 1, crewGuards: 2, guardDogAwake: false, fences: 1 };
  assert.equal(totalAttackPower(force), 100);
  assert.equal(totalDefenseStrength(defense), 40 + 50 + 10);

  const result = resolveRaid(force, defense, harvests);

  assert.equal(result.outcome, 'defeat');
});

test('countDeployedTroops sums all troop counts', () => {
  const force = { barbarian: 2, archer: 1, giant: 1, bomber: 0, rifle: 3 };
  assert.equal(countDeployedTroops(force), 7);
});

test('raid cooldown blocks and then clears', () => {
  const now = 1_000_000;
  const remaining = raidCooldownRemainingMs(now - 1000, now);
  assert.ok(remaining > 0);
  assert.equal(raidCooldownRemainingMs(now - 1000 * 60 * 60 * 24, now), 0);
  assert.equal(raidCooldownRemainingMs(null, now), 0);
});

test('target cooldown is tracked separately', () => {
  const now = 2_000_000;
  assert.ok(targetCooldownRemainingMs(now - 1000, now) > 0);
  assert.equal(targetCooldownRemainingMs(null, now), 0);
});

test('canLaunchRaid enforces level, cooldown and shield rules', () => {
  const now = 5_000_000;

  assert.equal(
    canLaunchRaid({ level: 1, lastRaidAt: null }, { level: 9, lastRaidedAt: null }, now).allowed,
    false,
    'level too low',
  );

  assert.equal(
    canLaunchRaid({ level: 9, lastRaidAt: now - 1000 }, { level: 9, lastRaidedAt: null }, now).allowed,
    false,
    'attacker on cooldown',
  );

  assert.equal(
    canLaunchRaid({ level: 9, lastRaidAt: null }, { level: 2, lastRaidedAt: null }, now).allowed,
    false,
    'target shielded',
  );

  assert.equal(
    canLaunchRaid({ level: 9, lastRaidAt: null }, { level: 9, lastRaidedAt: now - 1000 }, now).allowed,
    false,
    'target on cooldown',
  );

  const allowed = canLaunchRaid({ level: 9, lastRaidAt: null }, { level: 9, lastRaidedAt: null }, now);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.reason, undefined);
});

test('canTrainTroop checks the troop cost', () => {
  assert.equal(canTrainTroop(TROOPS.giant.cost, 'giant'), true);
  assert.equal(canTrainTroop(TROOPS.giant.cost - 1, 'giant'), false);
  assert.equal(canTrainTroop(0, 'barbarian'), false);
});

test('troop train remaining counts down to zero', () => {
  const now = 10_000;
  assert.equal(troopTrainRemainingMs({ troop: 'archer', readyAt: now + 5000 }, now), 5000);
  assert.equal(troopTrainRemainingMs({ troop: 'archer', readyAt: now - 5000 }, now), 0);
  assert.equal(troopTrainRemainingMs(null, now), 0);
});

test('repair costs are fixed', () => {
  assert.equal(repairCostFor('plot'), 50);
  assert.equal(repairCostFor('fence'), 20);
});

test('searchRaidTargets returns candidates and honors exclusions', () => {
  const targets = searchRaidTargets(1_000_000);
  assert.ok(targets.length >= 3);
  for (const target of targets) {
    assert.ok(target.id && target.nickname);
    assert.equal(TROOP_TYPES.length, 5);
  }
  const filtered = searchRaidTargets(1_000_000, ['garden_oak']);
  assert.ok(!filtered.some((target) => target.id === 'garden_oak'));
});

test('shielded candidate is not raidable while a strong one is', () => {
  const targets = searchRaidTargets(1_000_000);
  const sprout = targets.find((target) => target.id === 'garden_sprout');
  const oak = targets.find((target) => target.id === 'garden_oak');
  assert.ok(sprout && oak);
  assert.equal(
    canLaunchRaid({ level: 9, lastRaidAt: null }, sprout, 1_000_000).allowed,
    false,
    'low-level garden is shielded',
  );
  assert.equal(
    canLaunchRaid({ level: 9, lastRaidAt: null }, oak, 1_000_000).allowed,
    true,
    'strong garden can be raided',
  );
});

test('canPlaceDefenseAt rejects plots, soil, fences, and occupied cells', () => {
  const plots = { '5,4': { crop: 'carrot', stage: 0, wateredUntil: null } };
  const baseContext = {
    plots,
    placedFences: [{ col: 6, row: 3, orientation: 'horizontal' }],
    gardenSoilTiles: [{ col: 7, row: 5 }],
    otherDefenses: [{ id: 'd1', kind: 'archerTower', col: 8, row: 3 }],
    unlockedCells: [],
  };

  assert.equal(canPlaceDefenseAt({ col: 5, row: 4 }, baseContext), false, 'on a plot');
  assert.equal(canPlaceDefenseAt({ col: 7, row: 5 }, baseContext), false, 'on soil');
  assert.equal(canPlaceDefenseAt({ col: 6, row: 3 }, baseContext), false, 'on a fence');
  assert.equal(canPlaceDefenseAt({ col: 8, row: 3 }, baseContext), false, 'on a defense');
  assert.equal(canPlaceDefenseAt({ col: 16, row: 3 }, baseContext), false, 'out of bounds');
  assert.equal(canPlaceDefenseAt({ col: -1, row: 3 }, baseContext), false, 'out of bounds');
  assert.equal(canPlaceDefenseAt({ col: 3, row: 6 }, baseContext), true, 'free grass');
});

test('archer tower placement and removal use its full 3x3 footprint', () => {
  const tower = { id: 'tower', kind: 'archerTower', col: 4, row: 4 };
  const empty = {
    plots: {},
    placedFences: [],
    gardenSoilTiles: [],
    otherDefenses: [],
    unlockedCells: [],
    blockedCells: [],
  };
  assert.equal(canPlaceDefenseAt({ col: 4, row: 4 }, { ...empty, kind: 'archerTower' }), true);
  assert.equal(canPlaceDefenseAt({ col: 4, row: 5 }, { ...empty, otherDefenses: [tower], kind: 'crewGuard' }), false);
  assert.equal(canPlaceDefenseAt({ col: 7, row: 4 }, { ...empty, otherDefenses: [tower], kind: 'archerTower' }), true, 'adjacent footprints do not overlap');
  assert.equal(canPlaceDefenseAt({ col: 6, row: 6 }, { ...empty, otherDefenses: [tower], kind: 'archerTower' }), false, 'overlapping footprints are blocked');
  assert.equal(canPlaceDefenseAt({ col: 4, row: 0 }, { ...empty, otherBuildings: [{ kind: 'townHall', col: 0, row: 0 }], kind: 'archerTower' }), true);
  assert.equal(canPlaceDefenseAt({ col: 1, row: 1 }, { ...empty, otherBuildings: [{ kind: 'townHall', col: 0, row: 0 }], kind: 'crewGuard' }), false);
  assert.equal(canPlaceDefenseAt({ col: 41, row: 41 }, { ...empty, kind: 'archerTower' }), false);
});

test('countPlacedDefenses tallies towers and guards', () => {
  const defenses = [
    { id: 'a', kind: 'archerTower', col: 1, row: 1 },
    { id: 'b', kind: 'archerTower', col: 2, row: 1 },
    { id: 'c', kind: 'crewGuard', col: 3, row: 1 },
  ];
  assert.deepEqual(countPlacedDefenses(defenses), { archerTower: 2, crewGuard: 1 });
  assert.deepEqual(countPlacedDefenses(createEmptyPlacedDefenses()), { archerTower: 0, crewGuard: 0 });
});

test('defenseDeploymentsFromPlaced maps placed defenses plus dog and fences', () => {
  const placed = [
    { id: 'a', kind: 'archerTower', col: 4, row: 3 },
    { id: 'b', kind: 'crewGuard', col: 9, row: 3 },
  ];
  const deployments = defenseDeploymentsFromPlaced(placed, true, 2);
  assert.equal(deployments.length, 5);
  assert.deepEqual(
    deployments.filter((d) => d.kind === 'archerTower'),
    [{ kind: 'archerTower', col: 4, row: 3 }],
  );
  assert.deepEqual(
    deployments.filter((d) => d.kind === 'crewGuard'),
    [{ kind: 'crewGuard', col: 9, row: 3 }],
  );
  assert.equal(deployments.filter((d) => d.kind === 'guardDog').length, 1);
  assert.equal(deployments.filter((d) => d.kind === 'fence').length, 2);
});

test('positional raid: no defenses lets troops reach and win at the cap', () => {
  const troops = [{ troop: 'barbarian', count: 6, col: 0, row: 0 }];
  const result = resolvePositionalRaid(troops, [], harvests);

  assert.equal(result.outcome, 'win');
  assert.equal(result.damagePercent, RAID_DAMAGE_CAP_PERCENT);
  assert.equal(result.damageCapped, true);
  assert.equal(result.troopsLost.barbarian, 0);
});

test('positional raid: a tower kills troops before they reach the garden', () => {
  // Tower at (4,3) with range 3 kills 2 troops per round; a small group
  // marching from (0,0) gets shot down before reaching the plots.
  const troops = [{ troop: 'barbarian', count: 3, col: 0, row: 0 }];
  const defenses = [{ kind: 'archerTower', col: 4, row: 3 }];
  const result = resolvePositionalRaid(troops, defenses, harvests);

  assert.equal(result.outcome, 'defeat');
  assert.equal(result.damagePercent, 0);
  assert.equal(result.totalCropsLooted, 0);
  assert.equal(result.troopsLost.barbarian, 3);
});

test('positional raid: a big force breaks through and loots', () => {
  const troops = [
    { troop: 'giant', count: 3, col: 0, row: 0 },
    { troop: 'archer', count: 3, col: 0, row: 1 },
  ];
  const defenses = [{ kind: 'archerTower', col: 4, row: 3 }];
  const result = resolvePositionalRaid(troops, defenses, harvests);

  assert.equal(result.outcome, 'win');
  assert.ok(result.damagePercent > 0);
  assert.ok(result.totalCropsLooted > 0);
  assert.ok(result.troopsLost.giant + result.troopsLost.archer < 6, 'some troops survive');
});

test('positional raid: empty deployment is a defeat', () => {
  const result = resolvePositionalRaid([], [], harvests);
  assert.equal(result.outcome, 'defeat');
  assert.equal(result.troopsDeployed, 0);
});

test('positional raid: placing troops behind the defense still lets them engage', () => {
  // A troop already adjacent to the tower attacks it instead of marching.
  const troops = [{ troop: 'giant', count: 4, col: 5, row: 3 }];
  const defenses = [{ kind: 'archerTower', col: 4, row: 3 }];
  const result = resolvePositionalRaid(troops, defenses, harvests);

  assert.equal(result.outcome, 'win');
  assert.ok(result.damagePercent > 0);
});
