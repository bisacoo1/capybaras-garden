import type { CropType, GardenCell, GardenFencePlacement, GardenPlot } from './gameRules';
import { isPlayableGardenCell, isUnlockedGardenCell, PLOT_CELLS } from './gameRules.ts';
import {
  getBuildingCells,
  getBuildingDefinition,
  getDefenseFootprintSize,
  type PlacedBuilding,
} from './villageRules.ts';

// --- Troops (trained at the barracks, deployed on raids) -----------------------

export type TroopType = 'barbarian' | 'archer' | 'giant' | 'bomber' | 'rifle';

export const TROOP_TYPES: TroopType[] = [
  'barbarian',
  'archer',
  'giant',
  'bomber',
  'rifle',
];

export type TroopStats = {
  label: string;
  attack: number;
  ranged: boolean;
  cost: number;
  trainMs: number;
  description: string;
};

export const TROOPS: Record<TroopType, TroopStats> = {
  barbarian: {
    label: 'Barbarian',
    attack: 20,
    ranged: false,
    cost: 100,
    trainMs: 30_000,
    description: 'Melee front-liner with a wooden club.',
  },
  archer: {
    label: 'Archer',
    attack: 14,
    ranged: true,
    cost: 120,
    trainMs: 40_000,
    description: 'Ranged troop, strikes from a distance.',
  },
  giant: {
    label: 'Giant',
    attack: 35,
    ranged: false,
    cost: 250,
    trainMs: 90_000,
    description: 'Heavy breacher with a giant hammer.',
  },
  bomber: {
    label: 'Bomber',
    attack: 28,
    ranged: false,
    cost: 200,
    trainMs: 70_000,
    description: 'Area damage with dynamite bundles.',
  },
  rifle: {
    label: 'Rifle',
    attack: 18,
    ranged: true,
    cost: 180,
    trainMs: 60_000,
    description: 'Ranged troop with a rifle.',
  },
};

// --- Defenses (built/recruited to protect the garden) -------------------------

export type DefenseKind = 'archerTower' | 'crewGuard' | 'guardDog' | 'fence';

export const DEFENSE_KINDS: DefenseKind[] = [
  'archerTower',
  'crewGuard',
  'guardDog',
  'fence',
];

export type DefenseStats = {
  label: string;
  strength: number;
  ranged: boolean;
  cost: number;
  description: string;
};

export const DEFENSES: Record<DefenseKind, DefenseStats> = {
  archerTower: {
    label: 'Archer Tower',
    strength: 40,
    ranged: true,
    cost: 500,
    description: 'Fires arrows at incoming raiders from range.',
  },
  crewGuard: {
    label: 'Crew Guard',
    strength: 25,
    ranged: false,
    cost: 300,
    description: 'A capybara guard standing watch on the lot.',
  },
  guardDog: {
    label: 'Guard Dog',
    strength: 30,
    ranged: false,
    cost: 100,
    description: 'Chases raiders away; only defends while awake.',
  },
  fence: {
    label: 'Fence',
    strength: 10,
    ranged: false,
    cost: 50,
    description: 'Slows raiders trying to reach the plots.',
  },
};

// Purchase caps keep defenses from becoming an unstoppable wall.
export const MAX_ARCHER_TOWERS = 2;
export const MAX_CREW_GUARDS = 4;
export const MAX_GUARD_DOGS = 1;
export const MAX_FENCE_DEFENSES = 8;

// --- Raid resolution -----------------------------------------------------------

export type RaidForce = Record<TroopType, number>;

export type RaidDefenseState = {
  archerTowers: number;
  crewGuards: number;
  guardDogAwake: boolean;
  fences: number;
};

export type RaidOutcome = 'win' | 'defeat';

export type RaidResolution = {
  outcome: RaidOutcome;
  damagePercent: number;
  cropsLooted: Record<CropType, number>;
  totalCropsLooted: number;
  wreckedPlots: number;
  wreckedFences: number;
  troopsLost: Record<TroopType, number>;
  troopsDeployed: number;
  damageCapped: boolean;
};

