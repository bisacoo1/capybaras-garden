import type { FishingCatchId, FishingRodId } from './fishingRules';

export const FISHING_POND_ASSET = require('./assets_new/capybara_fishing/garden/pond.png');

export const FISHING_SCENE_ASSETS = {
  background: require('./assets_new/capybara_fishing/scene/pond_background.png'),
  idle: require('./assets_new/capybara_fishing/capybara/fishing_idle.png'),
  happy: require('./assets_new/capybara_fishing/capybara/fishing_happy.png'),
  girlIdle: require('./assets_new/capybara_fishing/capybara/girl_fishing_idle.png'),
  girlHappy: require('./assets_new/capybara_fishing/capybara/girl_fishing_happy.png'),
} as const;

export const FISHING_UI_ASSETS = {
  btnAlbum: require('./assets_new/capybara_fishing/ui/btn_album.png'),
  btnCast: require('./assets_new/capybara_fishing/ui/btn_cast.png'),
  btnExit: require('./assets_new/capybara_fishing/ui/btn_exit.png'),
  btnReel: require('./assets_new/capybara_fishing/ui/btn_reel.png'),
  btnUpgrade: require('./assets_new/capybara_fishing/ui/btn_upgrade.png'),
  catchCard: require('./assets_new/capybara_fishing/ui/catch_card.png'),
  albumSlot: require('./assets_new/capybara_fishing/ui/album_slot.png'),
  lock: require('./assets_new/capybara_fishing/ui/lock.png'),
  reelBar: require('./assets_new/capybara_fishing/ui/reel_bar.png'),
  reelMarker: require('./assets_new/capybara_fishing/ui/reel_marker.png'),
  reelZone: require('./assets_new/capybara_fishing/ui/reel_zone.png'),
  rodSlot: require('./assets_new/capybara_fishing/ui/rod_slot.png'),
  rodSlotEquipped: require('./assets_new/capybara_fishing/ui/rod_slot_equipped.png'),
  starFull: require('./assets_new/capybara_fishing/ui/star_full.png'),
  starEmpty: require('./assets_new/capybara_fishing/ui/star_empty.png'),
} as const;

export const FISHING_ROD_ASSETS: Record<
  FishingRodId,
  Record<'rod_cast_1' | 'rod_cast_2' | 'rod_idle' | 'rod_bite' | 'rod_reel', number>
> = {
  bamboo: {
    rod_cast_1: require('./assets_new/capybara_fishing/rods/bamboo/rod_cast_1.png'),
    rod_cast_2: require('./assets_new/capybara_fishing/rods/bamboo/rod_cast_2.png'),
    rod_idle: require('./assets_new/capybara_fishing/rods/bamboo/rod_idle.png'),
    rod_bite: require('./assets_new/capybara_fishing/rods/bamboo/rod_bite.png'),
    rod_reel: require('./assets_new/capybara_fishing/rods/bamboo/rod_reel.png'),
  },
  sturdy: {
    rod_cast_1: require('./assets_new/capybara_fishing/rods/sturdy/rod_cast_1.png'),
    rod_cast_2: require('./assets_new/capybara_fishing/rods/sturdy/rod_cast_2.png'),
    rod_idle: require('./assets_new/capybara_fishing/rods/sturdy/rod_idle.png'),
    rod_bite: require('./assets_new/capybara_fishing/rods/sturdy/rod_bite.png'),
    rod_reel: require('./assets_new/capybara_fishing/rods/sturdy/rod_reel.png'),
  },
  golden: {
    rod_cast_1: require('./assets_new/capybara_fishing/rods/golden/rod_cast_1.png'),
    rod_cast_2: require('./assets_new/capybara_fishing/rods/golden/rod_cast_2.png'),
    rod_idle: require('./assets_new/capybara_fishing/rods/golden/rod_idle.png'),
    rod_bite: require('./assets_new/capybara_fishing/rods/golden/rod_bite.png'),
    rod_reel: require('./assets_new/capybara_fishing/rods/golden/rod_reel.png'),
  },
  legendary: {
    rod_cast_1: require('./assets_new/capybara_fishing/rods/legendary/rod_cast_1.png'),
    rod_cast_2: require('./assets_new/capybara_fishing/rods/legendary/rod_cast_2.png'),
    rod_idle: require('./assets_new/capybara_fishing/rods/legendary/rod_idle.png'),
    rod_bite: require('./assets_new/capybara_fishing/rods/legendary/rod_bite.png'),
    rod_reel: require('./assets_new/capybara_fishing/rods/legendary/rod_reel.png'),
  },
};

