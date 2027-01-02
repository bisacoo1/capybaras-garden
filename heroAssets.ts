import type { HeroFolder } from './heroIds';
export { HERO_FOLDERS, type HeroFolder, type HeroId } from './heroIds';
export type HeroFrame =
  | 'walk_1'
  | 'walk_2'
  | 'walk_3'
  | 'walk_4'
  | 'front_1'
  | 'front_2'
  | 'front_3'
  | 'front_4'
  | 'back_1'
  | 'back_2'
  | 'back_3'
  | 'back_4'
  | 'sitting'
  | 'watering'
  | 'eat_1'
  | 'eat_2'
  | 'happy_1'
  | 'happy_2'
  | 'bath_1'
  | 'bath_2'
  | 'sleep_1'
  | 'sleep_2'
  | 'fishing_idle'
  | 'fishing_happy'
  | 'power_1'
  | 'power_2'
  | 'power_3'
  | 'power_4';

const framesFor = (folder: HeroFolder): Record<HeroFrame, number> => {
  const asset = (frame: HeroFrame) => {
    if (folder === 'mochi_thunder') {
      switch (frame) {
        case 'walk_1': return require('./assets_new/heroes/mochi_thunder/walk_1.png');
        case 'walk_2': return require('./assets_new/heroes/mochi_thunder/walk_2.png');
        case 'walk_3': return require('./assets_new/heroes/mochi_thunder/walk_3.png');
        case 'walk_4': return require('./assets_new/heroes/mochi_thunder/walk_4.png');
        case 'front_1': return require('./assets_new/heroes/mochi_thunder/front_1.png');
        case 'front_2': return require('./assets_new/heroes/mochi_thunder/front_2.png');
        case 'front_3': return require('./assets_new/heroes/mochi_thunder/front_3.png');
        case 'front_4': return require('./assets_new/heroes/mochi_thunder/front_4.png');
        case 'back_1': return require('./assets_new/heroes/mochi_thunder/back_1.png');
        case 'back_2': return require('./assets_new/heroes/mochi_thunder/back_2.png');
        case 'back_3': return require('./assets_new/heroes/mochi_thunder/back_3.png');
        case 'back_4': return require('./assets_new/heroes/mochi_thunder/back_4.png');
        case 'sitting': return require('./assets_new/heroes/mochi_thunder/sitting.png');
        case 'watering': return require('./assets_new/heroes/mochi_thunder/watering.png');
        case 'eat_1': return require('./assets_new/heroes/mochi_thunder/eat_1.png');
        case 'eat_2': return require('./assets_new/heroes/mochi_thunder/eat_2.png');
        case 'happy_1': return require('./assets_new/heroes/mochi_thunder/happy_1.png');
        case 'happy_2': return require('./assets_new/heroes/mochi_thunder/happy_2.png');
        case 'bath_1': return require('./assets_new/heroes/mochi_thunder/bath_1.png');
        case 'bath_2': return require('./assets_new/heroes/mochi_thunder/bath_2.png');
        case 'sleep_1': return require('./assets_new/heroes/mochi_thunder/sleep_1.png');
        case 'sleep_2': return require('./assets_new/heroes/mochi_thunder/sleep_2.png');
        case 'fishing_idle': return require('./assets_new/heroes/mochi_thunder/fishing_idle.png');
        case 'fishing_happy': return require('./assets_new/heroes/mochi_thunder/fishing_happy.png');
        case 'power_1': return require('./assets_new/heroes/mochi_thunder/power_1.png');
        case 'power_2': return require('./assets_new/heroes/mochi_thunder/power_2.png');
        case 'power_3': return require('./assets_new/heroes/mochi_thunder/power_3.png');
        case 'power_4': return require('./assets_new/heroes/mochi_thunder/power_4.png');
      }
    }
    switch (frame) {
      case 'walk_1': return require('./assets_new/heroes/plum_moonwitch/walk_1.png');
      case 'walk_2': return require('./assets_new/heroes/plum_moonwitch/walk_2.png');
      case 'walk_3': return require('./assets_new/heroes/plum_moonwitch/walk_3.png');
      case 'walk_4': return require('./assets_new/heroes/plum_moonwitch/walk_4.png');
      case 'front_1': return require('./assets_new/heroes/plum_moonwitch/front_1.png');
      case 'front_2': return require('./assets_new/heroes/plum_moonwitch/front_2.png');
      case 'front_3': return require('./assets_new/heroes/plum_moonwitch/front_3.png');
      case 'front_4': return require('./assets_new/heroes/plum_moonwitch/front_4.png');
      case 'back_1': return require('./assets_new/heroes/plum_moonwitch/back_1.png');
      case 'back_2': return require('./assets_new/heroes/plum_moonwitch/back_2.png');
      case 'back_3': return require('./assets_new/heroes/plum_moonwitch/back_3.png');
      case 'back_4': return require('./assets_new/heroes/plum_moonwitch/back_4.png');
      case 'sitting': return require('./assets_new/heroes/plum_moonwitch/sitting.png');
      case 'watering': return require('./assets_new/heroes/plum_moonwitch/watering.png');
      case 'eat_1': return require('./assets_new/heroes/plum_moonwitch/eat_1.png');
      case 'eat_2': return require('./assets_new/heroes/plum_moonwitch/eat_2.png');
      case 'happy_1': return require('./assets_new/heroes/plum_moonwitch/happy_1.png');
      case 'happy_2': return require('./assets_new/heroes/plum_moonwitch/happy_2.png');
      case 'bath_1': return require('./assets_new/heroes/plum_moonwitch/bath_1.png');
      case 'bath_2': return require('./assets_new/heroes/plum_moonwitch/bath_2.png');
      case 'sleep_1': return require('./assets_new/heroes/plum_moonwitch/sleep_1.png');
      case 'sleep_2': return require('./assets_new/heroes/plum_moonwitch/sleep_2.png');
      case 'fishing_idle': return require('./assets_new/heroes/plum_moonwitch/fishing_idle.png');
      case 'fishing_happy': return require('./assets_new/heroes/plum_moonwitch/fishing_happy.png');
      case 'power_1': return require('./assets_new/heroes/plum_moonwitch/power_1.png');
      case 'power_2': return require('./assets_new/heroes/plum_moonwitch/power_2.png');
      case 'power_3': return require('./assets_new/heroes/plum_moonwitch/power_3.png');
      case 'power_4': return require('./assets_new/heroes/plum_moonwitch/power_4.png');
    }
  };
  return {
    walk_1: asset('walk_1'), walk_2: asset('walk_2'), walk_3: asset('walk_3'), walk_4: asset('walk_4'),
    front_1: asset('front_1'), front_2: asset('front_2'), front_3: asset('front_3'), front_4: asset('front_4'),
    back_1: asset('back_1'), back_2: asset('back_2'), back_3: asset('back_3'), back_4: asset('back_4'),
    sitting: asset('sitting'), watering: asset('watering'), eat_1: asset('eat_1'), eat_2: asset('eat_2'),
    happy_1: asset('happy_1'), happy_2: asset('happy_2'), bath_1: asset('bath_1'), bath_2: asset('bath_2'),
    sleep_1: asset('sleep_1'), sleep_2: asset('sleep_2'), fishing_idle: asset('fishing_idle'),
    fishing_happy: asset('fishing_happy'), power_1: asset('power_1'), power_2: asset('power_2'),
    power_3: asset('power_3'), power_4: asset('power_4'),
  };
};

export const HERO_ASSETS: Record<HeroFolder, Record<HeroFrame, number>> = {
  mochi_thunder: framesFor('mochi_thunder'),
  plum_moonwitch: framesFor('plum_moonwitch'),
};
export const HERO_FRAME_LIST = Object.keys(HERO_ASSETS.mochi_thunder) as HeroFrame[];
