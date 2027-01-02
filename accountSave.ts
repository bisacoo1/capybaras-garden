import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getActiveSaveAccountId,
  getDeviceId,
  getGameSaveSnapshot,
  installGameSaveSnapshot,
  readDeviceGameSave,
  setActiveSaveAccountId,
  useGameStore,
  writeDeviceGameSave,
  DEFAULT_MUSIC_VOLUME,
  type GameSaveSnapshot,
} from './gameStore';
import { clearFriendCollectedPlot } from './guardDog';
import { areSavesEqual, resolveSaveForSync } from './saveSnapshotRules';
import { getSupabaseClient } from './supabaseClient';
import type { CropType, GardenCell, GardenFencePlacement } from './gameRules';
import {
  CROP_TYPES_LIST,
  GARDEN_COLS,
  GARDEN_ROWS,
  isGardenCell,
  mergeSavedPlots,
  normalizeStallPositions,
  createEmptyPlots,
} from './gameRules';
import { normalizeFarmLotSave } from './farmLotRules';
import { normalizeFishingProgress } from './fishingRules';
import { sanitizeNewYearProgress } from './newYearRules';
import { HERO_FOLDERS, type HeroId } from './heroIds';
import {
  getGirlWardrobeItem,
  normalizeSavedCapybaraType,
  sanitizeGirlEquippedOutfits,
} from './girlWardrobe';
import { getWardrobeItem, sanitizeEquippedOutfits } from './wardrobe';
import type { Json } from './supabaseDatabase';

type CloudSaveRow = {
  save: GameSaveSnapshot;
  rawSave: Json;
  save_version: number;
};