// A raid can never destroy more than this percentage of a garden.
export const RAID_DAMAGE_CAP_PERCENT = 50;
// Loot is a fraction of the target's harvest, scaled by how much damage was dealt.
export const RAID_LOOT_FRACTION = 0.25;
// Bounded wreckage so a raid never wipes the whole garden.
export const MAX_WRECCKED_PLOTS = 3;
export const MAX_WRECCKED_FENCES = 4;

const emptyTroopCounts = (): RaidForce => ({
  barbarian: 0,
  archer: 0,
  giant: 0,
  bomber: 0,
  rifle: 0,
});

export const createEmptyRaidForce = (): RaidForce => ({ ...emptyTroopCounts() });

export const emptyCropLoot = (): Record<CropType, number> => ({
  carrot: 0,
  daisy: 0,
  strawberry: 0,
  sunflower: 0,
});

export const totalAttackPower = (force: RaidForce): number =>
  TROOP_TYPES.reduce(
    (total, troop) => total + (TROOPS[troop].attack * Math.max(0, Math.floor(force[troop] || 0))),
    0,
  );

export const totalDefenseStrength = (defense: RaidDefenseState): number => {
  const towers = Math.max(0, Math.floor(defense.archerTowers || 0));
  const guards = Math.max(0, Math.floor(defense.crewGuards || 0));
  const fences = Math.max(0, Math.floor(defense.fences || 0));
  return (
    towers * DEFENSES.archerTower.strength +
    guards * DEFENSES.crewGuard.strength +
    (defense.guardDogAwake ? DEFENSES.guardDog.strength : 0) +
    fences * DEFENSES.fence.strength
  );
};

export const countDeployedTroops = (force: RaidForce): number =>
  TROOP_TYPES.reduce((total, troop) => total + Math.max(0, Math.floor(force[troop] || 0)), 0);

// Core raid resolution. Attack power vs. defense strength produces a smooth
// damage ratio (0..1); the raid wins when its force overpowers the defense.
export const resolveRaid = (
  attack: RaidForce,
  defense: RaidDefenseState,
  targetHarvests: Record<CropType, number>,
): RaidResolution => {
  const power = totalAttackPower(attack);
  const strength = totalDefenseStrength(defense);
  const deployed = countDeployedTroops(attack);

  const troopsLost = { ...emptyTroopCounts() };

  if (deployed === 0) {
    return {
      outcome: 'defeat',
      damagePercent: 0,
      cropsLooted: emptyCropLoot(),
      totalCropsLooted: 0,
      wreckedPlots: 0,
      wreckedFences: 0,
      troopsLost,
      troopsDeployed: 0,
      damageCapped: false,
    };
  }

  const ratio = strength <= 0 ? 1 : power / (power + strength);
  const won = power > strength;
  // Damage scales with the margin: a narrow win deals partial damage, an
  // overwhelming force maxes out the damage cap.
  const damagePercent = Math.min(
    RAID_DAMAGE_CAP_PERCENT,
    Math.max(0, Math.round(RAID_DAMAGE_CAP_PERCENT * ratio)),
  );

  if (!won) {
    // Repelled: every deployed troop is lost, no damage, no loot.
    for (const troop of TROOP_TYPES) troopsLost[troop] = Math.floor(attack[troop] || 0);
    return {
      outcome: 'defeat',
      damagePercent: 0,
      cropsLooted: emptyCropLoot(),
      totalCropsLooted: 0,
      wreckedPlots: 0,
      wreckedFences: 0,
      troopsLost,
      troopsDeployed: deployed,
      damageCapped: false,
    };
  }

  // Defenders chew through some of the attacking force; heavier defense kills more.
  const lossFactor = strength > 0 ? Math.min(1, strength / power) : 0;
  const losses = Math.min(deployed, Math.ceil(deployed * lossFactor * 0.5));
  let remainingLosses = losses;
  const lossOrder: TroopType[] = ['giant', 'bomber', 'barbarian', 'rifle', 'archer'];
  for (const troop of lossOrder) {
    const count = Math.floor(attack[troop] || 0);
    const take = Math.min(count, remainingLosses);
    troopsLost[troop] = take;
    remainingLosses -= take;
    if (remainingLosses <= 0) break;
  }

  // Loot: a fraction of the target's harvest, scaled by damage dealt.
  const harvestTotal = Object.values(targetHarvests).reduce(
    (total, amount) => total + (Number.isFinite(amount) ? Math.max(0, amount) : 0),
    0,
  );
  const lootTotal = Math.floor(harvestTotal * RAID_LOOT_FRACTION * ratio);
  const cropsLooted = emptyCropLoot();
  let assigned = 0;
  const lootCrops = (Object.keys(targetHarvests) as CropType[]).filter(
    (crop) => targetHarvests[crop] > 0,
  );
  for (const crop of lootCrops) {
    const share = Math.floor((targetHarvests[crop] / harvestTotal) * lootTotal);
    cropsLooted[crop] = share;
    assigned += share;
  }
  // Spread the remainder across crops with harvest left.
  let remainder = lootTotal - assigned;
  while (remainder > 0 && lootCrops.length > 0) {
    const crop = lootCrops.shift() as CropType;
    cropsLooted[crop] += 1;
    remainder -= 1;
  }

  const wreckedPlots = Math.min(MAX_WRECCKED_PLOTS, Math.ceil(ratio * MAX_WRECCKED_PLOTS));
  const wreckedFences = Math.min(MAX_WRECCKED_FENCES, Math.floor(ratio * MAX_WRECCKED_FENCES));

  return {
    outcome: 'win',
    damagePercent,
    cropsLooted,
    totalCropsLooted: lootTotal,
    wreckedPlots,
    wreckedFences,
    troopsLost,
    troopsDeployed: deployed,
    damageCapped: damagePercent >= RAID_DAMAGE_CAP_PERCENT,
  };
};

