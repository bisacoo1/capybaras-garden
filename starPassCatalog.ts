import {
  getStarPassDecorId,
  getStarPassFrameId,
  getStarPassItemId,
  STAR_PASS_WEEK_IDS,
  type StarPassWeekId,
} from './starPassRules';
import type { GirlWardrobeItem } from './girlWardrobe';
import type { WardrobeItem } from './wardrobe';

// Reward-only catalog entries. They are never offered in the regular wardrobe
// shop, but they must be part of the catalogs so equipped ids survive save
// validation/sanitizing on both capybaras.

export const STAR_PASS_BOY_ITEMS: WardrobeItem[] = STAR_PASS_WEEK_IDS.flatMap((weekId) => [
  {
    id: getStarPassItemId(weekId, 'normal', 'head'),
    slot: 'head',
    price: 0,
    currency: 'coins',
    rewardOnly: true,
  },
  {
    id: getStarPassItemId(weekId, 'normal', 'dress'),
    slot: 'body',
    price: 0,
    currency: 'coins',
    rewardOnly: true,
  },
  {
    id: getStarPassItemId(weekId, 'deluxe', 'head'),
    slot: 'head',
    price: 0,
    currency: 'coins',
    rewardOnly: true,
  },
  {
    id: getStarPassItemId(weekId, 'deluxe', 'dress'),
    slot: 'body',
    price: 0,
    currency: 'coins',
    rewardOnly: true,
  },
]);

export const STAR_PASS_GIRL_ITEMS: GirlWardrobeItem[] = STAR_PASS_WEEK_IDS.flatMap((weekId) => [
  {
    id: getStarPassItemId(weekId, 'normal', 'head'),
    slot: 'head',
    price: 0,
    currency: 'coins',
    rewardOnly: true,
  },
  {
    id: getStarPassItemId(weekId, 'normal', 'dress'),
    slot: 'dress',
    price: 0,
    currency: 'coins',
    rewardOnly: true,
  },
  {
    id: getStarPassItemId(weekId, 'deluxe', 'head'),
    slot: 'head',
    price: 0,
    currency: 'coins',
    rewardOnly: true,
  },
  {
    id: getStarPassItemId(weekId, 'deluxe', 'dress'),
    slot: 'dress',
    price: 0,
    currency: 'coins',
    rewardOnly: true,
  },
]);

export type StarPassDecorItem = {
  id: string;
  category: 'plants';
  price: number;
  rewardOnly: true;
  weekId: StarPassWeekId;
};

export const STAR_PASS_DECOR_ITEMS: StarPassDecorItem[] = STAR_PASS_WEEK_IDS.map((weekId) => ({
  id: getStarPassDecorId(weekId),
  category: 'plants',
  price: 0,
  rewardOnly: true,
  weekId,
}));

export const STAR_PASS_FRAME_IDS = STAR_PASS_WEEK_IDS.map((weekId) =>
  getStarPassFrameId(weekId),
);

export const isStarPassRewardItemId = (id: string) => id.startsWith('starpass_');
