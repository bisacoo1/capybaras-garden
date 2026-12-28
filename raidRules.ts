import type { CropType } from './gameRules';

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
      plotCount: 6,
      lastRaidedAt: null,
    },
    {
      id: 'garden_oak',
      nickname: "Oak's Corner",
      level: 9,
      harvests: { carrot: 20, daisy: 10, strawberry: 12, sunflower: 9 },
      defenses: { archerTowers: 2, crewGuards: 2, guardDogAwake: true, fences: 5 },
      plotCount: 8,
      lastRaidedAt: null,
    },
    {
      id: 'garden_meadow',
      nickname: 'Meadow Lane',
      level: 6,
      harvests: { carrot: 8, daisy: 4, strawberry: 3, sunflower: 2 },
      defenses: { archerTowers: 0, crewGuards: 1, guardDogAwake: false, fences: 2 },
      plotCount: 5,
      lastRaidedAt: null,
    },
    {
      id: 'garden_fern',
      nickname: 'Fern Hollow',
      level: 8,
      harvests: { carrot: 16, daisy: 8, strawberry: 10, sunflower: 6 },
      defenses: { archerTowers: 1, crewGuards: 2, guardDogAwake: true, fences: 4 },
      plotCount: 7,
      lastRaidedAt: null,
    },
    {
      id: 'garden_sprout',
      nickname: 'Sprout Patch',
      level: 2,
      harvests: { carrot: 3, daisy: 1, strawberry: 1, sunflower: 0 },
      defenses: { archerTowers: 0, crewGuards: 0, guardDogAwake: false, fences: 1 },
      plotCount: 3,
      lastRaidedAt: null,
    },
  ];
  return candidates.filter((target) => !excludeIds.includes(target.id));
};
