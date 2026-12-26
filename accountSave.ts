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
import type { GardenCell, GardenFencePlacement } from './gameRules';
import { normalizeStallPositions } from './gameRules';
import { isFarmLotSave, normalizeFarmLotSave } from './farmLotRules';
import {
  normalizeSavedCapybaraType,
  sanitizeGirlEquippedOutfits,
} from './girlWardrobe';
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
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');
const isNonNegativeInteger = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isGardenCellArray = (value: unknown): value is GardenCell[] =>
  Array.isArray(value) &&
  value.every(
    (cell) =>
      isRecord(cell) &&
      Number.isInteger(cell.col) &&
      Number.isInteger(cell.row) &&
      Number(cell.col) >= 0 &&
      Number(cell.col) < 16 &&
      Number(cell.row) >= 0 &&
      Number(cell.row) < 9,
  );
const isGardenFencePlacementArray = (value: unknown): value is GardenFencePlacement[] =>
  Array.isArray(value) &&
  value.every(
    (fence) =>
      isRecord(fence) &&
      Number.isInteger(fence.col) &&
      Number.isInteger(fence.row) &&
      Number(fence.col) >= 0 &&
      Number(fence.col) < 16 &&
      Number(fence.row) >= 0 &&
      Number(fence.row) < 9 &&
      (fence.orientation === 'horizontal' || fence.orientation === 'vertical'),
  );
const hasNumericValues = (value: unknown) =>
  isRecord(value) && Object.values(value).every(isFiniteNumber);
const isGameSaveSnapshot = (value: unknown): value is GameSaveSnapshot => {
  if (!isRecord(value)) return false;
  const crops = ['carrot', 'daisy', 'strawberry', 'sunflower'];
  const directions = ['up', 'down', 'left', 'right'];
  const plotsValid =
    isRecord(value.plots) &&
    Object.values(value.plots).every(
      (plot) =>
        isRecord(plot) &&
        (plot.crop === null || crops.includes(String(plot.crop))) &&
        [0, 1, 2].includes(Number(plot.stage)) &&
        (plot.wateredUntil === null || isFiniteNumber(plot.wateredUntil)) &&
        (plot.fertilizer === undefined ||
          plot.fertilizer === null ||
          plot.fertilizer === 'basic' ||
          plot.fertilizer === 'super') &&
        (plot.growthDuration === undefined ||
          plot.growthDuration === null ||
          (isFiniteNumber(plot.growthDuration) && plot.growthDuration >= 0)) &&
        (plot.isGolden === undefined || typeof plot.isGolden === 'boolean'),
    );
  const daily = isRecord(value.daily) ? value.daily : null;
  const petCare = isRecord(value.petCare) ? value.petCare : null;
  const requests = isRecord(value.animalRequests) ? value.animalRequests : null;
  const settings = isRecord(value.settings) ? value.settings : null;
  const player = isRecord(value.player) ? value.player : null;
  const outfits = isRecord(value.equippedOutfits) ? value.equippedOutfits : null;
  const girlOutfits = isRecord(value.girlEquippedOutfits) ? value.girlEquippedOutfits : null;
  const placements = isRecord(value.placedDecorations) ? value.placedDecorations : null;
  const fertilizerInventory = isRecord(value.fertilizerInventory)
    ? value.fertilizerInventory
    : null;

  return (
    ['coins', 'gems', 'level', 'xp', 'walkFrame'].every((key) => isFiniteNumber(value[key])) &&
    (value.soilInventory === undefined || isNonNegativeInteger(value.soilInventory)) &&
    (value.fenceInventory === undefined || isNonNegativeInteger(value.fenceInventory)) &&
    (value.goldenCarrots === undefined || isNonNegativeInteger(value.goldenCarrots)) &&
    (value.eventTickets === undefined || isNonNegativeInteger(value.eventTickets)) &&
    (value.fertilizerInventory === undefined ||
      (fertilizerInventory !== null &&
        ['basic', 'super'].every((type) =>
          isNonNegativeInteger(fertilizerInventory[type]),
        ))) &&
    (value.gardenSoilTiles === undefined || isGardenCellArray(value.gardenSoilTiles)) &&
    (value.placedGardenFences === undefined ||
      isGardenFencePlacementArray(value.placedGardenFences)) &&
    (value.unlockedCells === undefined || isGardenCellArray(value.unlockedCells)) &&
    (value.removedObstacles === undefined || isStringArray(value.removedObstacles)) &&
    (value.expandedParcels === undefined || isStringArray(value.expandedParcels)) &&
    (value.farmLot === undefined || isFarmLotSave(value.farmLot)) &&
    hasNumericValues(value.seeds) &&
    hasNumericValues(value.harvests) &&
    plotsValid &&
    player !== null &&
    isFiniteNumber(player.col) &&
    isFiniteNumber(player.row) &&
    directions.includes(String(value.facing)) &&
    crops.includes(String(value.selectedSeed)) &&
    settings !== null &&
    typeof settings.musicEnabled === 'boolean' &&
    typeof settings.soundEnabled === 'boolean' &&
    (settings.christmasThemeEnabled === undefined ||
      typeof settings.christmasThemeEnabled === 'boolean') &&
    (settings.musicVolume === undefined ||
      (isFiniteNumber(settings.musicVolume) &&
        settings.musicVolume >= 0 &&
        settings.musicVolume <= 1)) &&
    isStringArray(value.ownedOutfits) &&
    (value.selectedCapybara === undefined ||
      value.selectedCapybara === null ||
      value.selectedCapybara === 'boy' ||
      value.selectedCapybara === 'girl') &&
    (value.girlOwnedOutfits === undefined || isStringArray(value.girlOwnedOutfits)) &&
    (value.girlEquippedOutfits === undefined ||
      (girlOutfits !== null &&
        ['dress', 'accessory', 'head'].every(
          (slot) => girlOutfits[slot] === null || typeof girlOutfits[slot] === 'string',
        ))) &&
    isStringArray(value.ownedDecorations) &&
    outfits !== null &&
    ['body', 'neck', 'face', 'head'].every(
      (slot) => outfits[slot] === null || typeof outfits[slot] === 'string',
    ) &&
    placements !== null &&
    ['wallpapers', 'floors', 'rugs', 'lamps', 'plants', 'paintings', 'furniture'].every(
      (spot) => placements[spot] === null || typeof placements[spot] === 'string',
    ) &&
    requests !== null &&
    ['bunny', 'duck'].every(
      (animal) =>
        isRecord(requests[animal]) &&
        (requests[animal].quantity === null || isFiniteNumber(requests[animal].quantity)) &&
        (requests[animal].nextRequestAt === null || isFiniteNumber(requests[animal].nextRequestAt)),
    ) &&
    petCare !== null &&
    ['hunger', 'cleanliness', 'energy', 'mood', 'updatedAt'].every((key) =>
      isFiniteNumber(petCare[key]),
    ) &&
    daily !== null &&
    typeof daily.date === 'string' &&
    typeof daily.giftClaimed === 'boolean' &&
    hasNumericValues(daily.taskProgress) &&
    (value.appliedFriendGiftIds === undefined || isStringArray(value.appliedFriendGiftIds))
  );
};

