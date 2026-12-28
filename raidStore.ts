import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { CROPS, GARDEN_COLS, GARDEN_ROWS, type CropType, type GardenCell, type GardenFencePlacement, type GardenPlot } from './gameRules.ts';
import { useGameStore } from './gameStore';
import {
  canLaunchRaid,
  canPlaceDefenseAt,
  countDeployedTroops,
  createDefenseId,
  createEmptyPlacedDefenses,
  countPlacedDefenses,
  defenseDeploymentsFromPlaced,
  DEFENSES,
  DEFENSE_KINDS,
  MAX_ARCHER_TOWERS,
  MAX_CREW_GUARDS,
  MAX_FENCE_DEFENSES,
  MAX_GUARD_DOGS,
  type DefenseKind,
  type PlaceableDefenseKind,
  type PlacedDefense,
  type RaidDefenseState,
  type RaidResolution,
  type RaidTarget,
  type TroopDeployment,
  repairCostFor,
  resolvePositionalRaid,
  TROOP_TYPES,
  TROOPS,
  type TroopType,
  troopTrainRemainingMs,
} from './raidRules';

export type RaidTraining = {
  troop: TroopType;
  readyAt: number;
};

export type RaidResultRecord = RaidResolution & {
  targetId: string;
  targetNickname: string;
  at: number;
  coinsEarned: number;
};

export type RaidState = {
  troops: Record<TroopType, number>;
  // Owned-but-unplaced inventory for each defense kind.
  archerTowers: number;
  crewGuards: number;
  guardDogs: number;
  fences: number;
  // Defenses placed on the garden grid (Clash-style).
  placedDefenses: PlacedDefense[];
  training: RaidTraining | null;
  lastRaidAt: number | null;
  targetCooldowns: Record<string, number>;
  wreckedPlots: number;
  wreckedFences: number;
  lastResult: RaidResultRecord | null;
  buyDefense: (kind: DefenseKind) => 'bought' | 'maxed' | 'poor' | 'invalid';
  placeDefense: (
    kind: PlaceableDefenseKind,
    cell: GardenCell,
    context: {
      plots: Record<string, GardenPlot>;
      placedFences: readonly GardenFencePlacement[];
      gardenSoilTiles: readonly GardenCell[];
      unlockedCells: readonly GardenCell[];
      blockedCells?: readonly GardenCell[];
    },
  ) => 'placed' | 'not-owned' | 'blocked' | 'invalid';
  removeDefenseAt: (cell: GardenCell) => 'removed' | 'none';
  trainTroop: (troop: TroopType, now?: number) => 'training' | 'busy' | 'poor' | 'invalid';
  completeTraining: (now?: number) => 'completed' | 'training';
  deployRaid: (
    target: RaidTarget,
    deployments: readonly TroopDeployment[],
    now?: number,
  ) => { result: RaidResultRecord } | { result: null; reason: string };
  repairRaidDamage: (kind: 'plot' | 'fence' | 'all', now?: number) => 'repaired' | 'nothing' | 'poor';
  resetRaid: () => void;
};

const emptyTroops = (): Record<TroopType, number> => ({
  barbarian: 0,
  archer: 0,
  giant: 0,
  bomber: 0,
  rifle: 0,
});

const initialRaidState = () => ({
  troops: emptyTroops(),
  archerTowers: 0,
  crewGuards: 0,
  guardDogs: 0,
  fences: 0,
  placedDefenses: createEmptyPlacedDefenses(),
  training: null as RaidTraining | null,
  lastRaidAt: null as number | null,
  targetCooldowns: {} as Record<string, number>,
  wreckedPlots: 0,
  wreckedFences: 0,
  lastResult: null as RaidResultRecord | null,
});

const sanitizeTroops = (value: unknown): Record<TroopType, number> => {
  const source = (value ?? {}) as Partial<Record<TroopType, unknown>>;
  const troops = emptyTroops();
  for (const troop of TROOP_TYPES) {
    const amount = source[troop];
    if (typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0) {
      troops[troop] = amount;
    }
  }
  return troops;
};

const sanitizeCount = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;

const sanitizePlacedDefenses = (value: unknown): PlacedDefense[] => {
  if (!Array.isArray(value)) return createEmptyPlacedDefenses();
  const seen = new Set<string>();
  const defenses: PlacedDefense[] = [];
  for (const entry of value) {
    const candidate = entry as Partial<PlacedDefense>;
    const col = candidate?.col;
    const row = candidate?.row;
    if (
      candidate &&
      (candidate.kind === 'archerTower' || candidate.kind === 'crewGuard') &&
      typeof col === 'number' &&
      typeof row === 'number' &&
      col >= 0 &&
      col < GARDEN_COLS &&
      row >= 0 &&
      row < GARDEN_ROWS &&
      typeof candidate.id === 'string' &&
      !seen.has(candidate.id)
    ) {
      seen.add(candidate.id);
      defenses.push({ id: candidate.id, kind: candidate.kind, col, row });
    }
  }
  return defenses;
};