// --- Cooldowns & shields -------------------------------------------------------

export const RAID_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6h between raids
export const RAID_TARGET_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12h per target
export const RAID_REVENGE_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6h revenge window
export const RAID_MIN_LEVEL_TO_RAID = 3;
export const RAID_MIN_LEVEL_TO_BE_RAIDED = 5;

export const raidCooldownRemainingMs = (lastRaidAt: number | null, now: number): number => {
  if (lastRaidAt === null || !Number.isFinite(lastRaidAt)) return 0;
  return Math.max(0, lastRaidAt + RAID_COOLDOWN_MS - now);
};

export const targetCooldownRemainingMs = (
  lastRaidedAt: number | null,
  now: number,
): number => {
  if (lastRaidedAt === null || !Number.isFinite(lastRaidedAt)) return 0;
  return Math.max(0, lastRaidedAt + RAID_TARGET_COOLDOWN_MS - now);
};

export const canLaunchRaid = (
  attacker: { level: number; lastRaidAt: number | null },
  target: { level: number; lastRaidedAt: number | null },
  now: number,
): { allowed: boolean; reason?: string } => {
  if (attacker.level < RAID_MIN_LEVEL_TO_RAID) {
    return { allowed: false, reason: `Reach level ${RAID_MIN_LEVEL_TO_RAID} to raid.` };
  }
  const ownCooldown = raidCooldownRemainingMs(attacker.lastRaidAt, now);
  if (ownCooldown > 0) {
    return { allowed: false, reason: `Raid cooldown active (${Math.ceil(ownCooldown / 60000)} min left).` };
  }
  if (target.level < RAID_MIN_LEVEL_TO_BE_RAIDED) {
    return { allowed: false, reason: 'This garden is shielded (too new to raid).' };
  }
  const targetCooldown = targetCooldownRemainingMs(target.lastRaidedAt, now);
  if (targetCooldown > 0) {
    return { allowed: false, reason: `That garden was raided recently (${Math.ceil(targetCooldown / 60000)} min left).` };
  }
  return { allowed: true };
};

// --- Repairing wrecked infrastructure -------------------------------------------

export const REPAIR_PLOT_COST = 50;
export const REPAIR_FENCE_COST = 20;

export const repairCostFor = (kind: 'plot' | 'fence'): number =>
  kind === 'plot' ? REPAIR_PLOT_COST : REPAIR_FENCE_COST;

// --- Troop training -------------------------------------------------------------

export const canTrainTroop = (coins: number, troop: TroopType): boolean =>
  Number.isFinite(coins) && coins >= TROOPS[troop].cost;

export const troopTrainRemainingMs = (
  training: { troop: TroopType; readyAt: number } | null,
  now: number,
): number => {
  if (!training || !Number.isFinite(training.readyAt)) return 0;
  return Math.max(0, training.readyAt - now);
};

