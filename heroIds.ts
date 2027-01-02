export const HERO_FOLDERS = ['mochi_thunder', 'plum_moonwitch'] as const;
export type HeroId = (typeof HERO_FOLDERS)[number];
export type HeroFolder = HeroId;