const sanitizeRaidState = (value: unknown): Partial<RaidState> => {
  const source = (value ?? {}) as Partial<RaidState>;
  return {
    troops: sanitizeTroops(source.troops),
    archerTowers: sanitizeCount(source.archerTowers),
    crewGuards: sanitizeCount(source.crewGuards),
    guardDogs: sanitizeCount(source.guardDogs),
    fences: sanitizeCount(source.fences),
    placedDefenses: sanitizePlacedDefenses(source.placedDefenses),
    training:
      source.training &&
      typeof (source.training as RaidTraining).troop === 'string' &&
      TROOP_TYPES.includes((source.training as RaidTraining).troop) &&
      Number.isFinite((source.training as RaidTraining).readyAt)
        ? (source.training as RaidTraining)
        : null,
    lastRaidAt:
      typeof source.lastRaidAt === 'number' && Number.isFinite(source.lastRaidAt)
        ? source.lastRaidAt
        : null,
    targetCooldowns:
      source.targetCooldowns && typeof source.targetCooldowns === 'object'
        ? (source.targetCooldowns as Record<string, number>)
        : {},
    wreckedPlots: sanitizeCount(source.wreckedPlots),
    wreckedFences: sanitizeCount(source.wreckedFences),
    lastResult: source.lastResult && typeof source.lastResult === 'object'
      ? (source.lastResult as RaidResultRecord)
      : null,
  };
};

