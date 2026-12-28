import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { CROPS, type CropType } from './gameRules';
import { useGameStore } from './gameStore';
import {
  canLaunchRaid,
  countDeployedTroops,
  DEFENSES,
  DEFENSE_KINDS,
  MAX_ARCHER_TOWERS,
  MAX_CREW_GUARDS,
  MAX_FENCE_DEFENSES,
  MAX_GUARD_DOGS,
  type DefenseKind,
  type RaidForce,
  type RaidResolution,
  type RaidTarget,
  repairCostFor,
  resolveRaid,
  TROOP_TYPES,
  TROOPS,
  type TroopType,
  troopTrainRemainingMs,
  type RaidDefenseState,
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
  archerTowers: number;
  crewGuards: number;
  guardDogs: number;
  fences: number;
  training: RaidTraining | null;
  lastRaidAt: number | null;
  targetCooldowns: Record<string, number>;
  wreckedPlots: number;
  wreckedFences: number;
  lastResult: RaidResultRecord | null;
  buyDefense: (kind: DefenseKind) => 'bought' | 'maxed' | 'poor' | 'invalid';
  trainTroop: (troop: TroopType, now?: number) => 'training' | 'busy' | 'poor' | 'invalid';
  completeTraining: (now?: number) => 'completed' | 'training';
  deployRaid: (
    target: RaidTarget,
    force: RaidForce,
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

const sanitizeRaidState = (value: unknown): Partial<RaidState> => {
  const source = (value ?? {}) as Partial<RaidState>;
  return {
    troops: sanitizeTroops(source.troops),
    archerTowers: sanitizeCount(source.archerTowers),
    crewGuards: sanitizeCount(source.crewGuards),
    guardDogs: sanitizeCount(source.guardDogs),
    fences: sanitizeCount(source.fences),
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
    lastResult: source.lastResult && typeof source.lastResult === 'object' ? (source.lastResult as RaidResultRecord) : null,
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
      deployRaid: (target, force, now = Date.now()) => {
        const gameState = useGameStore.getState();
        const raidState = get();
        const deployed = countDeployedTroops(force);
        if (deployed === 0) return { result: null, reason: 'Deploy at least one troop.' };

        const check = canLaunchRaid(
          { level: gameState.level, lastRaidAt: raidState.lastRaidAt },
          { level: target.level, lastRaidedAt: raidState.targetCooldowns[target.id] ?? null },
          now,
        );
        if (!check.allowed) return { result: null, reason: check.reason ?? 'Raid not allowed.' };

        const resolution = resolveRaid(
          force,
          {
            archerTowers: target.defenses.archerTowers,
            crewGuards: target.defenses.crewGuards,
            guardDogAwake: target.defenses.guardDogAwake,
            fences: target.defenses.fences,
          },
          target.harvests,
        );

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
        const cost = (plotCount * repairCostFor('plot')) + (fenceCount * repairCostFor('fence'));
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

export const currentDefenseState = (state: RaidState, guardDogAwake: boolean): RaidDefenseState => ({
  archerTowers: state.archerTowers,
  crewGuards: state.crewGuards,
  guardDogAwake,
  fences: state.fences,
});