// --- Raid targets (search results) ----------------------------------------------
// Deterministic candidate gardens for the search screen. Real matchmaking would
// query Supabase; this keeps the flow self-contained and testable.

export type RaidTarget = {
  id: string;
  nickname: string;
  level: number;
  harvests: Record<CropType, number>;
  defenses: RaidDefenseState;
  defensePositions: DefenseDeployment[];
  plotCount: number;
  lastRaidedAt: number | null;
};

export const searchRaidTargets = (
  now: number,
  excludeIds: readonly string[] = [],
): RaidTarget[] => {
  const candidates: RaidTarget[] = [
    {
      id: 'garden_willow',
      nickname: 'Willow Brook Farm',
      level: 7,
      harvests: { carrot: 12, daisy: 6, strawberry: 8, sunflower: 4 },
      defenses: { archerTowers: 1, crewGuards: 1, guardDogAwake: true, fences: 3 },
      defensePositions: [
        { kind: 'archerTower', col: 4, row: 3 },
        { kind: 'crewGuard', col: 9, row: 3 },
        { kind: 'guardDog', col: 2, row: 6 },
        { kind: 'fence', col: 5, row: 3 },
        { kind: 'fence', col: 6, row: 3 },
        { kind: 'fence', col: 7, row: 3 },
      ],
      plotCount: 6,
      lastRaidedAt: null,
    },
    {
      id: 'garden_oak',
      nickname: "Oak's Corner",
      level: 9,
      harvests: { carrot: 20, daisy: 10, strawberry: 12, sunflower: 9 },
      defenses: { archerTowers: 2, crewGuards: 2, guardDogAwake: true, fences: 5 },
      defensePositions: [
        { kind: 'archerTower', col: 4, row: 3 },
        { kind: 'archerTower', col: 9, row: 3 },
        { kind: 'crewGuard', col: 5, row: 2 },
        { kind: 'crewGuard', col: 8, row: 2 },
        { kind: 'guardDog', col: 2, row: 6 },
        { kind: 'fence', col: 6, row: 3 },
        { kind: 'fence', col: 7, row: 3 },
        { kind: 'fence', col: 4, row: 4 },
        { kind: 'fence', col: 9, row: 4 },
        { kind: 'fence', col: 10, row: 3 },
      ],
      plotCount: 8,
      lastRaidedAt: null,
    },
    {
      id: 'garden_meadow',
      nickname: 'Meadow Lane',
      level: 6,
      harvests: { carrot: 8, daisy: 4, strawberry: 3, sunflower: 2 },
      defenses: { archerTowers: 0, crewGuards: 1, guardDogAwake: false, fences: 2 },
      defensePositions: [
        { kind: 'crewGuard', col: 4, row: 3 },
        { kind: 'fence', col: 5, row: 3 },
        { kind: 'fence', col: 6, row: 3 },
      ],
      plotCount: 5,
      lastRaidedAt: null,
    },
    {
      id: 'garden_fern',
      nickname: 'Fern Hollow',
      level: 8,
      harvests: { carrot: 16, daisy: 8, strawberry: 10, sunflower: 6 },
      defenses: { archerTowers: 1, crewGuards: 2, guardDogAwake: true, fences: 4 },
      defensePositions: [
        { kind: 'archerTower', col: 4, row: 3 },
        { kind: 'crewGuard', col: 9, row: 3 },
        { kind: 'crewGuard', col: 10, row: 3 },
        { kind: 'guardDog', col: 2, row: 6 },
        { kind: 'fence', col: 5, row: 3 },
        { kind: 'fence', col: 6, row: 3 },
        { kind: 'fence', col: 7, row: 3 },
        { kind: 'fence', col: 8, row: 3 },
      ],
      plotCount: 7,
      lastRaidedAt: null,
    },
    {
      id: 'garden_sprout',
      nickname: 'Sprout Patch',
      level: 2,
      harvests: { carrot: 3, daisy: 1, strawberry: 1, sunflower: 0 },
      defenses: { archerTowers: 0, crewGuards: 0, guardDogAwake: false, fences: 1 },
      defensePositions: [{ kind: 'fence', col: 5, row: 3 }],
      plotCount: 3,
      lastRaidedAt: null,
    },
  ];
  return candidates.filter((target) => !excludeIds.includes(target.id));
};