const normalizeGameSaveSnapshot = (value: unknown): GameSaveSnapshot | null => {
  if (!isGameSaveSnapshot(value)) return null;
  return {
    ...value,
    soilInventory: value.soilInventory ?? 0,
    fenceInventory: value.fenceInventory ?? 0,
    fertilizerInventory: {
      basic: value.fertilizerInventory?.basic ?? 0,
      super: value.fertilizerInventory?.super ?? 0,
    },
    plots: Object.fromEntries(
      Object.entries(value.plots).map(([key, plot]) => [
        key,
        {
          ...plot,
          fertilizer: plot.fertilizer ?? null,
          growthDuration: plot.growthDuration ?? null,
          isGolden: plot.isGolden === true,
        },
      ]),
    ),
    goldenCarrots: value.goldenCarrots ?? 0,
    eventTickets: value.eventTickets ?? 0,
    gardenSoilTiles: value.gardenSoilTiles ?? [],
    placedGardenFences: value.placedGardenFences ?? [],
    unlockedCells: value.unlockedCells ?? [],
    removedObstacles: value.removedObstacles ?? [],
    expandedParcels: value.expandedParcels ?? [],
    selectedCapybara: normalizeSavedCapybaraType(
      value.selectedCapybara,
      Object.prototype.hasOwnProperty.call(value, 'selectedCapybara'),
    ),
    girlOwnedOutfits: value.girlOwnedOutfits ?? [],
    girlEquippedOutfits: sanitizeGirlEquippedOutfits(value.girlEquippedOutfits),
    farmLot: normalizeFarmLotSave(value.farmLot),
    stallPositions: normalizeStallPositions(value.stallPositions),
    appliedFriendGiftIds: value.appliedFriendGiftIds ?? [],
    settings: {
      ...value.settings,
      musicVolume: value.settings.musicVolume ?? DEFAULT_MUSIC_VOLUME,
      christmasThemeEnabled: value.settings.christmasThemeEnabled !== false,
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