export type SaveSyncResult = {
  kind: 'synced';
  snapshot: GameSaveSnapshot;
  // True when unsynced progress on this device was replaced by the cloud save (kept as a backup).
  discardedLocalChanges?: boolean;
};
// The last cloud snapshot this device knows about, per account. It is persisted so that a
// restart can tell unsynced local progress apart from changes made on another device.
const lastSyncedSaves = new Map<string, GameSaveSnapshot>();
const SYNCED_SAVE_STORAGE_PREFIX = 'capybaras-garden-synced-save:';
const syncedSaveStorageKey = (userId: string) => `${SYNCED_SAVE_STORAGE_PREFIX}${userId}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
// Cloud/device baselines are untrusted too (older app versions, edited storage), but the old
// all-or-nothing gate rejected the whole save for one missing field. Instead every field is
// repaired with the same rules the local store uses; only a non-object payload is rejected.
const isGameSaveSnapshot = (value: unknown): value is GameSaveSnapshot => isRecord(value);

const repairedNonNegativeInt = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;

const repairedLevel = (value: unknown): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 ? value : 1;

const repairedCropCounts = (
  saved: unknown,
  fallback: Record<string, number>,
): Record<string, number> => {
  const record = isRecord(saved) ? saved : {};
  return Object.fromEntries(
    CROP_TYPES_LIST.map((crop) => [crop, repairedNonNegativeInt(record[crop], fallback[crop])]),
  );
};

const repairedAnimalRequests = (
  saved: GameSaveSnapshot['animalRequests'] | undefined,
): GameSaveSnapshot['animalRequests'] => {
  const one = (
    entry: unknown,
    signatureCrop: CropType,
  ): GameSaveSnapshot['animalRequests']['bunny'] => {
    if (!isRecord(entry)) return { quantity: null, crop: null, nextRequestAt: null, deliveries: 0 };
    const { quantity, crop, nextRequestAt, deliveries } = entry;
    const validCrop =
      typeof crop === 'string' && (CROP_TYPES_LIST as string[]).includes(crop)
        ? (crop as CropType)
        : null;
    const safeDeliveries =
      typeof deliveries === 'number' && Number.isSafeInteger(deliveries) && deliveries >= 0
        ? deliveries
        : 0;
    const hasValidRequest =
      typeof quantity === 'number' &&
      Number.isSafeInteger(quantity) &&
      quantity >= 1 &&
      quantity <= 5;
    const validNext =
      nextRequestAt === null ||
      (typeof nextRequestAt === 'number' && Number.isFinite(nextRequestAt) && nextRequestAt >= 0)
        ? (nextRequestAt as number | null)
        : null;
    if (hasValidRequest) {
      return {
        quantity,
        crop: validCrop ?? signatureCrop,
        nextRequestAt: null,
        deliveries: safeDeliveries,
      };
    }
    return { quantity: null, crop: null, nextRequestAt: validNext, deliveries: safeDeliveries };
  };
  return {
    bunny: one(saved?.bunny, 'carrot'),
    duck: one(saved?.duck, 'strawberry'),
  };
};

const repairedPetCare = (
  saved: GameSaveSnapshot['petCare'] | undefined,
): GameSaveSnapshot['petCare'] => {
  const stat = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.min(100, value))
      : 100;
  return {
    hunger: stat(saved?.hunger),
    cleanliness: stat(saved?.cleanliness),
    energy: stat(saved?.energy),
    mood: stat(saved?.mood),
    updatedAt:
      typeof saved?.updatedAt === 'number' &&
      Number.isFinite(saved.updatedAt) &&
      saved.updatedAt >= 0
        ? saved.updatedAt
        : Date.now(),
  };
};

const repairedDaily = (
  saved: GameSaveSnapshot['daily'] | undefined,
): GameSaveSnapshot['daily'] => {
  const record: Record<string, unknown> = isRecord(saved) ? saved : {};
  const progress: Record<string, unknown> = isRecord(record.taskProgress)
    ? record.taskProgress
    : {};
  const count = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return {
    date:
      typeof record.date === 'string' && record.date.length > 0 ? record.date : new Date().toDateString(),
    giftClaimed: record.giftClaimed === true,
    taskProgress: {
      water: count(progress.water),
      harvest: count(progress.harvest),
      care: count(progress.care),
    },
  };
};

const repairedCellArray = (value: unknown): GardenCell[] => {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const cells: GardenCell[] = [];
  for (const cell of value) {
    if (!isRecord(cell) || !Number.isInteger(cell.col) || !Number.isInteger(cell.row)) continue;
    if (!isGardenCell(cell)) continue;
    const { col, row } = cell;
    const key = `${col},${row}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cells.push({ col, row });
  }
  return cells;
};

const repairedFenceArray = (value: unknown): GardenFencePlacement[] => {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const fences: GardenFencePlacement[] = [];
  for (const fence of value) {
    if (!isRecord(fence) || !Number.isInteger(fence.col) || !Number.isInteger(fence.row)) continue;
    const orientation = fence.orientation;
    if (orientation !== 'horizontal' && orientation !== 'vertical') continue;
    if (!isGardenCell(fence)) continue;
    const { col, row } = fence;
    const key = `${col},${row}`;
    if (seen.has(key)) continue;
    seen.add(key);
    fences.push({ col, row, orientation });
  }
  return fences;
};

const repairedStringList = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((entry): entry is string => typeof entry === 'string'))];
};

const repairedPlayer = (value: unknown): GameSaveSnapshot['player'] => {
  const record = isRecord(value) ? value : {};
  return {
    col:
      typeof record.col === 'number' && Number.isFinite(record.col)
        ? Math.max(0, Math.min(GARDEN_COLS, record.col))
        : 7.5,
    row:
      typeof record.row === 'number' && Number.isFinite(record.row)
        ? Math.max(0, Math.min(GARDEN_ROWS, record.row))
        : 4.5,
  };
};

