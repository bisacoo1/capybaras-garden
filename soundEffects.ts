import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useGameStore } from './gameStore';

const SOUND_EFFECTS = {
  animal_request: require('./assets/audio/sfx/animal_request.wav'),
  bath_bubbles: require('./assets/audio/sfx/bath_bubbles.wav'),
  button_tap: require('./assets/audio/sfx/button_tap.wav'),
  buy: require('./assets/audio/sfx/buy.wav'),
  cuddle: require('./assets/audio/sfx/cuddle.wav'),
  countdown_tick: require('./assets_new/capybara_newyear/sfx/countdown_tick.wav'),
  daily_reward: require('./assets/audio/sfx/daily_reward.wav'),
  door: require('./assets/audio/sfx/door.wav'),
  eat: require('./assets/audio/sfx/eat.wav'),
  equip_outfit: require('./assets/audio/sfx/equip_outfit.wav'),
  error: require('./assets/audio/sfx/error.wav'),
  firework_boom: require('./assets/audio/sfx/firework_boom.wav'),
  fishing_bite: require('./assets_new/capybara_fishing/sfx/bite.wav'),
  fishing_cast: require('./assets_new/capybara_fishing/sfx/cast.wav'),
  fishing_catch: require('./assets_new/capybara_fishing/sfx/catch.wav'),
  fishing_escape: require('./assets_new/capybara_fishing/sfx/escape.wav'),
  fishing_rare_catch: require('./assets_new/capybara_fishing/sfx/rare_catch.wav'),
  fishing_reel: require('./assets_new/capybara_fishing/sfx/reel.wav'),
  fishing_splash: require('./assets_new/capybara_fishing/sfx/splash.wav'),
  fishing_upgrade: require('./assets_new/capybara_fishing/sfx/upgrade.wav'),
  friendship_up: require('./assets/audio/sfx/friendship_up.wav'),
  friend_added: require('./assets/audio/sfx/friend_added.wav'),
  gift_open: require('./assets/audio/sfx/gift_open.wav'),
  gift_send: require('./assets/audio/sfx/gift_send.wav'),
  harvest: require('./assets/audio/sfx/harvest.wav'),
  level_up: require('./assets/audio/sfx/level_up.wav'),
  midnight_jingle: require('./assets_new/capybara_newyear/sfx/midnight_jingle.wav'),
  panel_close: require('./assets/audio/sfx/panel_close.wav'),
  panel_open: require('./assets/audio/sfx/panel_open.wav'),
  place_decoration: require('./assets/audio/sfx/place_decoration.wav'),
  plant: require('./assets/audio/sfx/plant.wav'),
  plow: require('./assets_new/farm_lot/sfx/plow.wav'),
  request_complete: require('./assets/audio/sfx/request_complete.wav'),
  rinse: require('./assets/audio/sfx/rinse.wav'),
  snow_scrape: require('./assets_new/farm_lot/xmas/sfx/snow_scrape.wav'),
  sleep: require('./assets/audio/sfx/sleep.wav'),
  snowman_tap: require('./assets/audio/sfx/snowman_tap.wav'),
  star_pass_level_up: require('./assets/starpass/sfx/level_up.mp3'),
  unlock_premium: require('./assets/starpass/sfx/unlock_premium.mp3'),
  torotot: require('./assets_new/capybara_newyear/sfx/torotot.wav'),
  tractor_engine_loop: require('./assets_new/farm_lot/sfx/tractor_engine_loop.wav'),
  truck_engine_loop: require('./assets_new/farm_lot/xmas/sfx/truck_engine_loop.wav'),
  wake_up: require('./assets/audio/sfx/wake_up.wav'),
  walk_1: require('./assets/audio/sfx/walk_1.wav'),
  walk_2: require('./assets/audio/sfx/walk_2.wav'),
  water: require('./assets/audio/sfx/water.wav'),
  wave_hello: require('./assets/audio/sfx/wave_hello.wav'),
} as const;

export type SoundEffectName = keyof typeof SOUND_EFFECTS;

const players: Partial<Record<SoundEffectName, AudioPlayer>> = {};
const playRequests: Partial<Record<SoundEffectName, number>> = {};
let nextPlayRequest = 0;
let nextFootstep = 0;

export function preloadSoundEffects() {
  for (const [name, source] of Object.entries(SOUND_EFFECTS) as [
    SoundEffectName,
    (typeof SOUND_EFFECTS)[SoundEffectName],
  ][]) {
    if (!players[name]) players[name] = createAudioPlayer(source);
  }
}

// Resolves true once every preloaded player reports loaded, false on timeout
// (used by the opening sequence's progress bar; playback itself is best-effort).
export function whenSoundEffectsLoaded(timeoutMs = 8000): Promise<boolean> {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const check = () => {
      const all = Object.values(players);
      if (all.length > 0 && all.every((player) => player?.isLoaded)) {
        resolve(true);
        return;
      }
      if (Date.now() >= deadline) {
        resolve(false);
        return;
      }
      setTimeout(check, 100);
    };
    check();
  });
}

export function stopSoundEffect(name: SoundEffectName) {
  const player = players[name];
  if (!player) return;
  playRequests[name] = ++nextPlayRequest;
  player.loop = false;
  player.pause();
  if (player.isLoaded) {
    void player.seekTo(0).catch((error: unknown) => {
      console.error(`Unable to reset the ${name} sound effect.`, error);
    });
  }
}

export function stopAllSoundEffects() {
  for (const name of Object.keys(SOUND_EFFECTS) as SoundEffectName[]) {
    stopSoundEffect(name);
  }
}

function playEffect(name: SoundEffectName, loop: boolean) {
  if (!useGameStore.getState().settings.soundEnabled) return;
  const player = players[name];
  if (!player) return;
  const request = (playRequests[name] = ++nextPlayRequest);
  player.loop = loop;
  const playFromStart = () => {
    if (
      playRequests[name] !== request ||
      players[name] !== player ||
      !useGameStore.getState().settings.soundEnabled
    ) {
      return;
    }
    void player.seekTo(0).then(() => {
      if (
        playRequests[name] === request &&
        players[name] === player &&
        useGameStore.getState().settings.soundEnabled
      ) {
        player.play();
      }
    }).catch((error: unknown) => {
      console.error(`Unable to play the ${name} sound effect.`, error);
    });
  };

  if (player.isLoaded) {
    playFromStart();
    return;
  }

  const subscription = player.addListener('playbackStatusUpdate', (status) => {
    if (!status.isLoaded) return;
    subscription.remove();
    playFromStart();
  });
  if (player.isLoaded) {
    subscription.remove();
    playFromStart();
  }
}

export function playSoundEffect(name: SoundEffectName) {
  playEffect(name, false);
}

export function playActionSoundEffect(name: SoundEffectName, actionDurationMs: number) {
  const durationSeconds = players[name]?.duration ?? 0;
  playEffect(name, durationSeconds > 0 && actionDurationMs > durationSeconds * 1000);
}

export function startLoopingSoundEffect(name: SoundEffectName) {
  playEffect(name, true);
}

export function playFootstep() {
  playSoundEffect(nextFootstep === 0 ? 'walk_1' : 'walk_2');
  nextFootstep = nextFootstep === 0 ? 1 : 0;
}

export function disposeSoundEffects() {
  for (const name of Object.keys(SOUND_EFFECTS) as SoundEffectName[]) {
    const player = players[name];
    if (!player) continue;
    playRequests[name] = ++nextPlayRequest;
    player.loop = false;
    player.pause();
    player.remove();
    delete players[name];
  }
}
