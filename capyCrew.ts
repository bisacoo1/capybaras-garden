import { getSupabaseClient } from './supabaseClient';
import { installGameSaveSnapshot, type GameSaveSnapshot } from './gameStore';
import { refreshSyncedSaveBaseline } from './accountSave';
import type { CropType } from './gameRules';
import {
  CREW_COLORS,
  CREW_EMBLEMS,
  crewBadgeName,
  crewEmblemName,
  crewFlagName,
  type CrewColor,
  type CrewEmblem,
  type CrewMemberSummary,
  type CrewRequestKind,
  type CrewRole,
} from './crewRules';

// Art lives in assets_new/capy_crew/ (logo/crew_logo + logo/crew_icon are copies of
// emblem_capy until dedicated logo art lands there).
export const CREW_ASSETS = {
  logo: require('./assets_new/capy_crew/logo/crew_logo.png'),
  icon: require('./assets_new/capy_crew/logo/crew_icon.png'),
  hallButton: require('./assets_new/capy_crew/button/btn_crew_hall.png'),
  send: require('./assets_new/capy_crew/chat/btn_send.png'),
  bubble: require('./assets_new/capy_crew/chat/chat_bubble.png'),
  tabGlobal: require('./assets_new/capy_crew/chat/chat_global.png'),
  tabCrew: require('./assets_new/capy_crew/chat/chat_crew.png'),
  crewBadgeSmall: require('./assets_new/capy_crew/chat/crew_badge_small.png'),
  unreadDot: require('./assets_new/capy_crew/chat/unread_dot.png'),
  donate: require('./assets_new/capy_crew/donate/btn_donate.png'),
  donateOff: require('./assets_new/capy_crew/donate/btn_donate_off.png'),
  donated: require('./assets_new/capy_crew/donate/btn_donated.png'),
  heartFloat: require('./assets_new/capy_crew/donate/heart_float.png'),
  panel: require('./assets_new/capy_crew/list/panel.png'),
  header: require('./assets_new/capy_crew/list/header.png'),
  row: require('./assets_new/capy_crew/list/row.png'),
  rowYou: require('./assets_new/capy_crew/list/row_you.png'),
  avatarFrame: require('./assets_new/capy_crew/list/avatar_frame.png'),
  btnBack: require('./assets_new/capy_crew/list/btn_back.png'),
  btnLeave: require('./assets_new/capy_crew/list/btn_leave.png'),
  btnVisit: require('./assets_new/capy_crew/list/btn_visit.png'),
  btnGift: require('./assets_new/capy_crew/list/btn_gift.png'),
  roleLeader: require('./assets_new/capy_crew/list/role_leader.png'),
  roleCoLeader: require('./assets_new/capy_crew/list/role_coleader.png'),
  roleMember: require('./assets_new/capy_crew/list/role_member.png'),
  statusOnline: require('./assets_new/capy_crew/list/status_online.png'),
  statusOffline: require('./assets_new/capy_crew/list/status_offline.png'),
  cardSeeds: require('./assets_new/capy_crew/requests/card_seed.png'),
  cardCrops: require('./assets_new/capy_crew/requests/card_crop.png'),
  cardCoins: require('./assets_new/capy_crew/requests/card_coin.png'),
  iconSeeds: require('./assets_new/capy_crew/requests/icon_seed.png'),
  iconCrops: require('./assets_new/capy_crew/requests/icon_crop.png'),
  iconCoins: require('./assets_new/capy_crew/requests/icon_coin.png'),
  progressFrame: require('./assets_new/capy_crew/requests/progress_frame.png'),
  progressFill: require('./assets_new/capy_crew/requests/progress_fill.png'),
  btnRequest: require('./assets_new/capy_crew/requests/btn_request.png'),
  swatchSelected: require('./assets_new/capy_crew/picker/swatch_selected.png'),
  swatches: {
    red: require('./assets_new/capy_crew/picker/swatch_red.png'),
    orange: require('./assets_new/capy_crew/picker/swatch_orange.png'),
    yellow: require('./assets_new/capy_crew/picker/swatch_yellow.png'),
    green: require('./assets_new/capy_crew/picker/swatch_green.png'),
    blue: require('./assets_new/capy_crew/picker/swatch_blue.png'),
    purple: require('./assets_new/capy_crew/picker/swatch_purple.png'),
    pink: require('./assets_new/capy_crew/picker/swatch_pink.png'),
    teal: require('./assets_new/capy_crew/picker/swatch_teal.png'),
  } as Record<CrewColor, number>,
  flags: {
    red: require('./assets_new/capy_crew/flags/flag_red.png'),
    orange: require('./assets_new/capy_crew/flags/flag_orange.png'),
    yellow: require('./assets_new/capy_crew/flags/flag_yellow.png'),
    green: require('./assets_new/capy_crew/flags/flag_green.png'),
    blue: require('./assets_new/capy_crew/flags/flag_blue.png'),
    purple: require('./assets_new/capy_crew/flags/flag_purple.png'),
    pink: require('./assets_new/capy_crew/flags/flag_pink.png'),
    teal: require('./assets_new/capy_crew/flags/flag_teal.png'),
  } as Record<CrewColor, number>,
  badges: {
    circle_red: require('./assets_new/capy_crew/badges/circle_red.png'),
    circle_orange: require('./assets_new/capy_crew/badges/circle_orange.png'),
    circle_yellow: require('./assets_new/capy_crew/badges/circle_yellow.png'),
    circle_green: require('./assets_new/capy_crew/badges/circle_green.png'),
    circle_blue: require('./assets_new/capy_crew/badges/circle_blue.png'),
    circle_purple: require('./assets_new/capy_crew/badges/circle_purple.png'),
    circle_pink: require('./assets_new/capy_crew/badges/circle_pink.png'),
    circle_teal: require('./assets_new/capy_crew/badges/circle_teal.png'),
    shield_red: require('./assets_new/capy_crew/badges/shield_red.png'),
    shield_orange: require('./assets_new/capy_crew/badges/shield_orange.png'),
    shield_yellow: require('./assets_new/capy_crew/badges/shield_yellow.png'),
    shield_green: require('./assets_new/capy_crew/badges/shield_green.png'),
    shield_blue: require('./assets_new/capy_crew/badges/shield_blue.png'),
    shield_purple: require('./assets_new/capy_crew/badges/shield_purple.png'),
    shield_pink: require('./assets_new/capy_crew/badges/shield_pink.png'),
    shield_teal: require('./assets_new/capy_crew/badges/shield_teal.png'),
  } as Record<string, number>,
  emblems: {
    capy: require('./assets_new/capy_crew/emblems/emblem_capy.png'),
    carrot: require('./assets_new/capy_crew/emblems/emblem_carrot.png'),
    crown: require('./assets_new/capy_crew/emblems/emblem_crown.png'),
    flower: require('./assets_new/capy_crew/emblems/emblem_flower.png'),
    heart: require('./assets_new/capy_crew/emblems/emblem_heart.png'),
    leaf: require('./assets_new/capy_crew/emblems/emblem_leaf.png'),
    star: require('./assets_new/capy_crew/emblems/emblem_star.png'),
  } as Record<CrewEmblem, number>,
};