const normalizeGameSaveSnapshot = (value: unknown): GameSaveSnapshot | null => {
  if (!isGameSaveSnapshot(value)) return null;
  const record = value as unknown as Record<string, unknown>;
  const settingsRecord = isRecord(record.settings) ? record.settings : {};
  const fertilizerRecord = isRecord(record.fertilizerInventory) ? record.fertilizerInventory : {};
  const placedRecord = isRecord(record.placedDecorations) ? record.placedDecorations : {};
  // Decoration ids are catalog-checked by the store merge on install; here we only keep the
  // structural string-or-null shape (also avoids importing asset modules into sync code).
  const placedSpot = (fallback: string | null): string | null => {
    if (typeof fallback === 'string' && fallback.length > 0) return fallback;
    return null;
  };
  return {
    ...value,
    coins: repairedNonNegativeInt(record.coins, 0),
    gems: repairedNonNegativeInt(record.gems, 0),
    level: repairedLevel(record.level),
    xp: repairedNonNegativeInt(record.xp, 0),
    walkFrame: repairedNonNegativeInt(record.walkFrame, 0),
    soilInventory: repairedNonNegativeInt(record.soilInventory, 0),
    fenceInventory: repairedNonNegativeInt(record.fenceInventory, 0),
    goldenCarrots: repairedNonNegativeInt(record.goldenCarrots, 0),
    eventTickets: repairedNonNegativeInt(record.eventTickets, 0),
    fertilizerInventory: {
      basic: repairedNonNegativeInt(fertilizerRecord.basic, 0),
      super: repairedNonNegativeInt(fertilizerRecord.super, 0),
    },
    seeds: repairedCropCounts(record.seeds, {
      carrot: 0,
      daisy: 0,
      strawberry: 0,
      sunflower: 0,
      cabbage: 0,
      corn: 0,
      eggplant: 0,
      pumpkin: 0,
      watermelon: 0,
      pineapple: 0,
    }) as GameSaveSnapshot['seeds'],
    harvests: repairedCropCounts(record.harvests, {
      carrot: 0,
      daisy: 0,
      strawberry: 0,
      sunflower: 0,
      cabbage: 0,
      corn: 0,
      eggplant: 0,
      pumpkin: 0,
      watermelon: 0,
      pineapple: 0,
    }) as GameSaveSnapshot['harvests'],
    plots: mergeSavedPlots(createEmptyPlots(), (value as Partial<GameSaveSnapshot>).plots),
    gardenSoilTiles: repairedCellArray(record.gardenSoilTiles),
    placedGardenFences: repairedFenceArray(record.placedGardenFences),
    unlockedCells: repairedCellArray(record.unlockedCells),
    removedObstacles: repairedStringList(record.removedObstacles),
    expandedParcels: repairedStringList(record.expandedParcels),
    stallPositions: normalizeStallPositions(record.stallPositions),
    farmLot: normalizeFarmLotSave(record.farmLot),
    fishing: normalizeFishingProgress(record.fishing),
    newYear: sanitizeNewYearProgress(record.newYear),
    appliedFriendGiftIds: repairedStringList(record.appliedFriendGiftIds),
    selectedCapybara: normalizeSavedCapybaraType(
      (value as Partial<GameSaveSnapshot>).selectedCapybara,
      Object.prototype.hasOwnProperty.call(value, 'selectedCapybara'),
    ),
    ownedHeroes: repairedStringList(record.ownedHeroes).filter(
      (id): id is HeroId => (HERO_FOLDERS as readonly string[]).includes(id),
    ),
    selectedHero:
      typeof record.selectedHero === 'string' &&
      (HERO_FOLDERS as readonly string[]).includes(record.selectedHero) &&
      repairedStringList(record.ownedHeroes).includes(record.selectedHero)
        ? record.selectedHero as HeroId
        : null,
    player: repairedPlayer(record.player),
    facing: (['up', 'down', 'left', 'right'] as const).includes(
      value.facing as 'up' | 'down' | 'left' | 'right',
    )
      ? value.facing
      : 'down',
    selectedSeed: CROP_TYPES_LIST.includes(value.selectedSeed)
      ? value.selectedSeed
      : 'carrot',
    ownedOutfits: repairedStringList(record.ownedOutfits).filter(
      (id) => getWardrobeItem(id) !== undefined,
    ),
    girlOwnedOutfits: repairedStringList(record.girlOwnedOutfits).filter(
      (id) => getGirlWardrobeItem(id) !== undefined,
    ),
    girlEquippedOutfits: sanitizeGirlEquippedOutfits(
      (value as Partial<GameSaveSnapshot>).girlEquippedOutfits,
    ),
    ownedDecorations: repairedStringList(record.ownedDecorations),
    equippedOutfits: sanitizeEquippedOutfits(
      (value as Partial<GameSaveSnapshot>).equippedOutfits,
    ),
    placedDecorations: {
      wallpapers: placedSpot(placedRecord.wallpapers as string | null),
      floors: placedSpot(placedRecord.floors as string | null),
      rugs: placedSpot(placedRecord.rugs as string | null),
      lamps: placedSpot(placedRecord.lamps as string | null),
      plants: placedSpot(placedRecord.plants as string | null),
      paintings: placedSpot(placedRecord.paintings as string | null),
      furniture: placedSpot(placedRecord.furniture as string | null),
    },
    animalRequests: repairedAnimalRequests(
      (value as Partial<GameSaveSnapshot>).animalRequests,
    ),
    petCare: repairedPetCare((value as Partial<GameSaveSnapshot>).petCare),
    daily: repairedDaily((value as Partial<GameSaveSnapshot>).daily),
    settings: {
      musicEnabled:
        typeof settingsRecord.musicEnabled === 'boolean' ? settingsRecord.musicEnabled : true,
      soundEnabled:
        typeof settingsRecord.soundEnabled === 'boolean' ? settingsRecord.soundEnabled : true,
      musicVolume:
        typeof settingsRecord.musicVolume === 'number' &&
        Number.isFinite(settingsRecord.musicVolume)
          ? Math.max(0, Math.min(1, settingsRecord.musicVolume))
          : DEFAULT_MUSIC_VOLUME,
      christmasThemeEnabled:
        typeof settingsRecord.christmasThemeEnabled === 'boolean'
          ? settingsRecord.christmasThemeEnabled
          : true,
    },
  };
};

