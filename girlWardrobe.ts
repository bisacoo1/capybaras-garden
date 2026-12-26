import type { WardrobePose } from './wardrobe';

export const GIRL_WARDROBE_SLOTS = ['dress', 'accessory', 'head'] as const;

export type GirlWardrobeSlot = (typeof GIRL_WARDROBE_SLOTS)[number];
export type CapybaraType = 'boy' | 'girl';
export type GirlWardrobeItem = {
  id: string;
  slot: GirlWardrobeSlot;
  price: number;
  currency: 'coins';
  seasonal?: 'christmas';
};
export type GirlEquippedOutfits = Record<GirlWardrobeSlot, string | null>;

export const GIRL_WARDROBE_OUTFITS: GirlWardrobeItem[] = [
  { id: 'denim_overall_skirt', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'mint_blouse_skirt', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'pink_dress', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'princess_gown', slot: 'dress', price: 800, currency: 'coins' },
  { id: 'sailor_dress', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'strawberry_dress', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'sunflower_sundress', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'winter_coat', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'xmas_dress', slot: 'dress', price: 300, currency: 'coins', seasonal: 'christmas' },
  { id: 'yellow_raincoat', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'handbag', slot: 'accessory', price: 150, currency: 'coins' },
  { id: 'heart_glasses', slot: 'accessory', price: 150, currency: 'coins' },
  { id: 'pearl_necklace', slot: 'accessory', price: 150, currency: 'coins' },
  { id: 'blue_bow', slot: 'head', price: 100, currency: 'coins' },
  { id: 'flower_crown', slot: 'head', price: 200, currency: 'coins' },
  { id: 'hair_clips', slot: 'head', price: 100, currency: 'coins' },
  { id: 'pink_bow', slot: 'head', price: 100, currency: 'coins' },
  { id: 'ribbon_sunhat', slot: 'head', price: 200, currency: 'coins' },
  { id: 'tiara', slot: 'head', price: 200, currency: 'coins' },
  { id: 'xmas_bow_hat', slot: 'head', price: 200, currency: 'coins', seasonal: 'christmas' },
];

const girlWardrobeItemsById = new Map(
  GIRL_WARDROBE_OUTFITS.map((item) => [item.id, item]),
);

export const getGirlWardrobeItem = (id: string) => girlWardrobeItemsById.get(id);

export const createEmptyGirlEquippedOutfits = (): GirlEquippedOutfits => ({
  dress: null,
  accessory: null,
  head: null,
});

export const sanitizeGirlEquippedOutfits = (value: unknown): GirlEquippedOutfits => {
  const outfits = createEmptyGirlEquippedOutfits();
  if (typeof value !== 'object' || value === null) return outfits;
  GIRL_WARDROBE_SLOTS.forEach((slot) => {
    const candidate = (value as Record<string, unknown>)[slot];
    if (typeof candidate !== 'string') return;
    const item = girlWardrobeItemsById.get(candidate);
    if (item?.slot === slot) outfits[slot] = item.id;
  });
  return outfits;
};

export const isGirlWardrobeItemOnSale = (
  item: GirlWardrobeItem,
  date: Date = new Date(),
) => {
  if (item.seasonal !== 'christmas') return true;
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
};

export const normalizeSavedCapybaraType = (
  value: unknown,
  hasSavedType: boolean,
): CapybaraType | null => {
  if (!hasSavedType) return 'boy';
  if (value === null) return null;
  return value === 'girl' ? 'girl' : 'boy';
};

export const purchaseGirlWardrobeItem = (
  ownedItems: readonly string[],
  coins: number,
  item: GirlWardrobeItem,
  date: Date = new Date(),
): { result: 'bought' | 'owned' | 'poor' | 'unavailable'; ownedItems: string[]; coins: number } => {
  if (ownedItems.includes(item.id)) return { result: 'owned', ownedItems: [...ownedItems], coins };
  if (!isGirlWardrobeItemOnSale(item, date)) {
    return { result: 'unavailable', ownedItems: [...ownedItems], coins };
  }
  if (coins < item.price) return { result: 'poor', ownedItems: [...ownedItems], coins };
  return {
    result: 'bought',
    ownedItems: [...ownedItems, item.id],
    coins: coins - item.price,
  };
};

export const equipGirlWardrobeItem = (
  ownedItems: readonly string[],
  equippedItems: GirlEquippedOutfits,
  item: GirlWardrobeItem,
): GirlEquippedOutfits | null => {
  if (!ownedItems.includes(item.id)) return null;
  return { ...equippedItems, [item.slot]: item.id };
};

export const removeGirlWardrobeItem = (
  equippedItems: GirlEquippedOutfits,
  item: GirlWardrobeItem,
): GirlEquippedOutfits | null => {
  if (equippedItems[item.slot] !== item.id) return null;
  return { ...equippedItems, [item.slot]: null };
};

export type GirlWardrobeAssets = Record<string, Record<WardrobePose, number>>;