// --- Placed defenses (Clash-style: defenses live on the garden grid) ----------

export type PlacedDefense = {
  id: string;
  kind: 'archerTower' | 'crewGuard';
  col: number;
  row: number;
  /** Missing on legacy saves; sanitization writes 1 for those anchors. */
  footprintSize?: 1 | 3;
};

export type PlaceableDefenseKind = PlacedDefense['kind'];

export const PLACEABLE_DEFENSE_KINDS: PlaceableDefenseKind[] = ['archerTower', 'crewGuard'];

let defenseIdCounter = 0;
export const createDefenseId = (): string => {
  defenseIdCounter += 1;
  return `defense-${Date.now()}-${defenseIdCounter}`;
};

export const createEmptyPlacedDefenses = (): PlacedDefense[] => [];

export const countPlacedDefenses = (defenses: readonly PlacedDefense[]): Record<'archerTower' | 'crewGuard', number> => {
  const counts = { archerTower: 0, crewGuard: 0 };
  for (const defense of defenses) {
    if (counts[defense.kind] !== undefined) counts[defense.kind] += 1;
  }
  return counts;
};

// Defenses use the common footprint table too: archer towers occupy 3x3
// cells and crew guards remain mobile 1x1 units. Legacy callers keep the
// parcel gate by default; the village builder can opt into the full 44x44 grid.
export const canPlaceDefenseAt = (
  cell: GardenCell,
  context: {
    plots: Record<string, GardenPlot>;
    placedFences: readonly GardenFencePlacement[];
    gardenSoilTiles: readonly GardenCell[];
    otherDefenses: readonly PlacedDefense[];
    unlockedCells: readonly GardenCell[];
    blockedCells?: readonly GardenCell[];
    otherBuildings?: readonly PlacedBuilding[];
    kind?: PlaceableDefenseKind;
    requireUnlocked?: boolean;
  },
): boolean => {
  const footprintSize = context.kind === 'archerTower' ? 3 : 1;
  const cells = getBuildingCells(cell, footprintSize);
  if (cells.length === 0 || cells.some((item) => !isPlayableGardenCell(item.col, item.row))) {
    return false;
  }
  if (
    context.requireUnlocked !== false &&
    cells.some((item) => !isUnlockedGardenCell(item, context.unlockedCells))
  ) {
    return false;
  }
  const keys = new Set(cells.map((item) => `${item.col},${item.row}`));
  const overlaps = (items: readonly GardenCell[]) =>
    items.some((item) => keys.has(`${item.col},${item.row}`));
  if (
    cells.some((item) => Object.prototype.hasOwnProperty.call(context.plots, `${item.col},${item.row}`)) ||
    overlaps(context.gardenSoilTiles) ||
    overlaps(context.placedFences) ||
    overlaps(context.blockedCells ?? [])
  ) {
    return false;
  }
  for (const defense of context.otherDefenses) {
    const otherCells = getBuildingCells(defense, getDefenseFootprintSize(defense));
    if (otherCells.some((item) => keys.has(`${item.col},${item.row}`))) return false;
  }
  for (const building of context.otherBuildings ?? []) {
    const definition = getBuildingDefinition(building.kind);
    if (!definition) continue;
    if (getBuildingCells(building, definition).some((item) => keys.has(`${item.col},${item.row}`))) {
      return false;
    }
  }
  return true;
};

// --- Clash-style positional combat --------------------------------------------

export const DEFENSE_UNIT_HP: Record<DefenseKind, number> = {
  archerTower: 120,
  crewGuard: 60,
  guardDog: 50,
  fence: 30,
};

export const DEFENSE_UNIT_RANGE: Record<DefenseKind, number> = {
  archerTower: 3,
  crewGuard: 1,
  guardDog: 1,
  fence: 0,
};

export const TROOP_UNIT_HP = 40;
export const MAX_COMBAT_ROUNDS = 50;

export type TroopDeployment = {
  troop: TroopType;
  count: number;
  col: number;
  row: number;
};

export type DefenseDeployment = {
  kind: DefenseKind;
  col: number;
  row: number;
};

