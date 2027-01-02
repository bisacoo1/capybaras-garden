import outfitData from './assets_new/wardrobe/outfits.json' with { type: 'json' };
import { isNewYearSeason } from './seasonalTheme';
import { STAR_PASS_BOY_ITEMS } from './starPassCatalog';

export const WARDROBE_SLOTS = ['body', 'neck', 'face', 'head'] as const;

export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number];
export type WardrobePose =
  | `back_${1 | 2 | 3 | 4}`
  | `front_${1 | 2 | 3 | 4}`
  | `walk_${1 | 2 | 3 | 4}`
  | 'sitting'
  | 'watering';
export type WardrobeItem = {
  id: string;
  slot: WardrobeSlot;
  price: number;
  currency: 'coins' | 'gems';
  seasonal?: 'newyear';
  // Reward items (Star Pass) are never sold in the regular wardrobe shop.
  rewardOnly?: boolean;
};
export type EquippedOutfits = Record<WardrobeSlot, string | null>;

export const WARDROBE_OUTFITS = [
  ...(outfitData as WardrobeItem[]),
  ...STAR_PASS_BOY_ITEMS,
];
const wardrobeItemsById = new Map(WARDROBE_OUTFITS.map((item) => [item.id, item]));

export const getWardrobeItem = (id: string) => wardrobeItemsById.get(id);

// New Year items are only sold while the event is live (Dec 30 8PM PH - Jan 3).
// Items already owned stay wearable/equippable all year.
export const isWardrobeItemOnSale = (
  item: WardrobeItem,
  now: Date | number = new Date(),
) => {
  if (item.rewardOnly) return false;
  if (item.seasonal !== 'newyear') return true;
  return isNewYearSeason(now);
};

export const createEmptyEquippedOutfits = (): EquippedOutfits => ({
  body: null,
  neck: null,
  face: null,
  head: null,
});

// Presence payloads come from other devices, so only accept ids that exist in
// the catalog and sit in the slot they claim. Anything else becomes null.
export const sanitizeEquippedOutfits = (value: unknown): EquippedOutfits => {
  const outfits = createEmptyEquippedOutfits();
  if (typeof value !== 'object' || value === null) return outfits;
  WARDROBE_SLOTS.forEach((slot) => {
    const candidate = (value as Record<string, unknown>)[slot];
    if (typeof candidate !== 'string') return;
    const item = wardrobeItemsById.get(candidate);
    if (item && item.slot === slot) outfits[slot] = item.id;
  });
  return outfits;
};

export const purchaseWardrobeItem = (
  ownedItems: readonly string[],
  coins: number,
  gems: number,
  item: WardrobeItem,
): { result: 'bought' | 'owned' | 'poor'; ownedItems: string[]; coins: number; gems: number } => {
  if (ownedItems.includes(item.id)) {
    return { result: 'owned', ownedItems: [...ownedItems], coins, gems };
  }
  if (item.rewardOnly) {
    return { result: 'poor', ownedItems: [...ownedItems], coins, gems };
  }
  const balance = item.currency === 'gems' ? gems : coins;
  if (!Number.isSafeInteger(balance) || balance < item.price) {
    return { result: 'poor', ownedItems: [...ownedItems], coins, gems };
  }
  return {
    result: 'bought',
    ownedItems: [...ownedItems, item.id],
    coins: item.currency === 'gems' ? coins : coins - item.price,
    gems: item.currency === 'gems' ? gems - item.price : gems,
  };
};

export const equipWardrobeItem = (
  ownedItems: readonly string[],
  equippedItems: EquippedOutfits,
  item: WardrobeItem,
): EquippedOutfits | null => {
  if (!ownedItems.includes(item.id)) return null;
  return { ...equippedItems, [item.slot]: item.id };
};

export const removeWardrobeItem = (
  equippedItems: EquippedOutfits,
  item: WardrobeItem,
): EquippedOutfits | null => {
  if (equippedItems[item.slot] !== item.id) return null;
  return { ...equippedItems, [item.slot]: null };
};
