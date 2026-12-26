import type { CropType } from './gameRules';

const cropIds: CropType[] = ['carrot', 'daisy', 'strawberry', 'sunflower'];

export type FriendGiftContents = {
  coins: number;
  gems: number;
  seeds: Record<CropType, number>;
};

export type FriendGiftBalances = Pick<FriendGiftContents, 'coins' | 'gems' | 'seeds'>;

export const isFriendGiftContents = (value: unknown): value is FriendGiftContents => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const contents = value as Record<string, unknown>;
  if (!Number.isSafeInteger(contents.coins) || Number(contents.coins) < 0) return false;
  if (!Number.isSafeInteger(contents.gems) || Number(contents.gems) < 0) return false;
  if (!contents.seeds || typeof contents.seeds !== 'object' || Array.isArray(contents.seeds)) {
    return false;
  }
  const seeds = contents.seeds as Record<string, unknown>;
  return cropIds.every(
    (crop) => Number.isSafeInteger(seeds[crop]) && Number(seeds[crop]) >= 0,
  );
};

const areBalancesValid = (balances: FriendGiftBalances) =>
  Number.isSafeInteger(balances?.coins) &&
  Number(balances.coins) >= 0 &&
  Number.isSafeInteger(balances?.gems) &&
  Number(balances.gems) >= 0 &&
  cropIds.every(
    (crop) =>
      Number.isSafeInteger(balances?.seeds?.[crop]) && Number(balances.seeds[crop]) >= 0,
  );

export const spendFriendGift = (
  balances: FriendGiftBalances,
  contents: FriendGiftContents,
):
  | { kind: 'paid'; balances: FriendGiftBalances }
  | { kind: 'insufficient' }
  | { kind: 'invalid' } => {
  if (!isFriendGiftContents(contents) || !areBalancesValid(balances)) return { kind: 'invalid' };
  if (
    balances.coins < contents.coins ||
    balances.gems < contents.gems ||
    cropIds.some((crop) => balances.seeds[crop] < contents.seeds[crop])
  ) {
    return { kind: 'insufficient' };
  }
  return {
    kind: 'paid',
    balances: {
      coins: balances.coins - contents.coins,
      gems: balances.gems - contents.gems,
      seeds: Object.fromEntries(
        cropIds.map((crop) => [crop, balances.seeds[crop] - contents.seeds[crop]]),
      ) as Record<CropType, number>,
    },
  };
};

export const applyFriendGift = (
  balances: FriendGiftBalances,
  appliedGiftIds: string[],
  giftId: string,
  contents: FriendGiftContents,
):
  | { kind: 'applied'; balances: FriendGiftBalances; appliedGiftIds: string[] }
  | { kind: 'already-applied' }
  | { kind: 'overflow' }
  | { kind: 'invalid' } => {
  if (!giftId || !isFriendGiftContents(contents) || !areBalancesValid(balances)) {
    return { kind: 'invalid' };
  }
  if (appliedGiftIds.includes(giftId)) return { kind: 'already-applied' };
  const nextBalances = {
    coins: balances.coins + contents.coins,
    gems: balances.gems + contents.gems,
    seeds: Object.fromEntries(
      cropIds.map((crop) => [crop, balances.seeds[crop] + contents.seeds[crop]]),
    ) as Record<CropType, number>,
  };
  if (
    !Number.isSafeInteger(nextBalances.coins) ||
    !Number.isSafeInteger(nextBalances.gems) ||
    cropIds.some((crop) => !Number.isSafeInteger(nextBalances.seeds[crop]))
  ) {
    return { kind: 'overflow' };
  }
  return {
    kind: 'applied',
    balances: nextBalances,
    appliedGiftIds: [...appliedGiftIds, giftId],
  };
};
