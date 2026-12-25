import type { DecorationItem, PlacedDecorations } from './decoration';
import { isChristmasSeason } from './seasonalTheme.ts';

// Holiday decorations are sold only during the Christmas season. Owned pieces stay placeable all year.
export const HOLIDAY_DECORATION_IDS: readonly string[] = [
  'christmas_tree',
  'stocking',
  'wreath',
  'gift_box',
];

export const isHolidayDecoration = (id: string) => HOLIDAY_DECORATION_IDS.includes(id);

export const isHolidayDecorationOnSale = (id: string, date: Date) =>
  !isHolidayDecoration(id) || isChristmasSeason(date);

export type DecorationPurchaseResult =
  | { result: 'bought'; coins: number; ownedItems: string[] }
  | { result: 'owned' | 'poor'; coins: number; ownedItems: readonly string[] };

export const purchaseDecorationItem = (
  ownedItems: readonly string[],
  coins: number,
  item: Pick<DecorationItem, 'id' | 'price'>,
): DecorationPurchaseResult => {
  if (ownedItems.includes(item.id)) {
    return { result: 'owned', coins, ownedItems };
  }
  if (coins < item.price) {
    return { result: 'poor', coins, ownedItems };
  }
  return {
    result: 'bought',
    coins: coins - item.price,
    ownedItems: [...ownedItems, item.id],
  };
};

export const placeOwnedDecoration = (
  ownedItems: readonly string[],
  placed: PlacedDecorations,
  item: Pick<DecorationItem, 'id' | 'category'>,
): PlacedDecorations | null =>
  ownedItems.includes(item.id) ? { ...placed, [item.category]: item.id } : null;