const chebyshevDistance = (
  a: { col: number; row: number },
  b: { col: number; row: number },
): number => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));

export const gardenCenter = (): { col: number; row: number } => {
  const sum = PLOT_CELLS.reduce(
    (acc, cell) => ({ col: acc.col + cell.col, row: acc.row + cell.row }),
    { col: 0, row: 0 },
  );
  return { col: sum.col / PLOT_CELLS.length, row: sum.row / PLOT_CELLS.length };
};

type CombatDefense = DefenseDeployment & { hp: number };
type CombatTroopGroup = TroopDeployment & { reached: boolean };

// Positional raid resolution: defenses fire at troops in range, troops march
// toward the nearest defense (or the garden center once defenses fall) and
// attack it, and troops that reach the garden deal the raid's damage.
export const resolvePositionalRaid = (
  troops: readonly TroopDeployment[],
  defenses: readonly DefenseDeployment[],
  targetHarvests: Record<CropType, number>,
): RaidResolution => {
  const emptyLosses = emptyTroopCounts();
  const deployed = troops.reduce(
    (sum, group) => sum + (Number.isFinite(group.count) ? Math.max(0, Math.floor(group.count)) : 0),
    0,
  );

  if (deployed === 0) {
    return {
      outcome: 'defeat',
      damagePercent: 0,
      cropsLooted: emptyCropLoot(),
      totalCropsLooted: 0,
      wreckedPlots: 0,
      wreckedFences: 0,
      troopsLost: emptyLosses,
      troopsDeployed: 0,
      damageCapped: false,
    };
  }

  const initialCounts = emptyTroopCounts();
  for (const group of troops) {
    if (TROOP_TYPES.includes(group.troop)) {
      initialCounts[group.troop] += Math.max(0, Math.floor(group.count || 0));
    }
  }

  const defenseEntries: CombatDefense[] = defenses
    .filter((defense) => DEFENSE_KINDS.includes(defense.kind))
    .map((defense) => ({ ...defense, hp: DEFENSE_UNIT_HP[defense.kind] }));

  const troopGroups: CombatTroopGroup[] = troops
    .filter((group) => TROOP_TYPES.includes(group.troop) && Math.floor(group.count || 0) > 0)
    .map((group) => ({
      troop: group.troop,
      count: Math.floor(group.count),
      col: Math.floor(group.col),
      row: Math.floor(group.row),
      reached: false,
    }));

  const totalPower = troopGroups.reduce(
    (sum, group) => sum + TROOPS[group.troop].attack * group.count,
    0,
  );
  const center = gardenCenter();

  for (let round = 0; round < MAX_COMBAT_ROUNDS; round += 1) {
    // 1. Defenses fire at troops in range.
    for (const defense of defenseEntries) {
      if (defense.hp <= 0) continue;
      const range = DEFENSE_UNIT_RANGE[defense.kind];
      if (range <= 0) continue;
      const kills = Math.max(1, Math.floor(DEFENSES[defense.kind].strength / TROOP_UNIT_HP));
      const targets = troopGroups
        .filter((group) => !group.reached && chebyshevDistance(group, defense) <= range)
        .sort((left, right) => chebyshevDistance(left, defense) - chebyshevDistance(right, defense));
      let remaining = kills;
      for (const target of targets) {
        if (remaining <= 0) break;
        const take = Math.min(target.count, remaining);
        target.count -= take;
        remaining -= take;
      }
    }

    // Drop wiped-out groups.
    for (let index = troopGroups.length - 1; index >= 0; index -= 1) {
      if (troopGroups[index].count <= 0) troopGroups.splice(index, 1);
    }

    // 2. Troops act: attack the nearest defense in range, or march toward it.
    for (const group of troopGroups) {
      if (group.reached) continue;
      const nearest = defenseEntries
        .filter((defense) => defense.hp > 0)
        .sort((left, right) => chebyshevDistance(group, left) - chebyshevDistance(group, right))[0];
      const attackRange = TROOPS[group.troop].ranged ? 3 : 1;
      if (nearest && chebyshevDistance(group, nearest) <= attackRange) {
        nearest.hp -= TROOPS[group.troop].attack * group.count;
      } else {
        const target = nearest ?? center;
        if (group.col < target.col) group.col += 1;
        else if (group.col > target.col) group.col -= 1;
        if (group.row < target.row) group.row += 1;
        else if (group.row > target.row) group.row -= 1;
      }
    }

    // Drop destroyed defenses.
    for (let index = defenseEntries.length - 1; index >= 0; index -= 1) {
      if (defenseEntries[index].hp <= 0) defenseEntries.splice(index, 1);
    }

    // Troops at the garden center have reached the plots.
    for (const group of troopGroups) {
      if (!group.reached && chebyshevDistance(group, center) <= 1.5) {
        group.reached = true;
      }
    }

    const aliveTroops = troopGroups.some((group) => !group.reached);
    if (!aliveTroops && troopGroups.every((group) => group.reached)) break;
    if (troopGroups.length === 0) break;
    if (defenseEntries.length === 0 && troopGroups.every((group) => group.reached)) break;
  }

  const reachedPower = troopGroups
    .filter((group) => group.reached)
    .reduce((sum, group) => sum + TROOPS[group.troop].attack * group.count, 0);
  const reachedRatio = totalPower > 0 ? reachedPower / totalPower : 0;
  const won = reachedPower > 0;
  const damagePercent = won
    ? Math.min(RAID_DAMAGE_CAP_PERCENT, Math.round(RAID_DAMAGE_CAP_PERCENT * (0.4 + 0.6 * reachedRatio)))
    : 0;

  const remainingCounts = emptyTroopCounts();
  for (const group of troopGroups) {
    remainingCounts[group.troop] += group.count;
  }
  const troopsLost = { ...emptyTroopCounts() };
  for (const troop of TROOP_TYPES) {
    troopsLost[troop] = Math.max(0, initialCounts[troop] - remainingCounts[troop]);
  }

  const harvestTotal = Object.values(targetHarvests).reduce(
    (total, amount) => total + (Number.isFinite(amount) ? Math.max(0, amount) : 0),
    0,
  );
  const lootTotal = Math.floor(harvestTotal * RAID_LOOT_FRACTION * (damagePercent / RAID_DAMAGE_CAP_PERCENT));
  const cropsLooted = emptyCropLoot();
  let assigned = 0;
  const lootCrops = (Object.keys(targetHarvests) as CropType[]).filter(
    (crop) => targetHarvests[crop] > 0,
  );
  for (const crop of lootCrops) {
    const share = Math.floor((targetHarvests[crop] / harvestTotal) * lootTotal);
    cropsLooted[crop] = share;
    assigned += share;
  }
  let remainder = lootTotal - assigned;
  while (remainder > 0 && lootCrops.length > 0) {
    const crop = lootCrops.shift() as CropType;
    cropsLooted[crop] += 1;
    remainder -= 1;
  }

  const wreckRatio = damagePercent / RAID_DAMAGE_CAP_PERCENT;
  const wreckedPlots = Math.min(MAX_WRECCKED_PLOTS, Math.ceil(wreckRatio * MAX_WRECCKED_PLOTS));
  const wreckedFences = Math.min(MAX_WRECCKED_FENCES, Math.floor(wreckRatio * MAX_WRECCKED_FENCES));

  return {
    outcome: won ? 'win' : 'defeat',
    damagePercent,
    cropsLooted,
    totalCropsLooted: lootTotal,
    wreckedPlots,
    wreckedFences,
    troopsLost,
    troopsDeployed: deployed,
    damageCapped: damagePercent >= RAID_DAMAGE_CAP_PERCENT,
  };
};

// Build a defense deployment list from placed defenses plus the guard dog.
export const defenseDeploymentsFromPlaced = (
  placedDefenses: readonly PlacedDefense[],
  guardDogAwake: boolean,
  fences: number,
): DefenseDeployment[] => {
  const deployments: DefenseDeployment[] = placedDefenses.map((defense) => ({
    kind: defense.kind,
    col: defense.col,
    row: defense.row,
  }));
  if (guardDogAwake) {
    // The guard dog sits at its fixed lot position (see GUARD_DOG_POSITION).
    deployments.push({ kind: 'guardDog', col: 2, row: 6 });
  }
  for (let index = 0; index < Math.max(0, Math.floor(fences)); index += 1) {
    deployments.push({ kind: 'fence', col: 0, row: index });
  }
  return deployments;
};
