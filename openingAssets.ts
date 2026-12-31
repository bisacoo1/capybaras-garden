import type { LoadingArtKey } from './openingRules';

// Bundled opening-sequence artwork and sound. The alternate announcer takes
// (intro_voice_b/c) stay in assets_new/loading_assets unused unless swapped
// in here.
export const INTRO_ASSETS = {
  background: require('./assets_new/loading_assets/splash/background.png'),
  emblem: require('./assets_new/loading_assets/splash/studio_emblem.png'),
  tagline: require('./assets_new/loading_assets/splash/studio_tagline.png'),
  shine: require('./assets_new/loading_assets/splash/shine.png'),
} as const;

export const LOADING_ART: Record<LoadingArtKey, number> = {
  farm: require('./assets_new/loading_assets/loading/art_farm.png'),
  fishing: require('./assets_new/loading_assets/loading/art_fishing.png'),
  winter: require('./assets_new/loading_assets/loading/art_winter.png'),
  newyear: require('./assets_new/loading_assets/loading/art_newyear.png'),
};

export const LOADING_BAR = {
  frame: require('./assets_new/loading_assets/loading/bar_frame.png'),
  fill: require('./assets_new/loading_assets/loading/bar_fill.png'),
} as const;

export const RUNNER_FRAMES = [
  require('./assets_new/loading_assets/loading/runner_1.png'),
  require('./assets_new/loading_assets/loading/runner_2.png'),
  require('./assets_new/loading_assets/loading/runner_3.png'),
  require('./assets_new/loading_assets/loading/runner_4.png'),
] as const;

export const INTRO_VOICE_SOURCE = require('./assets_new/loading_assets/sfx/intro_voice.mp3');

// Every image the opening depends on, intro images first: the native splash
// may hide only once its four images (and the intro voice) are loaded.
export const INTRO_IMAGE_SOURCES: readonly number[] = [
  INTRO_ASSETS.background,
  INTRO_ASSETS.emblem,
  INTRO_ASSETS.tagline,
  INTRO_ASSETS.shine,
];

export const OPENING_IMAGE_SOURCES: readonly number[] = [
  ...INTRO_IMAGE_SOURCES,
  LOADING_ART.farm,
  LOADING_ART.fishing,
  LOADING_ART.winter,
  LOADING_ART.newyear,
  LOADING_BAR.frame,
  LOADING_BAR.fill,
  ...RUNNER_FRAMES,
];
