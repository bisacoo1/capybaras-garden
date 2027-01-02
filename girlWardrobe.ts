import type { WardrobePose } from './wardrobe';
import { isNewYearSeason } from './seasonalTheme';
import { STAR_PASS_GIRL_ITEMS } from './starPassCatalog';

export const GIRL_WARDROBE_SLOTS = ['dress', 'accessory', 'head'] as const;

export type GirlWardrobeSlot = (typeof GIRL_WARDROBE_SLOTS)[number];
export type CapybaraType = 'boy' | 'girl';
export type GirlWardrobeItem = {
  id: string;
  slot: GirlWardrobeSlot;
  price: number;
  currency: 'coins' | 'gems';
  seasonal?: 'christmas' | 'newyear';
  // Reward items (Star Pass) are never sold in the regular wardrobe shop.
  rewardOnly?: boolean;
};
export type GirlEquippedOutfits = Record<GirlWardrobeSlot, string | null>;

export const GIRL_WARDROBE_OUTFITS: GirlWardrobeItem[] = [
  { id: 'denim_overall_skirt', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'mint_blouse_skirt', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'pink_dress', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'princess_gown', slot: 'dress', price: 80, currency: 'gems' },
  { id: 'sailor_dress', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'strawberry_dress', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'sunflower_sundress', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'winter_coat', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'xmas_dress', slot: 'dress', price: 300, currency: 'coins', seasonal: 'christmas' },
  { id: 'yellow_raincoat', slot: 'dress', price: 300, currency: 'coins' },
  { id: 'handbag', slot: 'accessory', price: 150, currency: 'coins' },
  { id: 'heart_glasses', slot: 'accessory', price: 150, currency: 'coins' },
  { id: 'pearl_necklace', slot: 'accessory', price: 15, currency: 'gems' },
  { id: 'star_glasses', slot: 'accessory', price: 30, currency: 'gems', seasonal: 'newyear' },
  { id: 'blue_bow', slot: 'head', price: 100, currency: 'coins' },
  { id: 'flower_crown', slot: 'head', price: 20, currency: 'gems' },
  { id: 'hair_clips', slot: 'head', price: 100, currency: 'coins' },
  { id: 'pink_bow', slot: 'head', price: 100, currency: 'coins' },
  { id: 'ribbon_sunhat', slot: 'head', price: 200, currency: 'coins' },
  { id: 'tiara', slot: 'head', price: 20, currency: 'gems' },
  { id: 'xmas_bow_hat', slot: 'head', price: 200, currency: 'coins', seasonal: 'christmas' },
  { id: 'party_hat_red', slot: 'head', price: 250, currency: 'coins', seasonal: 'newyear' },
  { id: 'party_hat_blue', slot: 'head', price: 250, currency: 'coins', seasonal: 'newyear' },
  { id: 'party_hat_purple', slot: 'head', price: 250, currency: 'coins', seasonal: 'newyear' },
  { id: 'gold_crown_2027', slot: 'head', price: 150, currency: 'gems', seasonal: 'newyear' },
] as GirlWardrobeItem[];

GIRL_WARDROBE_OUTFITS.push(...STAR_PASS_GIRL_ITEMS);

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
  if (item.rewardOnly) return false;
  // New Year items follow the Manila-time event window (Dec 30 8 PM - Jan 3),
  // mirroring the boy catalog. Owned items stay wearable all year.
  if (item.seasonal === 'newyear') return isNewYearSeason(date);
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
  gems: number,
  item: GirlWardrobeItem,
  date: Date = new Date(),
  // Tester preview (BRAD001) can buy seasonal items before the public launch.
  bypassSeasonalGate = false,
): {
  result: 'bought' | 'owned' | 'poor' | 'unavailable';
  ownedItems: string[];
  coins: number;
  gems: number;
} => {
  if (ownedItems.includes(item.id)) {
    return { result: 'owned', ownedItems: [...ownedItems], coins, gems };
  }
  if (item.rewardOnly) {
    return { result: 'unavailable', ownedItems: [...ownedItems], coins, gems };
  }
  if (!bypassSeasonalGate && !isGirlWardrobeItemOnSale(item, date)) {
    return { result: 'unavailable', ownedItems: [...ownedItems], coins, gems };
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
