import type { Direction } from './gameRules';
import type { HeroFrame } from './heroAssets';

export const HERO_ANIMATION_FRAME_MS = {
  walk: 150,
  eat: 250,
  happy: 250,
  bath: 400,
  sleep: 700,
  power: 130,
  powerHold: 400,
} as const;

export type HeroAnimation =
  | 'idle'
  | 'walk'
  | 'watering'
  | 'eat'
  | 'happy'
  | 'bath'
  | 'sleep'
  | 'fishing-idle'
  | 'fishing-happy'
  | 'power';

const sequenceFrame = (
  frames: readonly HeroFrame[],
  frame: number,
  loop: boolean,
): HeroFrame => frames[loop ? frame % frames.length : Math.min(frame, frames.length - 1)];

export const getHeroFrame = (
  animation: HeroAnimation,
  frame: number,
  facing: Direction = 'down',
): HeroFrame => {
  switch (animation) {
    case 'idle': return 'sitting';
    case 'watering': return 'watering';
    case 'walk': {
      const frames =
        facing === 'up'
          ? ['back_1', 'back_2', 'back_3', 'back_4'] as const
          : facing === 'down'
            ? ['front_1', 'front_2', 'front_3', 'front_4'] as const
            : ['walk_1', 'walk_2', 'walk_3', 'walk_4'] as const;
      return sequenceFrame(frames, frame, true);
    }
    case 'eat': return sequenceFrame(['eat_1', 'eat_2'], frame, true);
    case 'happy': return sequenceFrame(['happy_1', 'happy_2'], frame, true);
    case 'bath': return sequenceFrame(['bath_1', 'bath_2'], frame, true);
    case 'sleep': return sequenceFrame(['sleep_1', 'sleep_2'], frame, true);
    case 'fishing-idle': return 'fishing_idle';
    case 'fishing-happy': return 'fishing_happy';
    case 'power': return sequenceFrame(['power_1', 'power_2', 'power_3', 'power_4'], frame, false);
  }
};
