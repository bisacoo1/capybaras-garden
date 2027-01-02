export const HERO_DROP_RATES = [
  { label: 'Thunder Mochi', rate: 0.1 },
  { label: 'Moon Witch Plum', rate: 0.1 },
  { label: '3 carrot seeds', rate: 25.46 },
  { label: '500 coins', rate: 22.4 },
  { label: '5 basic fertilizer', rate: 20.37 },
  { label: '3 strawberry seeds', rate: 15.27 },
  { label: '2 super fertilizer', rate: 8.15 },
  { label: '2,000 coins', rate: 8.15 },
] as const;

export const getHeroDrawGemCost = (
  count: 1 | 10,
  ticketCount: number,
  discountAvailable: boolean,
) => {
  const paidDraws = count - Math.min(count, Math.max(0, Math.floor(ticketCount)));
  const discount = count === 1 && paidDraws === 1 && discountAvailable;
  return paidDraws * (count === 10 ? 135 : 150) - (discount ? 75 : 0);
};