const compareAndSetSave = async (
  expectedSave: Json | null,
  newSave: GameSaveSnapshot,
) => {
  const { data, error } = await getSupabaseClient().rpc('sync_player_save', {
    p_expected_save: expectedSave,
    p_new_save: newSave,
  });
  if (error) throw new Error(`Could not sync the garden save: ${error.message}`);
  return data === true;
};

const rememberSyncedSave = async (userId: string, save: GameSaveSnapshot) => {
  lastSyncedSaves.set(userId, save);
  await AsyncStorage.setItem(syncedSaveStorageKey(userId), JSON.stringify(save));
};

const forgetSyncedSave = async (userId: string) => {
  lastSyncedSaves.delete(userId);
  await AsyncStorage.removeItem(syncedSaveStorageKey(userId));
};

export const getLastSyncedSave = async (userId: string): Promise<GameSaveSnapshot | null> => {
  const cached = lastSyncedSaves.get(userId);
  if (cached) return cached;
  const serialized = await AsyncStorage.getItem(syncedSaveStorageKey(userId));
  if (!serialized) return null;
  try {
    const save = normalizeGameSaveSnapshot(JSON.parse(serialized));
    if (save) lastSyncedSaves.set(userId, save);
    return save;
  } catch {
    return null;
  }
};

// Keeps a copy of local progress before the cloud save replaces it. Failure here must not block
// sync, but it is logged so the loss is visible when debugging.
const backupLocalSave = async (userId: string, save: GameSaveSnapshot) => {
  try {
    const { error } = await getSupabaseClient()
      .from('player_save_backups')
      .insert({ user_id: userId, origin: 'local', save: save as unknown as Json });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.warn('Unable to back up local garden progress before replacing it.', error);
  }
};

