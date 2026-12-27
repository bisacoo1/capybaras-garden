import type { CropType } from './gameRules';

// Capy Crew limits (mirrored by the server RPCs in 202612270001_capy_crew.sql).
export const CREW_MAX_MEMBERS = 20;
export const CHAT_MAX_LENGTH = 200;
export const CHAT_COOLDOWN_MS = 2000;
export const REQUEST_COOLDOWN_MS = 30 * 60 * 1000;
export const REQUEST_AMOUNT_LIMIT = { seeds: 50, crops: 50, coins: 10000 } as const;
export const DONATION_DAILY_LIMIT = 10;

export type CrewRole = 'leader' | 'co_leader' | 'member';
export type CrewRequestKind = 'seeds' | 'crops' | 'coins';

export const CREW_COLORS = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'teal',
] as const;
export type CrewColor = (typeof CREW_COLORS)[number];

export const CREW_EMBLEMS = [
  'capy',
  'carrot',
  'crown',
  'flower',
  'heart',
  'leaf',
  'star',
] as const;
export type CrewEmblem = (typeof CREW_EMBLEMS)[number];

export const crewFlagName = (color: CrewColor) => `flag_${color}`;
export const crewBadgeName = (shape: 'circle' | 'shield', color: CrewColor) =>
  `${shape}_${color}`;
export const crewEmblemName = (emblem: CrewEmblem) => `emblem_${emblem}`;

export type CrewMemberSummary = {
  user_id: string;
  nickname: string;
  role: CrewRole;
  joined_at: string;
};

const ROLE_RANK: Record<CrewRole, number> = { leader: 0, co_leader: 1, member: 2 };

// Crew hall order: leader first, then co-leaders, then members; online players
// before offline ones within each role; longest-serving first as a tiebreak.
export const sortCrewMembers = (
  members: CrewMemberSummary[],
  onlineUserIds: ReadonlySet<string>,
): CrewMemberSummary[] =>
  [...members].sort((left, right) => {
    const roleDiff = ROLE_RANK[left.role] - ROLE_RANK[right.role];
    if (roleDiff !== 0) return roleDiff;
    const onlineDiff =
      Number(onlineUserIds.has(right.user_id)) - Number(onlineUserIds.has(left.user_id));
    if (onlineDiff !== 0) return onlineDiff;
    return left.joined_at.localeCompare(right.joined_at);
  });

export type DonationBalances = {
  coins: number;
  seeds: Record<CropType, number>;
  harvests: Record<CropType, number>;
};

export const donorBalanceFor = (
  balances: DonationBalances,
  kind: CrewRequestKind,
  crop: CropType | null,
): number => {
  if (kind === 'coins') return Math.max(0, Math.floor(balances.coins) || 0);
  if (!crop) return 0;
  const amount = kind === 'seeds' ? balances.seeds[crop] : balances.harvests[crop];
  return Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0;
};

// A donation can never exceed what is still requested or what the donor has.
export const clampDonationAmount = (
  requestedAmount: number,
  donorBalance: number,
  remaining: number,
): number => {
  if (!Number.isFinite(requestedAmount) || requestedAmount < 1) return 0;
  const cap = Math.min(Math.floor(donorBalance) || 0, Math.max(0, Math.floor(remaining) || 0));
  return Math.max(0, Math.min(Math.floor(requestedAmount), cap));
};

export const requestRemaining = (amount: number, fulfilled: number) =>
  Math.max(0, amount - fulfilled);

export const requestProgressRatio = (amount: number, fulfilled: number) => {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const ratio = fulfilled / amount;
  return Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
};

export const isRequestDonatable = (
  request: { status: string; expires_at: string; amount: number; fulfilled: number },
  now: number,
) =>
  request.status === 'open' &&
  Date.parse(request.expires_at) > now &&
  requestRemaining(request.amount, request.fulfilled) > 0;

// Milliseconds until the player may post another request, or 0 when allowed now.
export const requestCooldownRemainingMs = (lastRequestAt: number | null, now: number) => {
  if (lastRequestAt === null || !Number.isFinite(lastRequestAt)) return 0;
  return Math.max(0, lastRequestAt + REQUEST_COOLDOWN_MS - now);
};

export const validateCrewName = (name: string) => {
  const trimmed = name.trim();
  return trimmed.length >= 2 && trimmed.length <= 24 ? trimmed : null;
};