export const FISHING_FISH_ASSETS: Record<FishingCatchId, number> = {
  minnow: require('./assets_new/capybara_fishing/fish/minnow.png'),
  tilapia: require('./assets_new/capybara_fishing/fish/tilapia.png'),
  goldfish: require('./assets_new/capybara_fishing/fish/goldfish.png'),
  catfish: require('./assets_new/capybara_fishing/fish/catfish.png'),
  koi: require('./assets_new/capybara_fishing/fish/koi.png'),
  puffer: require('./assets_new/capybara_fishing/fish/puffer.png'),
  rainbow_trout: require('./assets_new/capybara_fishing/fish/rainbow_trout.png'),
  golden_fish: require('./assets_new/capybara_fishing/fish/golden_fish.png'),
  old_boot: require('./assets_new/capybara_fishing/junk/old_boot.png'),
  seaweed: require('./assets_new/capybara_fishing/junk/seaweed.png'),
  treasure_chest: require('./assets_new/capybara_fishing/junk/treasure_chest.png'),
};

export const FISHING_SILHOUETTE_ASSETS: Record<FishingCatchId, number | undefined> = {
  minnow: require('./assets_new/capybara_fishing/fish_silhouette/minnow.png'),
  tilapia: require('./assets_new/capybara_fishing/fish_silhouette/tilapia.png'),
  goldfish: require('./assets_new/capybara_fishing/fish_silhouette/goldfish.png'),
  catfish: require('./assets_new/capybara_fishing/fish_silhouette/catfish.png'),
  koi: require('./assets_new/capybara_fishing/fish_silhouette/koi.png'),
  puffer: require('./assets_new/capybara_fishing/fish_silhouette/puffer.png'),
  rainbow_trout: require('./assets_new/capybara_fishing/fish_silhouette/rainbow_trout.png'),
  golden_fish: require('./assets_new/capybara_fishing/fish_silhouette/golden_fish.png'),
  old_boot: undefined,
  seaweed: undefined,
  treasure_chest: undefined,
};

export const FISHING_EFFECT_ASSETS = {
  biteAlert: require('./assets_new/capybara_fishing/effects/bite_alert.png'),
  bobber: require('./assets_new/capybara_fishing/effects/bobber.png'),
  bobberDip: require('./assets_new/capybara_fishing/effects/bobber_dip.png'),
  ripple1: require('./assets_new/capybara_fishing/effects/ripple_1.png'),
  ripple2: require('./assets_new/capybara_fishing/effects/ripple_2.png'),
  ripple3: require('./assets_new/capybara_fishing/effects/ripple_3.png'),
  shadowFish: require('./assets_new/capybara_fishing/effects/shadow_fish.png'),
  splash1: require('./assets_new/capybara_fishing/effects/splash_1.png'),
  splash2: require('./assets_new/capybara_fishing/effects/splash_2.png'),
} as const;

export const FISHING_ROD_ICON_ASSETS: Record<FishingRodId, number> = {
  bamboo: require('./assets_new/capybara_fishing/rod_icons/rod_bamboo.png'),
  sturdy: require('./assets_new/capybara_fishing/rod_icons/rod_sturdy.png'),
  golden: require('./assets_new/capybara_fishing/rod_icons/rod_golden.png'),
  legendary: require('./assets_new/capybara_fishing/rod_icons/rod_legendary.png'),
};