export const flagAsset = (color: CrewColor) => CREW_ASSETS.flags[color];
export const badgeAsset = (shape: 'circle' | 'shield', color: CrewColor) =>
  CREW_ASSETS.badges[crewBadgeName(shape, color)];
export const emblemAsset = (emblem: CrewEmblem) => CREW_ASSETS.emblems[emblem];

export type MyCrew = {
  crew_id: string;
  name: string;
  color: CrewColor;
  flag: string;
  badge: string;
  emblem: string;
  my_role: CrewRole;
  joined_at: string;
  member_count: number;
};

export type CrewSummary = {
  crew_id: string;
  name: string;
  color: CrewColor;
  flag: string;
  badge: string;
  emblem: string;
  member_count: number;
  leader_nickname: string;
};

export type ChatMessage = {
  id: string;
  channel: 'global' | 'crew';
  crew_id: string | null;
  user_id: string;
  body: string;
  created_at: string;
};

export type CrewRequest = {
  id: string;
  crew_id: string;
  requester_id: string;
  kind: CrewRequestKind;
  crop: CropType | null;
  amount: number;
  fulfilled: number;
  status: 'open' | 'fulfilled' | 'cancelled';
  created_at: string;
  expires_at: string;
};

export type ChatReport = {
  report_id: string;
  reporter_nickname: string;
  reported_nickname: string;
  reported_user_id: string;
  message_id: string | null;
  message_body: string | null;
  reason: string | null;
  status: string;
  created_at: string;
};

