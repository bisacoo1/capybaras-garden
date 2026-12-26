import {
  CROPS,
  decayPetCare,
  type GardenPlot,
  PET_CARE_HOUR_MS,
  PET_CARE_DECAY_PER_HOUR,
  type PetCareState,
} from './gameRules.ts';

// Cappy counts as hungry once hunger drops below this value.
export const CAPPY_HUNGRY_THRESHOLD = 30;
// Reminder delay when Cappy is already hungry at the moment the app goes to the background.
export const CAPPY_HUNGRY_REMINDER_MS = PET_CARE_HOUR_MS;
// iOS and Android cap pending local notifications; keep the nearest few.
export const MAX_GARDEN_ALERTS = 20;

export type GardenAlert = {
  id: string;
  at: number;
  title: string;
  body: string;
};

export type GardenAlertInput = {
  plots: Record<string, GardenPlot>;
  petCare: PetCareState;
  now: number;
};

// A crop becomes ripe when a watered stage-1 plot finishes its timer.
const ripeAlerts = (plots: Record<string, GardenPlot>, now: number): GardenAlert[] =>
  Object.entries(plots).flatMap(([key, plot]) => {
    if (
      !plot.crop ||
      !Object.prototype.hasOwnProperty.call(CROPS, plot.crop) ||
      plot.stage !== 1 ||
      typeof plot.wateredUntil !== 'number' ||
      !Number.isFinite(plot.wateredUntil)
    ) {
      return [];
    }
    if (plot.wateredUntil <= now) return [];
    return [
      {
        id: `ripe:${key}:${plot.wateredUntil}`,
        at: plot.wateredUntil,
        title: 'Your garden is ready',
        body: `${CROPS[plot.crop].label} is ripe and ready to harvest.`,
      },
    ];
  });

// Hunger falls by a fixed amount per whole hour, so the crossing time is exact on hour boundaries.
const hungerAlert = (petCare: PetCareState, now: number): GardenAlert[] => {
  const care = decayPetCare(petCare, now);
  const perHour = PET_CARE_DECAY_PER_HOUR.hunger;
  if (care.hunger < CAPPY_HUNGRY_THRESHOLD) {
    const at = now + CAPPY_HUNGRY_REMINDER_MS;
    return [
      {
        id: `hungry:reminder:${Math.floor(at / PET_CARE_HOUR_MS)}`,
        at,
        title: 'Cappy is hungry',
        body: 'Cappy is waiting for a snack in the garden.',
      },
    ];
  }
  // Smallest whole-hour count k >= 1 where hunger - perHour * k drops below the threshold.
  const hoursUntilHungry = Math.floor((care.hunger - CAPPY_HUNGRY_THRESHOLD) / perHour) + 1;
  const at = care.updatedAt + hoursUntilHungry * PET_CARE_HOUR_MS;
  if (at <= now) return [];
  return [
    {
      id: `hungry:${at}`,
      at,
      title: 'Cappy is hungry',
      body: 'Cappy is waiting for a snack in the garden.',
    },
  ];
};

// Returns the alerts to schedule when the app goes to the background, nearest first.
export const planGardenAlerts = ({ plots, petCare, now }: GardenAlertInput): GardenAlert[] =>
  [...ripeAlerts(plots, now), ...hungerAlert(petCare, now)]
    .filter((alert) => alert.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_GARDEN_ALERTS);
