import { Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { Asset } from 'expo-asset';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Font from 'expo-font';
import { INTRO_VOICE_SOURCE, OPENING_IMAGE_SOURCES } from './openingAssets';
import { isValidPersistedSave } from './openingRules';
import {
  GAME_SAVE_STORAGE_KEY,
  getSaveLoadError,
  useGameStore,
} from './gameStore';
import { preloadSoundEffects, whenSoundEffectsLoaded } from './soundEffects';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

// All of the opening sequence's real work, run concurrently from app start
// (loading already happens underneath the B-rad intro). Every task resolves
// rather than rejects: a failed asset or a silent server must never wedge
// the game on the loading screen — only a corrupt local save blocks entry,
// and even then only until Retry succeeds.

const IMAGE_TIMEOUT_MS = 8000;

async function loadImageSource(source: number): Promise<void> {
  const load = (async () => {
    try {
      const asset = Asset.fromModule(source);
      await asset.downloadAsync();
      const uri = asset.uri || Image.resolveAssetSource(source)?.uri;
      if (uri) await Image.prefetch(uri).catch(() => false);
    } catch (error) {
      console.error('Unable to preload an opening image.', error);
    }
  })();
  await Promise.race([
    load,
    new Promise<void>((resolve) => setTimeout(resolve, IMAGE_TIMEOUT_MS)),
  ]);
}

// Starts every opening image at once. Each returned promise resolves when
// its image is ready (or timed out); onImageDone fires exactly once per
// image so the caller can count progress. The first four promises are the
// intro images.
export function startOpeningImagePreload(
  onImageDone: (index: number) => void,
): Promise<void>[] {
  return OPENING_IMAGE_SOURCES.map(async (source, index) => {
    await loadImageSource(source);
    onImageDone(index);
  });
}

export function createIntroVoicePlayer(): AudioPlayer {
  const player = createAudioPlayer(INTRO_VOICE_SOURCE);
  player.loop = false;
  return player;
}

export function waitForPlayerLoaded(player: AudioPlayer, timeoutMs = 8000): Promise<boolean> {
  if (player.isLoaded) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      subscription.remove();
      resolve(value);
    };
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (status.isLoaded) finish(true);
    });
    if (player.isLoaded) finish(true);
    setTimeout(() => finish(false), timeoutMs);
  });
}

// The app ships no custom fonts today; the empty map resolves immediately
// and keeps the fonts step honest if font files are ever added.
export async function preloadFonts(): Promise<void> {
  try {
    await Font.loadAsync({});
  } catch (error) {
    console.error('Unable to load opening fonts.', error);
  }
}

export async function preloadSoundBank(): Promise<void> {
  preloadSoundEffects();
  await whenSoundEffectsLoaded();
}

function waitForSaveHydration(timeoutMs = 6000): Promise<boolean> {
  if (useGameStore.persist.hasHydrated()) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      // Let zustand's post-rehydration callback (which records load errors)
      // run before the read below.
      setTimeout(() => resolve(value), 0);
    };
    const unsubscribe = useGameStore.persist.onFinishHydration(() => finish(true));
    setTimeout(() => finish(useGameStore.persist.hasHydrated()), timeoutMs);
  });
}

// True when the local save loaded (or there is none yet — a fresh install).
// False means the stored save is corrupt/unreadable: the caller must show
// Retry and must NOT write anything over it.
export async function checkLocalSave(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(GAME_SAVE_STORAGE_KEY);
    if (!isValidPersistedSave(raw)) return false;
    if (!(await waitForSaveHydration())) return false;
    if (getSaveLoadError()) return false;
    return true;
  } catch (error) {
    console.error('Unable to verify the garden save.', error);
    return false;
  }
}

export async function retryLocalSave(): Promise<boolean> {
  try {
    await useGameStore.persist.rehydrate();
  } catch {
    // Fall through: the re-check below reports the outcome.
  }
  return checkLocalSave();
}

export type ServerCheckResult = {
  maintenance: boolean;
  serverTimeMs: number | null;
  // serverTimeMs - device time at reply; 0 when no server time was learned.
  offsetMs: number;
  online: boolean;
};

const OFFLINE_RESULT: ServerCheckResult = {
  maintenance: false,
  serverTimeMs: null,
  offsetMs: 0,
  online: false,
};

export const SERVER_CHECK_TIMEOUT_MS = 8000;

// Session + server time + maintenance flag, in one shot, against an 8 s
// budget. Offline, unconfigured, timed out, or erroring all resolve to
// "continue with the local save" — none of them is maintenance; only an
// explicit flag from the server is.
export async function checkServerStatus(
  timeoutMs = SERVER_CHECK_TIMEOUT_MS,
): Promise<ServerCheckResult> {
  if (!isSupabaseConfigured()) return OFFLINE_RESULT;

  const work = (async (): Promise<ServerCheckResult> => {
    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false || net.isInternetReachable === false) {
        return OFFLINE_RESULT;
      }
    } catch {
      // NetInfo unavailable: let the server race below decide.
    }

    const client = getSupabaseClient();
    const sessionPromise = (async () => {
      try {
        return await client.auth.getSession();
      } catch {
        return null;
      }
    })();
    const statusPromise = (async () => {
      try {
        return await client.rpc('get_server_status');
      } catch {
        return null;
      }
    })();
    const [, statusResult] = await Promise.all([sessionPromise, statusPromise]);

    const row = statusResult && !statusResult.error ? statusResult.data?.[0] : undefined;
    const parsed = row?.server_time ? Date.parse(row.server_time) : NaN;
    const serverTimeMs = Number.isFinite(parsed) ? parsed : null;
    return {
      maintenance: row?.maintenance === true,
      serverTimeMs,
      offsetMs: serverTimeMs === null ? 0 : serverTimeMs - Date.now(),
      online: true,
    };
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<ServerCheckResult>((resolve) => {
    timer = setTimeout(() => resolve(OFFLINE_RESULT), timeoutMs);
  });
  try {
    return await Promise.race([work, timeout]);
  } catch (error) {
    console.error('Unable to check the server status.', error);
    return OFFLINE_RESULT;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