export const SUPPORT_CONTACT = 'support@capybarasgarden.example.com';
export const CHAT_RULES = [
  'Be kind to every capybara.',
  'No swearing, bullying, or spam.',
  'Never share personal information (names, addresses, phone numbers).',
  'Ask a crew leader or use Report if someone is breaking the rules.',
];

const unwrap = <T,>(result: { data: T | null; error: { message: string } | null }): T => {
  if (result.error) throw new Error(result.error.message);
  if (result.data === null) throw new Error('The crew service did not respond.');
  return result.data;
};

export const fetchMyCrew = async (): Promise<MyCrew | null> => {
  const rows = unwrap(await getSupabaseClient().rpc('get_my_crew'));
  return (rows[0] as MyCrew | undefined) ?? null;
};

export const listCrews = async (): Promise<CrewSummary[]> =>
  unwrap(await getSupabaseClient().rpc('list_crews')) as CrewSummary[];

export const createCrew = async (input: {
  name: string;
  color: CrewColor;
  flag: string | null;
  badge: string | null;
  emblem: CrewEmblem;
}): Promise<string> =>
  unwrap(
    await getSupabaseClient().rpc('create_crew', {
      p_name: input.name,
      p_color: input.color,
      p_flag: input.flag,
      p_badge: input.badge,
      p_emblem: crewEmblemName(input.emblem),
    }),
  );

export const joinCrew = async (crewId: string): Promise<void> => {
  unwrap(await getSupabaseClient().rpc('join_crew', { p_crew_id: crewId }));
};

export const leaveCrew = async (): Promise<void> => {
  unwrap(await getSupabaseClient().rpc('leave_crew'));
};

export const updateCrew = async (input: {
  name: string;
  color: CrewColor;
  flag: string | null;
  badge: string | null;
  emblem: CrewEmblem;
}): Promise<void> => {
  unwrap(
    await getSupabaseClient().rpc('update_crew', {
      p_name: input.name,
      p_color: input.color,
      p_flag: input.flag,
      p_badge: input.badge,
      p_emblem: crewEmblemName(input.emblem),
    }),
  );
};

export const setCrewMemberRole = async (userId: string, role: 'co_leader' | 'member'): Promise<void> => {
  unwrap(
    await getSupabaseClient().rpc('set_crew_member_role', { p_user_id: userId, p_role: role }),
  );
};

export const fetchCrewMembers = async (crewId: string): Promise<CrewMemberSummary[]> =>
  unwrap(await getSupabaseClient().rpc('get_crew_members', { p_crew_id: crewId }));

export const fetchNicknames = async (userIds: string[]): Promise<Record<string, string>> => {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return {};
  const rows = unwrap(
    await getSupabaseClient().rpc('get_player_nicknames', { p_user_ids: unique }),
  );
  return Object.fromEntries(rows.map((row) => [row.user_id, row.nickname]));
};

const CHAT_PAGE_SIZE = 50;