// Mirrors a guard-dog collection that the server applied to this account's save, so the sync
// baseline matches the cloud for that plot and the next sync does not treat it as a conflict.
export const applyGuardDogCollectionToSyncedSave = async (
  userId: string,
  plotKey: string,
  crop: GameSaveSnapshot['plots'][string]['crop'],
  collectedAt: string,
) => {
  const baseline = await getLastSyncedSave(userId);
  const plot = baseline?.plots[plotKey];
  if (!baseline || !plot || !crop) return;
  const clearedPlot = clearFriendCollectedPlot(plot, crop, collectedAt);
  if (clearedPlot === plot) return;
  await rememberSyncedSave(userId, { ...baseline, plots: { ...baseline.plots, [plotKey]: clearedPlot } });
};

// Call after the server changed this account's save directly (feed the guard dog, collect a
// friend's crop, send a gift). The change is already applied locally, so the new cloud snapshot
// becomes the baseline; otherwise the next sync would treat the server's own write as a
// conflicting remote edit and discard local progress made since the last sync.
export const refreshSyncedSaveBaseline = async (userId: string) => {
  try {
    const cloudSave = await fetchCloudSave(userId);
    if (cloudSave) await rememberSyncedSave(userId, cloudSave.save);
  } catch (error) {
    // The server change already succeeded; keep the previous baseline and let the next sync retry.
    console.warn('Unable to refresh the account save baseline.', error);
  }
};