export const useRaidStore = create<RaidState>()(
  persist(
    (set, get) => ({
      ...initialRaidState(),
      buyDefense: (kind) => {
        if (!DEFENSE_KINDS.includes(kind)) return 'invalid';
        const stats = DEFENSES[kind];
        const state = get();
        const owned =
          kind === 'archerTower'
            ? state.archerTowers
            : kind === 'crewGuard'
              ? state.crewGuards
              : kind === 'guardDog'
                ? state.guardDogs
                : state.fences;
        const max =
          kind === 'archerTower'
            ? MAX_ARCHER_TOWERS
            : kind === 'crewGuard'
              ? MAX_CREW_GUARDS
              : kind === 'guardDog'
                ? MAX_GUARD_DOGS
                : MAX_FENCE_DEFENSES;
        if (owned >= max) return 'maxed';
        if (!useGameStore.getState().spendCoins(stats.cost)) return 'poor';
        set({
          [kind === 'archerTower' ? 'archerTowers' : kind === 'crewGuard' ? 'crewGuards' : kind === 'guardDog' ? 'guardDogs' : 'fences']:
            owned + 1,
        });
        return 'bought';
      },
      placeDefense: (kind, cell, context) => {
        if (kind !== 'archerTower' && kind !== 'crewGuard') return 'invalid';
        const state = get();
        const inventoryKey = kind === 'archerTower' ? 'archerTowers' : 'crewGuards';
        if (state[inventoryKey] <= 0) return 'not-owned';
        if (!canPlaceDefenseAt(cell, { ...context, otherDefenses: state.placedDefenses })) {
          return 'blocked';
        }
        set({
          placedDefenses: [
            ...state.placedDefenses,
            { id: createDefenseId(), kind, col: cell.col, row: cell.row },
          ],
          [inventoryKey]: state[inventoryKey] - 1,
        });
        return 'placed';
      },
      removeDefenseAt: (cell) => {
        const state = get();
        const index = state.placedDefenses.findIndex(
          (defense) => defense.col === cell.col && defense.row === cell.row,
        );
        if (index < 0) return 'none';
        const removed = state.placedDefenses[index];
        const inventoryKey = removed.kind === 'archerTower' ? 'archerTowers' : 'crewGuards';
        set({
          placedDefenses: state.placedDefenses.filter((_, entryIndex) => entryIndex !== index),
          [inventoryKey]: state[inventoryKey] + 1,
        });
        return 'removed';
      },
      trainTroop: (troop, now = Date.now()) => {
        if (!TROOP_TYPES.includes(troop)) return 'invalid';
        const state = get();
        if (state.training) return 'busy';
        const cost = TROOPS[troop].cost;
        if (!useGameStore.getState().spendCoins(cost)) return 'poor';
        set({ training: { troop, readyAt: now + TROOPS[troop].trainMs } });
        return 'training';
      },
      completeTraining: (now = Date.now()) => {
        const state = get();
        if (!state.training || troopTrainRemainingMs(state.training, now) > 0) return 'training';
        const troop = state.training.troop;
        set({
          troops: { ...state.troops, [troop]: state.troops[troop] + 1 },
          training: null,
        });
        return 'completed';
      },
      deployRaid: (target, deployments, now = Date.now()) => {
        const gameState = useGameStore.getState();
        const raidState = get();
        const deployed = countDeployedTroops(
          deployments.reduce(
            (acc, group) => ({ ...acc, [group.troop]: (acc[group.troop] || 0) + Math.floor(group.count || 0) }),
            emptyTroops(),
          ),
        );
        if (deployed === 0) return { result: null, reason: 'Deploy at least one troop.' };

        const check = canLaunchRaid(
          { level: gameState.level, lastRaidAt: raidState.lastRaidAt },
          { level: target.level, lastRaidedAt: raidState.targetCooldowns[target.id] ?? null },
          now,
        );
        if (!check.allowed) return { result: null, reason: check.reason ?? 'Raid not allowed.' };

        // The target's defenses are its positioned defenses; fall back to the
        // attacker's own placed layout for self-contained targets.
        const targetDeployments =
          target.defensePositions ??
          defenseDeploymentsFromPlaced(
            raidState.placedDefenses,
            raidState.guardDogs > 0,
            raidState.fences,
          );
        const resolution = resolvePositionalRaid(deployments, targetDeployments, target.harvests);

        let coinsEarned = 0;
        if (resolution.outcome === 'win') {
          coinsEarned = (Object.keys(resolution.cropsLooted) as CropType[]).reduce(
            (total, crop) => total + resolution.cropsLooted[crop] * CROPS[crop].sellPrice,
            0,
          );
          if (coinsEarned > 0) useGameStore.getState().addCoins(coinsEarned);
        }

        const troops = { ...raidState.troops };
        if (resolution.outcome === 'win') {
          for (const troop of TROOP_TYPES) {
            troops[troop] = Math.max(0, troops[troop] - resolution.troopsLost[troop]);
          }
        }

        const result: RaidResultRecord = {
          ...resolution,
          targetId: target.id,
          targetNickname: target.nickname,
          at: now,
          coinsEarned,
        };

        set({
          troops,
          lastRaidAt: now,
          targetCooldowns: { ...raidState.targetCooldowns, [target.id]: now },
          wreckedPlots: raidState.wreckedPlots + resolution.wreckedPlots,
          wreckedFences: raidState.wreckedFences + resolution.wreckedFences,
          lastResult: result,
        });
        return { result };
      },
      repairRaidDamage: (kind, _now = Date.now()) => {
        const state = get();
        const plotCount = kind === 'all' || kind === 'plot' ? state.wreckedPlots : 0;
        const fenceCount = kind === 'all' || kind === 'fence' ? state.wreckedFences : 0;
        if (plotCount === 0 && fenceCount === 0) return 'nothing';
        const cost = plotCount * repairCostFor('plot') + fenceCount * repairCostFor('fence');
        if (!useGameStore.getState().spendCoins(cost)) return 'poor';
        set({
          wreckedPlots: state.wreckedPlots - plotCount,
          wreckedFences: state.wreckedFences - fenceCount,
        });
        return 'repaired';
      },
      resetRaid: () => set({ ...initialRaidState() }),
    }),
    {
      name: 'capybaras-garden-raid',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        troops: state.troops,
        archerTowers: state.archerTowers,
        crewGuards: state.crewGuards,
        guardDogs: state.guardDogs,
        fences: state.fences,
        placedDefenses: state.placedDefenses,
        training: state.training,
        lastRaidAt: state.lastRaidAt,
        targetCooldowns: state.targetCooldowns,
        wreckedPlots: state.wreckedPlots,
        wreckedFences: state.wreckedFences,
        lastResult: state.lastResult,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...sanitizeRaidState(persisted),
      }),
    },
  ),
);

// Defense strength is computed from defenses actually placed on the garden.
export const currentDefenseState = (
  state: RaidState,
  guardDogAwake: boolean,
): RaidDefenseState => {
  const placed = countPlacedDefenses(state.placedDefenses);
  return {
    archerTowers: placed.archerTower,
    crewGuards: placed.crewGuard,
    guardDogAwake: guardDogAwake && state.guardDogs > 0,
    fences: state.fences,
  };
};
