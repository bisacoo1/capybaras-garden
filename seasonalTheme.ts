export type SeasonalTheme = 'default' | 'christmas' | 'newyear';

export const MANILA_TIME_ZONE = 'Asia/Manila';

// The New Year 2027 event starts at 8 PM Philippine time on Dec 30 and runs
// through Jan 3 (Manila). PH has no DST, so fixed UTC offsets are exact:
// 20:00 PHT = 12:00 UTC, and Jan 4 00:00 PHT = Jan 3 16:00 UTC.
export const NEW_YEAR_2027_START_MS = Date.UTC(2026, 11, 30, 12, 0, 0);
export const NEW_YEAR_2027_END_MS = Date.UTC(2027, 0, 3, 16, 0, 0);
export const FISHING_UPDATE_UNLOCK_MS = NEW_YEAR_2027_START_MS;

// Maintenance screen shown in the menu from 3 PM PHT until the 8 PM launch on Dec 30.
export const MAINTENANCE_NOTE_START_MS = Date.UTC(2026, 11, 30, 7, 0, 0);

const manilaFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});

export type ManilaDateTime = {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number;
  second: number;
};

const toDate = (input: Date | number = new Date()) =>
  input instanceof Date ? input : new Date(input);

export const getManilaParts = (input: Date | number = new Date()): ManilaDateTime => {
  const values: Record<string, number> = {};
  for (const part of manilaFormatter.formatToParts(toDate(input))) {
    if (part.type === 'literal') continue;
    values[part.type] = Number(part.value);
  }
  return {
    year: values.year ?? 0,
    month: values.month ?? 0,
    day: values.day ?? 0,
    hour: (values.hour ?? 0) % 24,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
};

const pad2 = (value: number) => String(value).padStart(2, '0');

export const getManilaDateKey = (input: Date | number = new Date()): string => {
  const parts = getManilaParts(input);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
};

export const isChristmasSeason = (input: Date | number = new Date()) => {
  const parts = getManilaParts(input);
  return parts.month === 12 || (parts.month === 1 && parts.day <= 6);
};

export const isNewYearSeason = (input: Date | number = new Date()) => {
  const time = toDate(input).getTime();
  return time >= NEW_YEAR_2027_START_MS && time < NEW_YEAR_2027_END_MS;
};

export const isMaintenanceNoteWindow = (input: Date | number = new Date()) => {
  const time = toDate(input).getTime();
  return time >= MAINTENANCE_NOTE_START_MS && time < NEW_YEAR_2027_START_MS;
};

export const isFishingUpdateUnlocked = (input: Date | number = new Date()) =>
  toDate(input).getTime() >= FISHING_UPDATE_UNLOCK_MS;

export const getSeasonalTheme = (input: Date | number = new Date()): SeasonalTheme => {
  if (isNewYearSeason(input)) return 'newyear';
  if (isChristmasSeason(input)) return 'christmas';
  return 'default';
};

export const isNightTime = (input: Date | number = new Date()) => {
  const hour = toDate(input).getHours();
  return hour >= 18 || hour < 6;
};

// The countdown target is midnight on Jan 1 in the player's own local time.
export const getLocalNewYearTarget = (input: Date | number = new Date()): Date => {
  const date = toDate(input);
  return date.getMonth() === 11
    ? new Date(date.getFullYear() + 1, 0, 1, 0, 0, 0, 0)
    : new Date(date.getFullYear(), 0, 1, 0, 0, 0, 0);
};

export const getLocalNewYearYear = (input: Date | number = new Date()): number => {
  const date = toDate(input);
  return date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
};

export const getLocalNewYearKey = (input: Date | number = new Date()) =>
  String(getLocalNewYearYear(input));

export const getNewYearCountdownSeconds = (input: Date | number = new Date()) => {
  const now = toDate(input);
  return Math.max(0, Math.ceil((getLocalNewYearTarget(now).getTime() - now.getTime()) / 1000));
};

export const getNewYearCountdownParts = (input: Date | number = new Date()) => {
  const totalSeconds = getNewYearCountdownSeconds(input);
  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    totalSeconds,
  };
};

export const isLocalNewYearDay = (input: Date | number = new Date()) => {
  const date = toDate(input);
  return date.getMonth() === 0 && date.getDate() === 1;
};

export const isNewYearRewardWindow = (input: Date | number = new Date()) => {
  const date = toDate(input);
  return date.getMonth() === 0 && date.getDate() >= 1 && date.getDate() <= 3;
};

export const shouldShowNewYearCelebration = (
  input: Date | number,
  seenYears: readonly string[],
) => isLocalNewYearDay(input) && !seenYears.includes(getLocalNewYearKey(input));