const fetchCloudSave = async (userId: string): Promise<CloudSaveRow | null> => {
  const { data, error } = await getSupabaseClient()
    .from('player_saves')
    .select('save, save_version')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load account progress: ${error.message}`);
  if (!data) return null;
  if (data.save_version !== 1) {
    throw new Error(`Account progress uses an unsupported version (${data.save_version}).`);
  }
  const save = normalizeGameSaveSnapshot(data.save);
  if (!save) {
    throw new Error('The account progress is not a valid garden snapshot.');
  }
  return { save, rawSave: data.save, save_version: data.save_version };
};

export const prepareAccountSave = async (
  userId: string,
): Promise<SaveSyncResult> => {
  const previousOwnerId = await getActiveSaveAccountId();
  const knownBaseline = await getLastSyncedSave(userId);
  if (previousOwnerId === userId && knownBaseline) {
    return syncCurrentGameSave(userId, knownBaseline);
  }

  const deviceId = await getDeviceId();
  let guestSave: GameSaveSnapshot | null = null;
  if (!previousOwnerId) {
    guestSave = getGameSaveSnapshot();
    await writeDeviceGameSave(deviceId, guestSave);
  }

  const cloudSave = await fetchCloudSave(userId);
  await setActiveSaveAccountId(userId);
  if (cloudSave) {
    // Same account but no record of what was last synced (e.g. first launch after this update):
    // local progress may be unsynced, so keep a copy before the cloud save replaces it.
    let discardedLocalChanges = false;
    if (previousOwnerId === userId) {
      const localSave = getGameSaveSnapshot();
      if (!areSavesEqual(cloudSave.save, localSave)) {
        await backupLocalSave(userId, localSave);
        discardedLocalChanges = true;
      }
    }
    await installGameSaveSnapshot(cloudSave.save);
    await rememberSyncedSave(userId, cloudSave.save);
    return { kind: 'synced', snapshot: cloudSave.save, discardedLocalChanges };
  }

  let initialSave: GameSaveSnapshot;
  if (previousOwnerId === userId) {
    initialSave = getGameSaveSnapshot();
  } else if (previousOwnerId === null && guestSave) {
    initialSave = guestSave;
  } else {
    useGameStore.getState().resetSave();
    initialSave = getGameSaveSnapshot();
  }

  if (!(await compareAndSetSave(null, initialSave))) {
    const racedCloudSave = await fetchCloudSave(userId);
    if (!racedCloudSave) throw new Error('The account save changed while it was being initialized.');
    await installGameSaveSnapshot(racedCloudSave.save);
    await rememberSyncedSave(userId, racedCloudSave.save);
    return { kind: 'synced', snapshot: racedCloudSave.save };
  }
  await installGameSaveSnapshot(initialSave);
  await rememberSyncedSave(userId, initialSave);
  return { kind: 'synced', snapshot: initialSave };
};

export const syncCurrentGameSave = async (
  userId: string,
  expectedSave: GameSaveSnapshot,
): Promise<SaveSyncResult> => {
  const localSave = getGameSaveSnapshot();
  const cloudSave = await fetchCloudSave(userId);
  const resolution = resolveSaveForSync({
    localSave,
    cloudSave: cloudSave?.save ?? null,
    baselineSave: expectedSave,
  });
  if (resolution.kind === 'restore-cloud') {
    // Local differs from both the last synced save and the cloud, so both sides changed.
    const localChanged = !areSavesEqual(localSave, expectedSave);
    if (localChanged) await backupLocalSave(userId, localSave);
    await installGameSaveSnapshot(resolution.snapshot);
    await rememberSyncedSave(userId, resolution.snapshot);
    return { kind: 'synced', snapshot: resolution.snapshot, discardedLocalChanges: localChanged };
  }
  if (cloudSave && areSavesEqual(cloudSave.save, resolution.snapshot)) {
    await rememberSyncedSave(userId, cloudSave.save);
    return { kind: 'synced', snapshot: cloudSave.save };
  }
  const expected = cloudSave?.rawSave ?? null;
  if (!(await compareAndSetSave(expected, resolution.snapshot))) {
    const latestCloudSave = await fetchCloudSave(userId);
    if (!latestCloudSave) throw new Error('Account progress disappeared during synchronization.');
    await installGameSaveSnapshot(latestCloudSave.save);
    await rememberSyncedSave(userId, latestCloudSave.save);
    return { kind: 'synced', snapshot: latestCloudSave.save };
  }
  await rememberSyncedSave(userId, resolution.snapshot);
  return { kind: 'synced', snapshot: resolution.snapshot };
};

export const getSyncedCloudSave = async (userId: string): Promise<Json> => {
  let baselineSave = await getLastSyncedSave(userId);
  if (!baselineSave) {
    baselineSave = (await prepareAccountSave(userId)).snapshot;
  }
  const syncResult = await syncCurrentGameSave(userId, baselineSave);
  return syncResult.snapshot;
};

// Debounced cloud autosync for gameplay changes. This must run from the app
// root: the menu's AccountPanel unmounts while the garden is open, and a
// subscription tied to it never pushes progress made during play (rod
// purchases, catches, coins, crops) until the player returns to the menu or
// relaunches. Switching devices in between installs the older cloud save on
// the new device, so the unsynced progress appears to have vanished.
export const useAccountSaveAutosync = (userId: string | null | undefined) => {
  useEffect(() => {
    if (!userId) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useGameStore.subscribe(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void (async () => {
          // No baseline yet: prepareAccountSave (sign-in / menu mount) owns
          // the first sync and decides local-vs-cloud. Never push blindly.
          const baseline = await getLastSyncedSave(userId);
          if (!baseline) return;
          try {
            await syncCurrentGameSave(userId, baseline);
          } catch (error) {
            console.warn('Account progress autosync failed; will retry on the next change.', error);
          }
        })();
      }, 900);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [userId]);
};

export const prepareGuestSave = async () => {
  const deviceId = await getDeviceId();
  const guestSave = await readDeviceGameSave(deviceId);
  const activeAccountId = await getActiveSaveAccountId();
  if (activeAccountId) await forgetSyncedSave(activeAccountId);
  if (guestSave) {
    await installGameSaveSnapshot(guestSave);
  } else if (activeAccountId) {
    useGameStore.getState().resetSave();
    const initialSave = getGameSaveSnapshot();
    await writeDeviceGameSave(deviceId, initialSave);
    await installGameSaveSnapshot(initialSave);
  } else {
    await writeDeviceGameSave(deviceId, getGameSaveSnapshot());
  }
  await setActiveSaveAccountId(null);
};