export const fetchChatMessages = async (input: {
  channel: 'global' | 'crew';
  crewId: string | null;
  before?: string;
}): Promise<ChatMessage[]> => {
  let query = getSupabaseClient()
    .from('chat_messages')
    .select('id, channel, crew_id, user_id, body, created_at')
    .eq('channel', input.channel)
    .order('created_at', { ascending: false })
    .limit(CHAT_PAGE_SIZE);
  if (input.channel === 'crew' && input.crewId) {
    query = query.eq('crew_id', input.crewId);
  }
  if (input.before) {
    query = query.lt('created_at', input.before);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as ChatMessage[];
};

export const postChatMessage = async (
  channel: 'global' | 'crew',
  crewId: string | null,
  body: string,
): Promise<string> =>
  unwrap(
    await getSupabaseClient().rpc('post_chat_message', {
      p_channel: channel,
      p_crew_id: channel === 'crew' ? crewId : null,
      p_body: body,
    }),
  );

export const fetchCrewRequests = async (crewId: string): Promise<CrewRequest[]> => {
  const { data, error } = await getSupabaseClient()
    .from('crew_requests')
    .select('id, crew_id, requester_id, kind, crop, amount, fulfilled, status, created_at, expires_at')
    .eq('crew_id', crewId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as CrewRequest[];
};

export const createCrewRequest = async (
  kind: CrewRequestKind,
  crop: CropType | null,
  amount: number,
): Promise<string> =>
  unwrap(
    await getSupabaseClient().rpc('create_crew_request', {
      p_kind: kind,
      p_crop: crop,
      p_amount: amount,
    }),
  );

export const cancelCrewRequest = async (requestId: string): Promise<void> => {
  unwrap(await getSupabaseClient().rpc('cancel_crew_request', { p_request_id: requestId }));
};

export type DonationResult = { donated: number; remaining: number };

// The server moves the items between saves atomically and returns the donor's
// updated save; install it locally and refresh the sync baseline so the next
// sync does not mistake the donation for a conflict.
export const donateToRequest = async (
  userId: string,
  requestId: string,
  amount: number,
): Promise<DonationResult> => {
  const result = unwrap(
    await getSupabaseClient().rpc('donate_to_request', {
      p_request_id: requestId,
      p_amount: amount,
    }),
  ) as { donated?: unknown; remaining?: unknown; donor_save?: unknown };
  const donated = typeof result.donated === 'number' ? result.donated : 0;
  const remaining = typeof result.remaining === 'number' ? result.remaining : 0;
  if (result.donor_save && typeof result.donor_save === 'object') {
    await installGameSaveSnapshot(result.donor_save as GameSaveSnapshot);
    await refreshSyncedSaveBaseline(userId);
  }
  return { donated, remaining };
};

export const fetchMyDonationsToday = async (userId: string): Promise<number> => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const { count, error } = await getSupabaseClient()
    .from('crew_donations')
    .select('id', { count: 'exact', head: true })
    .eq('donor_id', userId)
    .gte('created_at', startOfDay.toISOString());
  if (error) throw new Error(error.message);
  return count ?? 0;
};

export const reportChatMessage = async (messageId: string, reason: string): Promise<void> => {
  unwrap(
    await getSupabaseClient().rpc('report_chat_message', {
      p_message_id: messageId,
      p_reason: reason,
    }),
  );
};

export const blockPlayer = async (userId: string): Promise<void> => {
  unwrap(await getSupabaseClient().rpc('block_player', { p_blocked_user_id: userId }));
};

export const fetchBlockedUserIds = async (): Promise<string[]> => {
  const rows = unwrap(await getSupabaseClient().rpc('list_my_blocked_players'));
  return rows.map((row) => row.user_id);
};

export const fetchIsAdmin = async (userId: string): Promise<boolean> => {
  const { data, error } = await getSupabaseClient()
    .from('player_profiles')
    .select('is_admin')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.is_admin === true;
};

export const adminListReports = async (): Promise<ChatReport[]> =>
  unwrap(await getSupabaseClient().rpc('admin_list_reports')) as ChatReport[];

export const adminResolveReport = async (
  reportId: string,
  action: 'delete_message' | 'reviewed',
): Promise<void> => {
  unwrap(
    await getSupabaseClient().rpc('admin_resolve_report', {
      p_report_id: reportId,
      p_action: action,
    }),
  );
};

export const adminBanUser = async (userId: string, reason: string): Promise<void> => {
  unwrap(
    await getSupabaseClient().rpc('admin_ban_user', { p_user_id: userId, p_reason: reason }),
  );
};

export const adminUnbanUser = async (userId: string): Promise<void> => {
  unwrap(await getSupabaseClient().rpc('admin_unban_user', { p_user_id: userId }));
};

export { CREW_COLORS, CREW_EMBLEMS, crewFlagName, crewBadgeName, crewEmblemName };
export type { CrewColor, CrewEmblem, CrewRole };
