// Stub for gameStore.ts. The Node sync tests only exercise the synced-save baseline helpers,
// which never touch the store. Any call here is a test bug, so it throws.
const unused = (name) => () => {
  throw new Error(`${name} is not available in Node tests`);
};
export const getActiveSaveAccountId = unused('getActiveSaveAccountId');
export const getDeviceId = unused('getDeviceId');
export const getGameSaveSnapshot = unused('getGameSaveSnapshot');
export const installGameSaveSnapshot = unused('installGameSaveSnapshot');
export const readDeviceGameSave = unused('readDeviceGameSave');
export const setActiveSaveAccountId = unused('setActiveSaveAccountId');
export const writeDeviceGameSave = unused('writeDeviceGameSave');
export const useGameStore = { getState: unused('useGameStore.getState') };
export const DEFAULT_MUSIC_VOLUME = 0.4;
