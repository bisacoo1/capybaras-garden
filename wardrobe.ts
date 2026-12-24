import outfitData from './assets_new/wardrobe/outfits.json' with { type: 'json' };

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
  currency: 'coins';
};
export type EquippedOutfits = Record<WardrobeSlot, string | null>;

export const WARDROBE_OUTFITS = outfitData as WardrobeItem[];
const wardrobeItemsById = new Map(WARDROBE_OUTFITS.map((item) => [item.id, item]));

export const getWardrobeItem = (id: string) => wardrobeItemsById.get(id);

export const createEmptyEquippedOutfits = (): EquippedOutfits => ({
  body: null,
  neck: null,
  face: null,
  head: null,
});

export const purchaseWardrobeItem = (
  ownedItems: readonly string[],
  coins: number,
  item: WardrobeItem,
): { result: 'bought' | 'owned' | 'poor'; ownedItems: string[]; coins: number } => {
  if (ownedItems.includes(item.id)) return { result: 'owned', ownedItems: [...ownedItems], coins };
  if (coins < item.price) return { result: 'poor', ownedItems: [...ownedItems], coins };
  return {
    result: 'bought',
    ownedItems: [...ownedItems, item.id],
    coins: coins - item.price,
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
