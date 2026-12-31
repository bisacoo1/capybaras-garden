import {
  getLocalNewYearKey,
  isNewYearRewardWindow,
} from './seasonalTheme';

export type NewYearProgressState = {
  rewardClaimedYears: string[];
  celebrationSeenYears: string[];
};

export const NEW_YEAR_REWARD_COINS = 5000;
export const NEW_YEAR_REWARD_GEMS = 2027;
export const NEW_YEAR_REWARD_OUTFIT_IDS = ['gold_crown_2027', 'party_hat_blue'] as const;

export const createNewYearProgressState = (): NewYearProgressState => ({
  rewardClaimedYears: [],
  celebrationSeenYears: [],
});

const sanitizeYearList = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (entry): entry is string =>
          typeof entry === 'string' && /^\d{4}$/.test(entry),
      ),
    ),
  ];
};

export const sanitizeNewYearProgress = (
  value: unknown,
  fallback: NewYearProgressState = createNewYearProgressState(),
): NewYearProgressState => {
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Partial<NewYearProgressState>)
      : null;
  if (!record) return { ...fallback };
  return {
    rewardClaimedYears:
      record.rewardClaimedYears === undefined
        ? [...fallback.rewardClaimedYears]
        : sanitizeYearList(record.rewardClaimedYears),
    celebrationSeenYears:
      record.celebrationSeenYears === undefined
        ? [...fallback.celebrationSeenYears]
        : sanitizeYearList(record.celebrationSeenYears),
  };
};

export const hasClaimedNewYearReward = (
  progress: NewYearProgressState,
  now: Date | number = new Date(),
) => progress.rewardClaimedYears.includes(getLocalNewYearKey(now));

export const claimNewYearReward = (
  progress: NewYearProgressState,
  ownedOutfits: readonly string[],
  coins: number,
  gems: number,
  now: Date | number = new Date(),
): {
  result: 'claimed' | 'already-claimed' | 'not-available';
  progress: NewYearProgressState;
  ownedOutfits: string[];
  coins: number;
  gems: number;
} => {
  const unchanged = {
    progress,
    ownedOutfits: [...ownedOutfits],
    coins,
    gems,
  };
  if (!isNewYearRewardWindow(now)) return { result: 'not-available', ...unchanged };
  const yearKey = getLocalNewYearKey(now);
  if (progress.rewardClaimedYears.includes(yearKey)) {
    return { result: 'already-claimed', ...unchanged };
  }
  return {
    result: 'claimed',
    progress: {
      ...progress,
      rewardClaimedYears: [...progress.rewardClaimedYears, yearKey],
    },
    ownedOutfits: [
      ...new Set([...ownedOutfits, ...NEW_YEAR_REWARD_OUTFIT_IDS]),
    ],
    coins: coins + NEW_YEAR_REWARD_COINS,
    gems: gems + NEW_YEAR_REWARD_GEMS,
  };
};

export const markNewYearCelebrationSeen = (
  progress: NewYearProgressState,
  yearKey: string,
): NewYearProgressState => {
  if (!/^\d{4}$/.test(yearKey) || progress.celebrationSeenYears.includes(yearKey)) {
    return progress;
  }
  return {
    ...progress,
    celebrationSeenYears: [...progress.celebrationSeenYears, yearKey],
  };
};
