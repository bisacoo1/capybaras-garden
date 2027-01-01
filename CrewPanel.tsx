import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Pressable,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { CROPS, CROP_TYPES_LIST, type CropType } from './gameRules';
import { getSupabaseClient } from './supabaseClient';
import { useGameStore, type FriendGiftContents } from './gameStore';
import { getSyncedCloudSave, refreshSyncedSaveBaseline } from './accountSave';
import { useSupabaseSession } from './eventTickets';
import { playSoundEffect } from './soundEffects';
import {
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
  CREW_COLORS,
  CREW_EMBLEMS,
  CREW_MAX_MEMBERS,
  DONATION_DAILY_LIMIT,
  clampDonationAmount,
  donorBalanceFor,
  isRequestDonatable,
  requestCooldownRemainingMs,
  requestProgressRatio,
  requestRemaining,
  sortCrewMembers,
  validateCrewName,
  type CrewColor,
  type CrewEmblem,
  type CrewMemberSummary,
  type CrewRequestKind,
} from './crewRules';
import {
  CREW_ASSETS,
  CHAT_RULES,
  SUPPORT_CONTACT,
  adminBanUser,
  adminListReports,
  adminResolveReport,
  blockPlayer,
  cancelCrewRequest,
  createCrew,
  createCrewRequest,
  donateToRequest,
  fetchBlockedUserIds,
  fetchChatMessages,
  fetchCrewMembers,
  fetchCrewRequests,
  fetchIsAdmin,
  fetchMyCrew,
  fetchMyDonationsToday,
  fetchNicknames,
  joinCrew,
  leaveCrew,
  listCrews,
  postChatMessage,
  reportChatMessage,
  setCrewMemberRole,
  updateCrew,
  type ChatMessage,
  type ChatReport,
  type CrewRequest,
  type CrewSummary,
  type MyCrew,
} from './capyCrew';

const CROP_TYPES: CropType[] = CROP_TYPES_LIST;
const SEED_ICONS: Record<CropType, number> = {
  carrot: require('./assets_new/items/seeds_carrot.png'),
  daisy: require('./assets_new/items/seeds_daisy.png'),
  strawberry: require('./assets_new/items/seeds_strawberry.png'),
  sunflower: require('./assets_new/items/seeds_sunflower.png'),
  cabbage: require('./assets_new/items/seeds_cabbage.png'),
  corn: require('./assets_new/items/seeds_corn.png'),
  eggplant: require('./assets_new/items/seeds_eggplant.png'),
  pumpkin: require('./assets_new/items/seeds_pumpkin.png'),
  watermelon: require('./assets_new/items/seeds_watermelon.png'),
  pineapple: require('./assets_new/items/seeds_pineapple.png'),
};
const CROP_ICONS: Record<CropType, number> = {
  carrot: require('./assets_new/items/carrot.png'),
  daisy: require('./assets_new/items/daisy.png'),
  strawberry: require('./assets_new/items/strawberry.png'),
  sunflower: require('./assets_new/items/sunflower.png'),
  cabbage: require('./assets_new/items/cabbage.png'),
  corn: require('./assets_new/items/corn.png'),
  eggplant: require('./assets_new/items/eggplant.png'),
  pumpkin: require('./assets_new/items/pumpkin.png'),
  watermelon: require('./assets_new/items/watermelon.png'),
  pineapple: require('./assets_new/items/pineapple.png'),
};
const COIN_ICON = require('./assets_new/items/coin.png');
const AVATAR = require('./assets_new/wardrobe/body/front_1.png');

type ChatTab = 'global' | 'crew';
type TimelineItem =
  | { type: 'message'; key: string; createdAt: string; message: ChatMessage }
  | { type: 'request'; key: string; createdAt: string; request: CrewRequest };

const timeLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

const requestCooldownLabel = (remainingMs: number) => {
  const totalSeconds = Math.ceil(remainingMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';

export default function CrewPanel({
  onClose,
  onVisitGarden,
  initialView = 'chat',
}: {
  onClose: () => void;
  onVisitGarden: (friend: { user_id: string; nickname: string }) => void;
  // The crew hall button opens the member list ('hall', shown centered);
  // the chat drawer toggle opens chat. Defaults to chat for other callers.
  initialView?: 'chat' | 'hall';
}) {
  const { width, height } = useWindowDimensions();
  const { user } = useSupabaseSession();
  const userId = user?.id ?? null;

  const [loading, setLoading] = useState(true);
  const [myCrew, setMyCrew] = useState<MyCrew | null>(null);
  const [notice, setNotice] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);

  // Chat state
  const [tab, setTab] = useState<ChatTab>('global');
  const [view, setView] = useState<'chat' | 'hall' | 'search'>(initialView);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [requests, setRequests] = useState<CrewRequest[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [lastSentAt, setLastSentAt] = useState(0);
  const [nicknames, setNicknames] = useState<Record<string, string>>({});
  const [blockedIds, setBlockedIds] = useState<ReadonlySet<string>>(new Set());
  const [unread, setUnread] = useState<Record<ChatTab, number>>({ global: 0, crew: 0 });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [reports, setReports] = useState<ChatReport[] | null>(null);

  // Hall state
  const [members, setMembers] = useState<CrewMemberSummary[]>([]);
  const [memberLoadError, setMemberLoadError] = useState('');
  const [onlineIds, setOnlineIds] = useState<ReadonlySet<string>>(new Set());
  const [editingCrew, setEditingCrew] = useState(false);
  const [giftTarget, setGiftTarget] = useState<CrewMemberSummary | null>(null);

  // Requests state
  const [donationsToday, setDonationsToday] = useState(0);
  const [myDonatedByRequest, setMyDonatedByRequest] = useState<Record<string, number>>({});
  const [requestSheetOpen, setRequestSheetOpen] = useState(false);
  const [donateTarget, setDonateTarget] = useState<CrewRequest | null>(null);
  const [heartBurstFor, setHeartBurstFor] = useState<string | null>(null);

  const tabRef = useRef(tab);
  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);
  const blockedRef = useRef<ReadonlySet<string>>(new Set());
  const messagesEndReachedLock = useRef(false);

  const coins = useGameStore((state) => state.coins);
  const seeds = useGameStore((state) => state.seeds);
  const harvests = useGameStore((state) => state.harvests);

  const isLandscape = width > height;
  const panelWidth = Math.min(width * 0.92, isLandscape ? 440 : 620);
  const panelHeight = height;
  // The hall (crew member list, crew search, create/edit crew) is a centered
  // modal over a dimmed scrim, like a clan page. Chat stays a side drawer.
  const centered = view !== 'chat';
  const centeredPanelHeight = Math.round(height * 0.92);
  const centeredLeft = Math.max(0, (width - panelWidth) / 2);
  const centeredTop = Math.max(0, (height - centeredPanelHeight) / 2);
  const crew = myCrew;

  const loadNicknames = useCallback(async (ids: string[]) => {
    const unique = [...new Set(ids)].filter(Boolean);
    if (unique.length === 0) return;
    setNicknames((current) => {
      const missing = unique.filter((id) => !(id in current));
      if (missing.length === 0) return current;
      void fetchNicknames(missing)
        .then((fetched) => {
          if (Object.keys(fetched).length > 0) {
            setNicknames((latest) => ({ ...latest, ...fetched }));
          }
        })
        .catch(() => undefined);
      return current;
    });
  }, []);

  const refreshMyCrew = useCallback(async () => {
    if (!userId) {
      setMyCrew(null);
      setLoading(false);
      return;
    }
    try {
      const [crewRow, blocked, admin] = await Promise.all([
        fetchMyCrew(),
        fetchBlockedUserIds().catch(() => [] as string[]),
        fetchIsAdmin(userId).catch(() => false),
      ]);
      setMyCrew(crewRow);
      setBlockedIds(new Set(blocked));
      blockedRef.current = new Set(blocked);
      setIsAdmin(admin);
      if (crewRow) {
        try {
          const memberRows = await fetchCrewMembers(crewRow.crew_id);
          setMembers(memberRows);
          setMemberLoadError('');
          setNicknames((current) => ({
            ...current,
            ...Object.fromEntries(memberRows.map((row) => [row.user_id, row.nickname])),
          }));
        } catch (error) {
          setMembers([]);
          setMemberLoadError('Please try again in a moment.');
          setErrorMessage(errorText(error));
        }
      }
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshMyCrew();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshMyCrew]);

  const loadChat = useCallback(
    async (channel: ChatTab, crewId: string | null) => {
      try {
        const rows = await fetchChatMessages({ channel, crewId });
        setMessages((current) => {
          const byId = new Map<string, ChatMessage>();
          for (const row of [...rows, ...current.filter((m) => m.channel === channel)]) {
            byId.set(row.id, row);
          }
          return [...byId.values()]
            .filter((m) => m.channel === channel)
            .sort((a, b) => b.created_at.localeCompare(a.created_at));
        });
        void loadNicknames(rows.map((row) => row.user_id));
        setUnread((current) => ({ ...current, [channel]: 0 }));
      } catch (error) {
        setErrorMessage(errorText(error));
      }
    },
    [loadNicknames],
  );

  const loadRequests = useCallback(async (crewId: string) => {
    try {
      const rows = await fetchCrewRequests(crewId);
      setRequests(rows);
      void loadNicknames(rows.map((row) => row.requester_id));
    } catch (error) {
      setErrorMessage(errorText(error));
    }
  }, [loadNicknames]);

  const loadMyDonationInfo = useCallback(
    async (crewId: string) => {
      if (!userId) return;
      try {
        const [today, requestRows] = await Promise.all([
          fetchMyDonationsToday(userId),
          fetchCrewRequests(crewId).catch(() => [] as CrewRequest[]),
        ]);
        setDonationsToday(today);
        if (requestRows.length > 0) {
          const client = getSupabaseClient();
          const { data } = await client
            .from('crew_donations')
            .select('request_id, amount')
            .eq('donor_id', userId)
            .in('request_id', requestRows.map((row) => row.id));
          const totals: Record<string, number> = {};
          for (const row of data ?? []) {
            totals[row.request_id] = (totals[row.request_id] ?? 0) + row.amount;
          }
          setMyDonatedByRequest(totals);
        }
      } catch {
        // Donation counters are advisory; the server enforces the real limits.
      }
    },
    [userId],
  );

  // Initial chat load + tab switches.
  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => {
      void loadChat(tab, tab === 'crew' ? crew?.crew_id ?? null : null);
      if (tab === 'crew' && crew) {
        void loadRequests(crew.crew_id);
        void loadMyDonationInfo(crew.crew_id);
      }
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, userId]);

  // Realtime subscriptions.
  useEffect(() => {
    if (!userId) return;
    const client = getSupabaseClient();
    const channels: RealtimeChannel[] = [];

    const globalChannel = client.channel('capy-chat-global');
    globalChannel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: 'channel=eq.global' },
      (payload) => {
        const row = payload.new as ChatMessage;
        if (!row?.id) return;
        void loadNicknames([row.user_id]);
        if (tabRef.current === 'global') {
          setMessages((current) =>
            current.some((m) => m.id === row.id) ? current : [row, ...current],
          );
        } else {
          setUnread((current) => ({ ...current, global: current.global + 1 }));
        }
      },
    );
    globalChannel.subscribe();
    channels.push(globalChannel);

    if (crew) {
      const crewChannel = client.channel(`capy-chat-crew-${crew.crew_id}`, {
        config: { presence: { key: userId } },
      });
      crewChannel.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `crew_id=eq.${crew.crew_id}` },
        (payload) => {
          const row = payload.new as ChatMessage;
          if (!row?.id) return;
          void loadNicknames([row.user_id]);
          if (tabRef.current === 'crew') {
            setMessages((current) =>
              current.some((m) => m.id === row.id) ? current : [row, ...current],
            );
          } else {
            setUnread((current) => ({ ...current, crew: current.crew + 1 }));
          }
        },
      );
      crewChannel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crew_requests', filter: `crew_id=eq.${crew.crew_id}` },
        () => {
          void loadRequests(crew.crew_id);
          void loadMyDonationInfo(crew.crew_id);
        },
      );
      crewChannel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crew_members', filter: `crew_id=eq.${crew.crew_id}` },
        () => {
          void fetchCrewMembers(crew.crew_id)
            .then((rows) => {
              setMembers(rows);
              setMemberLoadError('');
              setNicknames((current) => ({
                ...current,
                ...Object.fromEntries(rows.map((row) => [row.user_id, row.nickname])),
              }));
            })
              .catch((error) => {
                setMemberLoadError('Please try again in a moment.');
                setErrorMessage(errorText(error));
              });
        },
      );
      crewChannel.on('presence', { event: 'sync' }, () => {
        const state = crewChannel.presenceState() as Record<string, unknown>;
        setOnlineIds(new Set(Object.keys(state)));
      });
      crewChannel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await crewChannel.track({ user_id: userId });
        }
      });
      channels.push(crewChannel);
    }

    return () => {
      for (const channel of channels) {
        void client.removeChannel(channel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, crew?.crew_id]);

  const timeline = useMemo<TimelineItem[]>(() => {
    const visibleMessages = messages
      .filter((m) => m.channel === tab && !blockedIds.has(m.user_id))
      .map((m): TimelineItem => ({ type: 'message', key: `msg-${m.id}`, createdAt: m.created_at, message: m }));
    const requestItems: TimelineItem[] =
      tab === 'crew'
        ? requests.map((r): TimelineItem => ({ type: 'request', key: `req-${r.id}`, createdAt: r.created_at, request: r }))
        : [];
    return [...visibleMessages, ...requestItems].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [messages, requests, tab, blockedIds]);

  const sortedMembers = useMemo(
    () => sortCrewMembers(members, onlineIds),
    [members, onlineIds],
  );

  const lastOwnRequestAt = useMemo(() => {
    if (!userId) return null;
    const own = requests
      .filter((r) => r.requester_id === userId)
      .map((r) => Date.parse(r.created_at))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => b - a)[0];
    return own ?? null;
  }, [requests, userId]);

  const handleSend = async () => {
    const body = draft.trim();
    if (!userId || !body || sending) return;
    const now = Date.now();
    if (now - lastSentAt < CHAT_COOLDOWN_MS) {
      setErrorMessage('Please wait a moment before sending again.');
      return;
    }
    setSending(true);
    setErrorMessage('');
    try {
      await postChatMessage(tab, tab === 'crew' ? crew?.crew_id ?? null : null, body.slice(0, CHAT_MAX_LENGTH));
      playSoundEffect('button_tap');
      setDraft('');
      setLastSentAt(Date.now());
      void loadChat(tab, tab === 'crew' ? crew?.crew_id ?? null : null);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setSending(false);
    }
  };

  const loadOlder = async () => {
    if (loadingOlder || messagesEndReachedLock.current) return;
    const channelMessages = messages.filter((m) => m.channel === tab);
    if (channelMessages.length === 0) return;
    messagesEndReachedLock.current = true;
    setLoadingOlder(true);
    try {
      const oldest = channelMessages[channelMessages.length - 1];
      const rows = await fetchChatMessages({
        channel: tab,
        crewId: tab === 'crew' ? crew?.crew_id ?? null : null,
        before: oldest.created_at,
      });
      if (rows.length > 0) {
        void loadNicknames(rows.map((row) => row.user_id));
        setMessages((current) => {
          const byId = new Map(current.map((m) => [m.id, m]));
          for (const row of rows) byId.set(row.id, row);
          return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
        });
      }
    } catch {
      // Keep what we have; scrolling again will retry.
    } finally {
      setLoadingOlder(false);
      messagesEndReachedLock.current = false;
    }
  };

  const handleLeaveCrew = () => {
    playSoundEffect('button_tap');
    Alert.alert(
      'Leave Capy Crew?',
      crew?.my_role === 'leader'
        ? 'You are the leader. Leadership will pass to a co-leader, or your longest-serving member.'
        : 'You can join another crew later.',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Leave Crew',
          style: 'destructive',
          onPress: async () => {
            try {
              await leaveCrew();
              setMyCrew(null);
              setMembers([]);
              setMemberLoadError('');
              setRequests([]);
              setView('chat');
              setTab('global');
              setNotice('You left your crew.');
            } catch (error) {
              setErrorMessage(errorText(error));
            }
          },
        },
      ],
    );
  };

  const handleMessageAction = (message: ChatMessage) => {
    if (!userId || message.user_id === userId) return;
    playSoundEffect('button_tap');
    const sender = nicknames[message.user_id] ?? 'this player';
    Alert.alert(`Message from ${sender}`, practiceSafeMessage(), [
      {
        text: 'Report',
        onPress: async () => {
          try {
            await reportChatMessage(message.id, 'Reported from chat');
            setNotice('Thanks — the developer will review this message.');
          } catch (error) {
            setErrorMessage(errorText(error));
          }
        },
      },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => {
          Alert.alert(`Block ${sender}?`, 'You will no longer see their chat messages.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Block',
              style: 'destructive',
              onPress: async () => {
                try {
                  await blockPlayer(message.user_id);
                  setBlockedIds((current) => {
                    const next = new Set(current);
                    next.add(message.user_id);
                    blockedRef.current = next;
                    return next;
                  });
                  setNotice(`Blocked ${sender}.`);
                } catch (error) {
                  setErrorMessage(errorText(error));
                }
              },
            },
          ]);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const openReports = async () => {
    try {
      setReports(await adminListReports());
    } catch (error) {
      setErrorMessage(errorText(error));
    }
  };

  const sortedMembersForHall = sortedMembers;

  return (
    <View pointerEvents="box-none" style={styles.drawerOverlay}>
      {centered && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close crew hall"
          onPress={() => {
            playSoundEffect('button_tap');
            onClose();
          }}
          style={styles.centeredScrim}
        />
      )}
      <View
        style={[
          styles.backdrop,
          centered
            ? { width: panelWidth, height: centeredPanelHeight, left: centeredLeft, top: centeredTop }
            : { width: panelWidth + 36, height: panelHeight },
        ]}
      >
        <ImageBackground
          source={CREW_ASSETS.panel}
          style={{ width: panelWidth, height: centered ? centeredPanelHeight : panelHeight }}
          resizeMode="stretch"
        >
          <View style={styles.panelInner}>
            {loading ? (
              <View style={styles.centerFill}>
                <ActivityIndicator size="large" color="#7a4a21" />
              </View>
            ) : !userId ? (
              <GuestView onClose={onClose} />
            ) : view === 'search' && crew && !editingCrew ? (
              <CreateJoinView
                myCrew={null}
                searchOnly
                excludeCrewId={crew.crew_id}
                onCreated={async () => {
                  await refreshMyCrew();
                  setView('hall');
                }}
                onCancelledEditing={() => setView('hall')}
                setNotice={setNotice}
                setErrorMessage={setErrorMessage}
              />
            ) : !crew || editingCrew ? (
              <CreateJoinView
                myCrew={editingCrew ? crew : null}
                onCreated={async () => {
                  setEditingCrew(false);
                  await refreshMyCrew();
                }}
                onCancelledEditing={() => setEditingCrew(false)}
                setNotice={setNotice}
                setErrorMessage={setErrorMessage}
              />
            ) : view === 'hall' ? (
              <HallView
                crew={crew}
                members={sortedMembersForHall}
                memberLoadError={memberLoadError}
                onlineIds={onlineIds}
                userId={userId}
                panelWidth={panelWidth}
                onBack={() => setView('chat')}
                onClose={() => {
                  playSoundEffect('button_tap');
                  onClose();
                }}
                onSearch={() => setView('search')}
                onLeave={handleLeaveCrew}
                onVisit={(member) => onVisitGarden({ user_id: member.user_id, nickname: member.nickname })}
                onGift={(member) => setGiftTarget(member)}
                onEditCrew={() => setEditingCrew(true)}
                onRoleChange={async (member, role) => {
                  try {
                    await setCrewMemberRole(member.user_id, role);
                    await refreshMyCrew();
                    setNotice(`${member.nickname} is now ${role === 'co_leader' ? 'a co-leader' : 'a member'}.`);
                  } catch (error) {
                    setErrorMessage(errorText(error));
                  }
                }}
              />
            ) : (
              <KeyboardAvoidingView
                style={styles.fill}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              >
                <ChatView
                  compactRequestCards={panelWidth < 480}
                  userId={userId}
                  crew={crew}
                  tab={tab}
                  setTab={(next) => {
                    setTab(next);
                  }}
                  unread={unread}
                  timeline={timeline}
                  nicknames={nicknames}
                  draft={draft}
                  setDraft={setDraft}
                  sending={sending}
                  onSend={handleSend}
                  onLoadOlder={loadOlder}
                  loadingOlder={loadingOlder}
                  onMessageAction={handleMessageAction}
                  onOpenHall={() => setView('hall')}
                  onShowRules={() => setShowRules(true)}
                  isAdmin={isAdmin}
                  onOpenReports={openReports}
                  donationsToday={donationsToday}
                  myDonatedByRequest={myDonatedByRequest}
                  lastOwnRequestAt={lastOwnRequestAt}
                  onNewRequest={() => setRequestSheetOpen(true)}
                  onDonate={(request) => setDonateTarget(request)}
                  onCancelRequest={async (request) => {
                    try {
                      await cancelCrewRequest(request.id);
                      if (crew) void loadRequests(crew.crew_id);
                    } catch (error) {
                      setErrorMessage(errorText(error));
                    }
                  }}
                  heartBurstFor={heartBurstFor}
                  balances={{ coins, seeds, harvests }}
                />
              </KeyboardAvoidingView>
            )}

            {(notice || errorMessage) && (
              <Pressable onPress={() => { setNotice(''); setErrorMessage(''); }} style={styles.toast}>
                <Text style={[styles.toastText, errorMessage ? styles.toastError : null]}>
                  {errorMessage || notice}
                </Text>
              </Pressable>
            )}
          </View>
        </ImageBackground>
        {!centered && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Collapse chat panel"
            onPress={() => {
              playSoundEffect('button_tap');
              onClose();
            }}
            style={styles.collapseHandle}
          >
            <Text style={styles.collapseHandleText}>‹</Text>
          </Pressable>
        )}

        {showRules && (
          <RulesOverlay onClose={() => setShowRules(false)} />
        )}

        {reports !== null && (
          <ReportsOverlay
            reports={reports}
            onClose={() => setReports(null)}
            onChanged={openReports}
            setNotice={setNotice}
            setErrorMessage={setErrorMessage}
          />
        )}

        {requestSheetOpen && crew && (
          <RequestSheet
            compact={panelWidth < 360}
            lastOwnRequestAt={lastOwnRequestAt}
            onClose={() => setRequestSheetOpen(false)}
            onPost={async (kind, crop, amount) => {
              await createCrewRequest(kind, crop, amount);
              setRequestSheetOpen(false);
              void loadRequests(crew.crew_id);
              setNotice('Request posted to your crew chat!');
              playSoundEffect('gift_send');
            }}
            setErrorMessage={setErrorMessage}
          />
        )}

        {donateTarget && crew && (
          <DonateSheet
            request={donateTarget}
            balances={{ coins, seeds, harvests }}
            donationsToday={donationsToday}
            onClose={() => setDonateTarget(null)}
            onDonate={async (amount) => {
              const result = await donateToRequest(userId as string, donateTarget.id, amount);
              playSoundEffect('gift_send');
              setHeartBurstFor(donateTarget.id);
              setTimeout(() => setHeartBurstFor(null), 1600);
              setDonateTarget(null);
              setNotice(`You donated ${result.donated}! Thank you!`);
              void loadRequests(crew.crew_id);
              void loadMyDonationInfo(crew.crew_id);
            }}
            setErrorMessage={setErrorMessage}
          />
        )}

        {giftTarget && (
          <GiftSheet
            userId={userId as string}
            member={giftTarget}
            onClose={() => setGiftTarget(null)}
            setNotice={setNotice}
            setErrorMessage={setErrorMessage}
          />
        )}
      </View>
    </View>
  );
}

const practiceSafeMessage = () => 'Report or block this player if they break the chat rules.';

function GuestView({ onClose }: { onClose: () => void }) {
  return (
    <View style={styles.centerFill}>
      <Image source={CREW_ASSETS.logo} style={styles.logoImage} resizeMode="contain" />
      <Text style={styles.bigTitle}>Capy Crew</Text>
      <Text style={styles.bodyText}>
        Sign in to chat with other players, join a crew, and ask your crew for seeds, crops, and coins.
      </Text>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.primaryButton}>
        <Text style={styles.primaryButtonText}>Back to Garden</Text>
      </Pressable>
    </View>
  );
}

function CrewAppearancePicker({
  color,
  setColor,
  kind,
  setKind,
  shape,
  setShape,
  emblem,
  setEmblem,
}: {
  color: CrewColor;
  setColor: (color: CrewColor) => void;
  kind: 'flag' | 'badge';
  setKind: (kind: 'flag' | 'badge') => void;
  shape: 'circle' | 'shield';
  setShape: (shape: 'circle' | 'shield') => void;
  emblem: CrewEmblem;
  setEmblem: (emblem: CrewEmblem) => void;
}) {
  return (
    <View style={styles.pickerBlock}>
      <Text style={styles.pickerLabel}>Crew color</Text>
      <View style={styles.swatchRow}>
        {CREW_COLORS.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityLabel={`Color ${option}`}
            onPress={() => {
              playSoundEffect('button_tap');
              setColor(option);
            }}
            style={styles.swatchButton}
          >
            <Image source={CREW_ASSETS.swatches[option]} style={styles.swatch} resizeMode="contain" />
            {option === color && (
              <Image source={CREW_ASSETS.swatchSelected} style={styles.swatchSelected} resizeMode="contain" />
            )}
          </Pressable>
        ))}
      </View>
      <View style={styles.swatchRow}>
        <Pressable accessibilityRole="button" onPress={() => setKind('flag')} style={[styles.segment, kind === 'flag' && styles.segmentActive]}>
          <Text style={styles.segmentText}>Flag</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setKind('badge')} style={[styles.segment, kind === 'badge' && styles.segmentActive]}>
          <Text style={styles.segmentText}>Badge</Text>
        </Pressable>
        {kind === 'badge' && (
          <>
            <Pressable accessibilityRole="button" onPress={() => setShape('circle')} style={[styles.segment, shape === 'circle' && styles.segmentActive]}>
              <Text style={styles.segmentText}>Circle</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setShape('shield')} style={[styles.segment, shape === 'shield' && styles.segmentActive]}>
              <Text style={styles.segmentText}>Shield</Text>
            </Pressable>
          </>
        )}
      </View>
      <View style={styles.previewRow}>
        <Image
          source={kind === 'flag' ? CREW_ASSETS.flags[color] : CREW_ASSETS.badges[`${shape}_${color}`]}
          style={styles.previewImage}
          resizeMode="contain"
        />
        <Image source={CREW_ASSETS.emblems[emblem]} style={styles.previewImage} resizeMode="contain" />
      </View>
      <Text style={styles.pickerLabel}>Emblem</Text>
      <View style={styles.swatchRow}>
        {CREW_EMBLEMS.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityLabel={`Emblem ${option}`}
            onPress={() => {
              playSoundEffect('button_tap');
              setEmblem(option);
            }}
            style={styles.swatchButton}
          >
            <Image source={CREW_ASSETS.emblems[option]} style={styles.swatch} resizeMode="contain" />
            {option === emblem && (
              <Image source={CREW_ASSETS.swatchSelected} style={styles.swatchSelected} resizeMode="contain" />
            )}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function CreateJoinView({
  myCrew,
  searchOnly = false,
  excludeCrewId,
  onCreated,
  onCancelledEditing,
  setNotice,
  setErrorMessage,
}: {
  myCrew: MyCrew | null;
  searchOnly?: boolean;
  excludeCrewId?: string;
  onCreated: () => Promise<void> | void;
  onCancelledEditing: () => void;
  setNotice: (notice: string) => void;
  setErrorMessage: (message: string) => void;
}) {
  const [mode, setMode] = useState<'create' | 'join'>(searchOnly ? 'join' : 'create');
  const [name, setName] = useState(myCrew?.name ?? '');
  const [color, setColor] = useState<CrewColor>((myCrew?.color as CrewColor) || 'green');
  const [kind, setKind] = useState<'flag' | 'badge'>('flag');
  const [shape, setShape] = useState<'circle' | 'shield'>('circle');
  const [emblem, setEmblem] = useState<CrewEmblem>('capy');
  const [crews, setCrews] = useState<CrewSummary[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode === 'join' && !myCrew) {
      listCrews()
        .then((rows) => setCrews(rows.filter((item) => item.crew_id !== excludeCrewId)))
        .catch((error) => setErrorMessage(errorText(error)));
    }
  }, [mode, myCrew, excludeCrewId, setErrorMessage]);

  const appearance = {
    color,
    flag: kind === 'flag' ? `flag_${color}` : null,
    badge: kind === 'badge' ? `${shape}_${color}` : null,
    emblem,
  };

  const submitCreate = async () => {
    const validName = validateCrewName(name);
    if (!validName || busy) return;
    setBusy(true);
    setErrorMessage('');
    try {
      if (myCrew) {
        await updateCrew({ name: validName, ...appearance });
        setNotice('Crew updated!');
      } else {
        await createCrew({ name: validName, ...appearance });
        setNotice('Your Capy Crew was created!');
        playSoundEffect('gift_send');
      }
      await onCreated();
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.fill}>
      <Image source={CREW_ASSETS.logo} style={styles.logoSmall} resizeMode="contain" />
      <Text style={styles.bigTitle}>
        {searchOnly ? 'Search Crews' : myCrew ? 'Edit Crew' : 'Capy Crew'}
      </Text>
      {!myCrew && !searchOnly && (
        <View style={styles.segmentRow}>
          <Pressable accessibilityRole="button" onPress={() => setMode('create')} style={[styles.segment, mode === 'create' && styles.segmentActive]}>
            <Text style={styles.segmentText}>Create</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setMode('join')} style={[styles.segment, mode === 'join' && styles.segmentActive]}>
            <Text style={styles.segmentText}>Join</Text>
          </Pressable>
        </View>
      )}
      {searchOnly ? (
        <View style={styles.searchCrewHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to My Clan"
            onPress={onCancelledEditing}
            style={styles.searchBackButton}
          >
            <Text style={styles.searchBackText}>My Clan</Text>
          </Pressable>
        </View>
      ) : null}
      {(mode === 'create' && !searchOnly) || myCrew ? (
        <View style={styles.formBlock}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Crew name"
            placeholderTextColor="#a68b67"
            maxLength={24}
            style={styles.textInput}
            accessibilityLabel="Crew name"
          />
          <CrewAppearancePicker
            color={color}
            setColor={setColor}
            kind={kind}
            setKind={setKind}
            shape={shape}
            setShape={setShape}
            emblem={emblem}
            setEmblem={setEmblem}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy || validateCrewName(name) === null}
            onPress={submitCreate}
            style={[styles.primaryButton, (busy || validateCrewName(name) === null) && styles.disabledButton]}
          >
            <Text style={styles.primaryButtonText}>{busy ? '...' : myCrew ? 'Save Crew' : 'Create Crew'}</Text>
          </Pressable>
          {myCrew && (
            <Pressable accessibilityRole="button" onPress={onCancelledEditing} style={styles.ghostButton}>
              <Text style={styles.ghostButtonText}>Cancel</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <FlatList
          data={crews}
          keyExtractor={(item) => item.crew_id}
          style={styles.joinList}
          ListEmptyComponent={<Text style={styles.bodyText}>{searchOnly ? 'No crews are available to join yet.' : 'No crews yet — create the first Capy Crew!'}</Text>}
          renderItem={({ item }) => (
            <View style={styles.joinRow}>
              <Image source={CREW_ASSETS.emblems[(item.emblem.replace('emblem_', '') as CrewEmblem)] ?? CREW_ASSETS.icon} style={styles.joinEmblem} resizeMode="contain" />
              <View style={styles.joinRowText}>
                <Text style={styles.memberName}>{item.name}</Text>
                <Text style={styles.memberSub}>
                  Leader {item.leader_nickname} · {item.member_count}/{CREW_MAX_MEMBERS} members
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Join ${item.name}`}
                disabled={busy || item.member_count >= CREW_MAX_MEMBERS}
                onPress={async () => {
                  setBusy(true);
                  try {
                    await joinCrew(item.crew_id);
                    setNotice(`Welcome to ${item.name}!`);
                    playSoundEffect('gift_send');
                    await onCreated();
                  } catch (error) {
                    setErrorMessage(errorText(error));
                  } finally {
                    setBusy(false);
                  }
                }}
                style={[styles.smallButton, item.member_count >= CREW_MAX_MEMBERS && styles.disabledButton]}
              >
                <Text style={styles.smallButtonText}>{item.member_count >= CREW_MAX_MEMBERS ? 'Full' : 'Join'}</Text>
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}

function HallView({
  crew,
  members,
  memberLoadError,
  onlineIds,
  userId,
  panelWidth,
  onBack,
  onClose,
  onSearch,
  onLeave,
  onVisit,
  onGift,
  onEditCrew,
  onRoleChange,
}: {
  crew: MyCrew;
  members: CrewMemberSummary[];
  memberLoadError: string;
  onlineIds: ReadonlySet<string>;
  userId: string;
  panelWidth: number;
  onBack: () => void;
  onClose: () => void;
  onSearch: () => void;
  onLeave: () => void;
  onVisit: (member: CrewMemberSummary) => void;
  onGift: (member: CrewMemberSummary) => void;
  onEditCrew: () => void;
  onRoleChange: (member: CrewMemberSummary, role: 'co_leader' | 'member') => void;
}) {
  const isLeader = crew.my_role === 'leader';
  const memberCount = memberLoadError ? crew.member_count : members.length;
  const leader = members.find((member) => member.role === 'leader');
  const emblem = CREW_ASSETS.emblems[crew.emblem.replace('emblem_', '') as CrewEmblem] ?? CREW_ASSETS.icon;
  const badge = CREW_ASSETS.badges[crew.badge] ?? CREW_ASSETS.icon;
  const roleIcon = (role: CrewMemberSummary['role']) =>
    role === 'leader' ? CREW_ASSETS.roleLeader : role === 'co_leader' ? CREW_ASSETS.roleCoLeader : CREW_ASSETS.roleMember;
  return (
    <View style={[styles.fill, styles.hallScreen, { maxWidth: panelWidth }]}>
      <View style={styles.hallTopBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="My Crew chat"
          accessibilityState={{ selected: false }}
          onPress={() => { playSoundEffect('button_tap'); onBack(); }}
          style={styles.hallTabInactive}
        >
          <Text style={styles.hallTabTextInactive}>My Crew</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="My Clan members"
          accessibilityState={{ selected: true }}
          onPress={() => playSoundEffect('button_tap')}
          style={styles.hallTabActive}
        >
          <Text style={styles.hallTabTextActive}>My Clan</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search Crews"
          accessibilityState={{ selected: false }}
          onPress={() => { playSoundEffect('button_tap'); onSearch(); }}
          style={styles.hallTabInactive}
        >
          <Text style={styles.hallTabTextInactive}>Search Crews</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close crew hall"
          onPress={() => { playSoundEffect('button_tap'); onClose(); }}
          style={styles.hallCloseButton}
        >
          <Text style={styles.hallCloseText}>×</Text>
        </Pressable>
      </View>
      <View style={styles.crewSummaryCard}>
        <View style={styles.crewBadgeWrap}>
          <Image source={badge} style={styles.crewBadge} resizeMode="contain" />
          <Image source={emblem} style={styles.crewEmblem} resizeMode="contain" />
        </View>
        <View style={styles.crewSummaryText}>
          <Text style={styles.crewName} numberOfLines={1}>{crew.name}</Text>
          <Text style={styles.memberSub}>{memberCount}/{CREW_MAX_MEMBERS} members</Text>
          <Text style={styles.crewSummaryMeta} numberOfLines={1}>
            {leader ? `Leader: ${leader.nickname}` : `Your role: ${crew.my_role.replace('_', ' ')}`}
          </Text>
        </View>
        <View style={styles.summaryActions}>
          {isLeader && (
            <Pressable accessibilityRole="button" onPress={onEditCrew} style={styles.hallEditButton}>
              <Text style={styles.hallActionText}>Edit</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={onLeave} style={styles.hallLeaveButton}>
            <Text style={styles.hallLeaveText}>Leave</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.hallRosterHeader}>
        <Text style={styles.hallRosterTitle}>Members</Text>
        <Text style={styles.memberSub}>{memberCount}/{CREW_MAX_MEMBERS}</Text>
      </View>
      <FlatList
        data={members}
        keyExtractor={(item) => item.user_id}
        style={styles.hallList}
        contentContainerStyle={styles.hallListContent}
        ListEmptyComponent={
          <View style={styles.hallEmptyState}>
            <Text style={styles.hallEmptyTitle}>
              {memberLoadError ? 'Members could not be loaded' : 'No members to show'}
            </Text>
            <Text style={styles.memberSub}>
              {memberLoadError || 'Your crew member list will appear here.'}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => {
          const isYou = item.user_id === userId;
          const online = onlineIds.has(item.user_id);
          return (
            <ImageBackground source={isYou ? CREW_ASSETS.rowYou : CREW_ASSETS.row} style={styles.memberRow} resizeMode="stretch">
              <View style={styles.memberRank}>
                <Text style={styles.memberRankText}>{index + 1}</Text>
              </View>
              <View style={styles.avatarWrap}>
                <Image source={CREW_ASSETS.avatarFrame} style={styles.avatarFrame} resizeMode="contain" />
                <Image source={AVATAR} style={styles.avatar} resizeMode="contain" />
                <Image source={online ? CREW_ASSETS.statusOnline : CREW_ASSETS.statusOffline} style={styles.statusDot} resizeMode="contain" />
              </View>
              <View style={styles.memberRowText}>
                <Text style={styles.memberName} numberOfLines={1}>{item.nickname}{isYou ? ' (You)' : ''}</Text>
                <Text style={styles.memberSub} numberOfLines={1}>
                  {item.role.replace('_', ' ')} · {online ? 'Online' : 'Offline'}
                </Text>
              </View>
              <Image source={roleIcon(item.role)} style={styles.roleIcon} resizeMode="contain" />
              {!isYou && (
                <>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Visit ${item.nickname}`} onPress={() => { playSoundEffect('button_tap'); onVisit(item); }}>
                    <Image source={CREW_ASSETS.btnVisit} style={styles.rowAction} resizeMode="contain" />
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Gift ${item.nickname}`} onPress={() => { playSoundEffect('button_tap'); onGift(item); }}>
                    <Image source={CREW_ASSETS.btnGift} style={styles.rowAction} resizeMode="contain" />
                  </Pressable>
                </>
              )}
              {isLeader && !isYou && item.role !== 'leader' && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.role === 'co_leader' ? 'Demote' : 'Promote'} ${item.nickname}`}
                  onPress={() => onRoleChange(item, item.role === 'co_leader' ? 'member' : 'co_leader')}
                  style={styles.roleButton}
                >
                  <Text style={styles.roleButtonText}>{item.role === 'co_leader' ? '−C' : '+C'}</Text>
                </Pressable>
              )}
            </ImageBackground>
          );
        }}
      />
    </View>
  );
}

function ChatView(props: {
  userId: string;
  crew: MyCrew;
  compactRequestCards: boolean;
  tab: ChatTab;
  setTab: (tab: ChatTab) => void;
  unread: Record<ChatTab, number>;
  timeline: TimelineItem[];
  nicknames: Record<string, string>;
  draft: string;
  setDraft: (draft: string) => void;
  sending: boolean;
  onSend: () => void;
  onLoadOlder: () => void;
  loadingOlder: boolean;
  onMessageAction: (message: ChatMessage) => void;
  onOpenHall: () => void;
  onShowRules: () => void;
  isAdmin: boolean;
  onOpenReports: () => void;
  donationsToday: number;
  myDonatedByRequest: Record<string, number>;
  lastOwnRequestAt: number | null;
  onNewRequest: () => void;
  onDonate: (request: CrewRequest) => void;
  onCancelRequest: (request: CrewRequest) => void;
  heartBurstFor: string | null;
  balances: { coins: number; seeds: Record<CropType, number>; harvests: Record<CropType, number> };
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const cooldownLeft = requestCooldownRemainingMs(props.lastOwnRequestAt, nowMs);
  const isCoolingDown = cooldownLeft > 0;

  useEffect(() => {
    if (props.tab !== 'crew' || !isCoolingDown) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [props.tab, props.lastOwnRequestAt, isCoolingDown]);

  return (
    <View style={styles.fill}>
      {props.tab === 'crew' && (
        <View style={styles.chatHeader}>
          <Text style={[styles.crewName, styles.chatCrewName]} numberOfLines={1}>
            {props.crew.name}
          </Text>
          <Pressable accessibilityRole="button" onPress={props.onOpenHall} style={styles.smallButton}>
            <Text style={styles.smallButtonText}>Members</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.tabRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Global chat" accessibilityState={{ selected: props.tab === 'global' }} onPress={() => { playSoundEffect('button_tap'); props.setTab('global'); }} style={[styles.tabButton, props.tab === 'global' && styles.tabButtonActive]}>
          <Text style={[styles.tabLabel, props.tab === 'global' && styles.tabLabelActive]}>Global</Text>
          {props.unread.global > 0 && props.tab !== 'global' && (
            <View style={styles.unreadBadge}>
              <Image source={CREW_ASSETS.unreadDot} style={styles.unreadDot} resizeMode="contain" />
              <Text style={styles.unreadCount}>{props.unread.global}</Text>
            </View>
          )}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Crew chat" accessibilityState={{ selected: props.tab === 'crew' }} onPress={() => { playSoundEffect('button_tap'); props.setTab('crew'); }} style={[styles.tabButton, props.tab === 'crew' && styles.tabButtonActive]}>
          <Text style={[styles.tabLabel, props.tab === 'crew' && styles.tabLabelActive]}>Crew</Text>
          {props.unread.crew > 0 && props.tab !== 'crew' && (
            <View style={styles.unreadBadge}>
              <Image source={CREW_ASSETS.unreadDot} style={styles.unreadDot} resizeMode="contain" />
              <Text style={styles.unreadCount}>{props.unread.crew}</Text>
            </View>
          )}
        </Pressable>
        <Pressable accessibilityRole="button" onPress={props.onShowRules} style={styles.smallButton}>
          <Text style={styles.smallButtonText}>Rules</Text>
        </Pressable>
        {props.isAdmin && (
          <Pressable accessibilityRole="button" onPress={props.onOpenReports} style={styles.smallButton}>
            <Text style={styles.smallButtonText}>Reports</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        inverted
        data={props.timeline}
        keyExtractor={(item) => item.key}
        style={styles.chatList}
        contentContainerStyle={styles.chatListContent}
        onEndReached={() => props.onLoadOlder()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={props.loadingOlder ? <ActivityIndicator color="#7a4a21" /> : undefined}
        ListEmptyComponent={<Text style={styles.bodyText}>No messages yet — say hello!</Text>}
        renderItem={({ item }) =>
          item.type === 'message' ? (
            <MessageRow
              message={item.message}
              senderName={props.nicknames[item.message.user_id] ?? 'Capybara'}
              isOwn={item.message.user_id === props.userId}
              onAction={() => props.onMessageAction(item.message)}
            />
          ) : (
            <RequestCard
              request={item.request}
              requesterName={props.nicknames[item.request.requester_id] ?? 'Capybara'}
              isOwn={item.request.requester_id === props.userId}
              compact={props.compactRequestCards}
              donorBalance={donorBalanceFor(props.balances, item.request.kind, item.request.crop)}
              alreadyDonated={(props.myDonatedByRequest[item.request.id] ?? 0) > 0}
              showHeart={props.heartBurstFor === item.request.id}
              onDonate={() => props.onDonate(item.request)}
              onCancel={() => props.onCancelRequest(item.request)}
            />
          )
        }
      />

      <View style={styles.inputRow}>
        <TextInput
          value={props.draft}
          onChangeText={(text) => props.setDraft(text.slice(0, CHAT_MAX_LENGTH))}
          placeholder={props.tab === 'crew' ? 'Message your crew…' : 'Message everyone…'}
          placeholderTextColor="#a68b67"
          style={styles.chatInput}
          accessibilityLabel="Chat message"
          returnKeyType="send"
          onSubmitEditing={props.onSend}
        />
        {props.tab === 'crew' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isCoolingDown ? `Request available in ${requestCooldownLabel(cooldownLeft)}` : 'Request from your crew'}
            accessibilityState={{ disabled: isCoolingDown }}
            disabled={isCoolingDown}
            onPress={() => {
              playSoundEffect('button_tap');
              props.onNewRequest();
            }}
            style={[styles.requestActionButton, isCoolingDown && styles.requestActionButtonDisabled]}
          >
            <Text style={[styles.requestActionText, isCoolingDown && styles.requestActionTextDisabled]}>
              Request
            </Text>
            {isCoolingDown && (
              <Text style={[styles.requestActionTimer, styles.requestActionTextDisabled]}>
                {requestCooldownLabel(cooldownLeft)}
              </Text>
            )}
          </Pressable>
        )}
        <Text style={styles.charCount}>{props.draft.length}/{CHAT_MAX_LENGTH}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={props.sending || props.draft.trim().length === 0} onPress={props.onSend}>
          <Image source={CREW_ASSETS.send} style={[styles.sendImage, (props.sending || props.draft.trim().length === 0) && styles.faded]} resizeMode="contain" />
        </Pressable>
      </View>
    </View>
  );
}

function MessageRow({
  message,
  senderName,
  isOwn,
  onAction,
}: {
  message: ChatMessage;
  senderName: string;
  isOwn: boolean;
  onAction: () => void;
}) {
  return (
    <Pressable onPress={isOwn ? undefined : onAction} style={[styles.messageRow, isOwn && styles.messageRowOwn]}>
      <View style={[styles.messageBubble, isOwn && styles.messageBubbleOwn]}>
        <View style={styles.messageMeta}>
          <Text style={[styles.senderName, isOwn && styles.senderNameOwn]}>{senderName}</Text>
          <Text style={styles.messageTime}>{timeLabel(message.created_at)}</Text>
        </View>
        <Text style={styles.messageBody}>{message.body}</Text>
      </View>
    </Pressable>
  );
}

function RequestCard({
  request,
  requesterName,
  isOwn,
  compact,
  donorBalance,
  alreadyDonated,
  showHeart,
  onDonate,
  onCancel,
}: {
  request: CrewRequest;
  requesterName: string;
  isOwn: boolean;
  compact: boolean;
  donorBalance: number;
  alreadyDonated: boolean;
  showHeart: boolean;
  onDonate: () => void;
  onCancel: () => void;
}) {
  const kindIcon =
    request.kind === 'seeds' ? CREW_ASSETS.iconSeeds : request.kind === 'crops' ? CREW_ASSETS.iconCrops : CREW_ASSETS.iconCoins;
  const itemIcon =
    request.kind === 'coins'
      ? COIN_ICON
      : request.crop
        ? request.kind === 'seeds'
          ? SEED_ICONS[request.crop]
          : CROP_ICONS[request.crop]
        : COIN_ICON;
  const itemLabel =
    request.kind === 'coins'
      ? 'Coins'
      : request.crop
        ? `${CROPS[request.crop].label} ${request.kind === 'seeds' ? 'seeds' : 'crops'}`
        : '';
  const [nowMs] = useState(() => Date.now());
  const donatable = isRequestDonatable(request, nowMs);
  const progress = requestProgressRatio(request.amount, request.fulfilled);
  const [heartScale] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!showHeart) return;
    heartScale.setValue(0);
    Animated.sequence([
      Animated.timing(heartScale, { toValue: 1.25, duration: 220, useNativeDriver: true }),
      Animated.timing(heartScale, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
  }, [showHeart, heartScale]);

  return (
    <View style={[styles.requestCard, compact && styles.requestCardCompact]}>
      <View style={styles.requestCardTop}>
        <Image source={kindIcon} style={[styles.requestKindIcon, compact && styles.requestKindIconCompact]} resizeMode="contain" />
        <View style={styles.requestCardText}>
          <Text style={styles.requestSenderName} numberOfLines={1}>{requesterName}</Text>
          <Text style={[styles.requestTitle, compact && styles.requestTitleCompact]} numberOfLines={2}>
            Needs {itemLabel} ×{request.amount}
          </Text>
        </View>
      </View>
      <View style={[styles.requestCardFooter, compact && styles.requestCardFooterCompact]}>
        <View style={styles.requestProgressInfo}>
          <Image source={itemIcon} style={[styles.requestItemIcon, compact && styles.requestItemIconCompact]} resizeMode="contain" />
          <Text style={[styles.requestAmount, compact && styles.requestAmountCompact]} numberOfLines={1}>
            {request.fulfilled}/{request.amount}
          </Text>
          <View style={styles.requestProgressTrack}>
            <View style={[styles.requestProgressFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        </View>
        <View style={[styles.requestCardActions, compact && styles.requestCardActionsCompact]}>
          {isOwn ? (
            donatable ? (
              <Pressable
                accessibilityRole="button"
                onPress={onCancel}
                style={[styles.smallButton, compact && styles.requestCancelButtonCompact]}
              >
                <Text style={[styles.smallButtonText, compact && styles.requestCancelButtonTextCompact]}>
                  Cancel request
                </Text>
              </Pressable>
            ) : (
              <Text style={[styles.requestDoneText, compact && styles.requestDoneTextCompact]}>{request.status === 'fulfilled' ? 'Fulfilled' : 'Closed'}</Text>
            )
          ) : request.status === 'fulfilled' ? (
            <View style={styles.donatedRow}>
              <Image source={CREW_ASSETS.donated} style={[styles.donateButtonImage, compact && styles.donateButtonImageCompact]} resizeMode="contain" />
              {alreadyDonated && <Image source={CREW_ASSETS.heartFloat} style={[styles.heartIcon, compact && styles.heartIconCompact]} resizeMode="contain" />}
            </View>
          ) : request.status !== 'open' || !donatable ? (
            <Text style={[styles.requestDoneText, compact && styles.requestDoneTextCompact]}>Closed</Text>
          ) : alreadyDonated ? (
            <View style={styles.donatedRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Donate more" onPress={() => { playSoundEffect('button_tap'); onDonate(); }}>
                <Image source={CREW_ASSETS.donated} style={[styles.donateButtonImage, compact && styles.donateButtonImageCompact]} resizeMode="contain" />
              </Pressable>
              <Animated.Image source={CREW_ASSETS.heartFloat} style={[styles.heartIcon, compact && styles.heartIconCompact, { transform: [{ scale: heartScale }] }]} resizeMode="contain" />
            </View>
          ) : donorBalance <= 0 ? (
            <Image source={CREW_ASSETS.donateOff} style={[styles.donateButtonImage, compact && styles.donateButtonImageCompact]} resizeMode="contain" />
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Donate" onPress={() => { playSoundEffect('button_tap'); onDonate(); }}>
              <Image source={CREW_ASSETS.donate} style={[styles.donateButtonImage, compact && styles.donateButtonImageCompact]} resizeMode="contain" />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

function SheetShell({
  children,
  onClose,
  compact = false,
  showClose = true,
}: {
  children: React.ReactNode;
  onClose: () => void;
  compact?: boolean;
  showClose?: boolean;
}) {
  return (
    <View style={[styles.sheetBackdrop, compact && styles.sheetBackdropCompact]}>
      <View style={[styles.sheet, compact && styles.sheetCompact]}>
        {children}
        {showClose && (
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.ghostButton}>
            <Text style={styles.ghostButtonText}>Close</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function RequestSheet({
  compact,
  lastOwnRequestAt,
  onClose,
  onPost,
  setErrorMessage,
}: {
  compact: boolean;
  lastOwnRequestAt: number | null;
  onClose: () => void;
  onPost: (kind: CrewRequestKind, crop: CropType | null, amount: number) => Promise<void>;
  setErrorMessage: (message: string) => void;
}) {
  const [kind, setKind] = useState<CrewRequestKind>('seeds');
  const [crop, setCrop] = useState<CropType>('carrot');
  const [amount, setAmount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [nowMs] = useState(() => Date.now());
  const cooldownLeft = requestCooldownRemainingMs(lastOwnRequestAt, nowMs);
  const maxAmount = kind === 'coins' ? 10000 : 50;
  const kinds: { value: CrewRequestKind; label: string; icon: number }[] = [
    { value: 'seeds', label: 'Seeds', icon: CREW_ASSETS.iconSeeds },
    { value: 'crops', label: 'Crops', icon: CREW_ASSETS.iconCrops },
    { value: 'coins', label: 'Coins', icon: CREW_ASSETS.iconCoins },
  ];
  return (
    <SheetShell onClose={onClose} compact={compact} showClose={false}>
      <Text style={[styles.sheetTitle, compact && styles.sheetTitleCompact]}>New crew request</Text>
      <View style={styles.kindRow}>
        {kinds.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            onPress={() => { playSoundEffect('button_tap'); setKind(option.value); setAmount(1); }}
            style={[styles.kindButton, compact && styles.kindButtonCompact, kind === option.value && styles.kindButtonActive]}
          >
            <Image source={option.icon} style={[styles.kindIcon, compact && styles.kindIconCompact]} resizeMode="contain" />
            <Text style={[styles.kindLabel, compact && styles.kindLabelCompact]}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
      {kind !== 'coins' && (
        <View style={styles.kindRow}>
          {CROP_TYPES.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={`Crop ${option}`}
              onPress={() => { playSoundEffect('button_tap'); setCrop(option); }}
              style={[styles.cropButton, compact && styles.cropButtonCompact, crop === option && styles.kindButtonActive]}
            >
              <Image source={kind === 'seeds' ? SEED_ICONS[option] : CROP_ICONS[option]} style={styles.requestItemIcon} resizeMode="contain" />
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.amountRow}>
        <Pressable accessibilityRole="button" onPress={() => setAmount((v) => Math.max(1, v - 1))} style={styles.stepperButton}>
          <Text style={styles.stepperText}>−</Text>
        </Pressable>
        <Text style={styles.amountText}>{amount}</Text>
        <Pressable accessibilityRole="button" onPress={() => setAmount((v) => Math.min(maxAmount, v + 1))} style={styles.stepperButton}>
          <Text style={styles.stepperText}>+</Text>
        </Pressable>
      </View>
      {cooldownLeft > 0 && (
        <Text style={styles.bodyText}>You can post again in {Math.ceil(cooldownLeft / 60000)} minutes.</Text>
      )}
      <View style={styles.requestActions}>
        <Pressable
          accessibilityRole="button"
          disabled={busy || cooldownLeft > 0}
          onPress={async () => {
            setBusy(true);
            setErrorMessage('');
            try {
              await onPost(kind, kind === 'coins' ? null : crop, amount);
            } catch (error) {
              setErrorMessage(errorText(error));
            } finally {
              setBusy(false);
            }
          }}
          style={[styles.primaryButton, styles.requestSubmitButton, (busy || cooldownLeft > 0) && styles.disabledButton]}
        >
          <Text style={styles.primaryButtonText}>Post request</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.requestCloseButton}>
          <Text style={styles.ghostButtonText}>Close</Text>
        </Pressable>
      </View>
    </SheetShell>
  );
}

function DonateSheet({
  request,
  balances,
  donationsToday,
  onClose,
  onDonate,
  setErrorMessage,
}: {
  request: CrewRequest;
  balances: { coins: number; seeds: Record<CropType, number>; harvests: Record<CropType, number> };
  donationsToday: number;
  onClose: () => void;
  onDonate: (amount: number) => Promise<void>;
  setErrorMessage: (message: string) => void;
}) {
  const donorBalance = donorBalanceFor(balances, request.kind, request.crop);
  const remaining = requestRemaining(request.amount, request.fulfilled);
  const maxGive = clampDonationAmount(Number.MAX_SAFE_INTEGER, donorBalance, remaining);
  const [amount, setAmount] = useState(Math.min(maxGive || 1, remaining || 1));
  const [busy, setBusy] = useState(false);
  const clamped = clampDonationAmount(amount, donorBalance, remaining);
  return (
    <SheetShell onClose={onClose}>
      <Text style={styles.sheetTitle}>Donate</Text>
      <Text style={styles.bodyText}>
        They still need {remaining}. You have {donorBalance}. Donations today: {donationsToday}/{DONATION_DAILY_LIMIT}
      </Text>
      <View style={styles.amountRow}>
        <Pressable accessibilityRole="button" onPress={() => setAmount((v) => Math.max(1, v - 1))} style={styles.stepperButton}>
          <Text style={styles.stepperText}>−</Text>
        </Pressable>
        <TextInput
          value={String(amount)}
          onChangeText={(text) => {
            const parsed = Number.parseInt(text.replace(/[^0-9]/g, ''), 10);
            setAmount(Number.isFinite(parsed) ? parsed : 0);
          }}
          keyboardType="number-pad"
          style={styles.amountInput}
          accessibilityLabel="Donation amount"
        />
        <Pressable accessibilityRole="button" onPress={() => setAmount((v) => Math.min(Math.max(1, maxGive), v + 1))} style={styles.stepperButton}>
          <Text style={styles.stepperText}>+</Text>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={busy || clamped < 1 || donationsToday >= DONATION_DAILY_LIMIT}
        onPress={async () => {
          setBusy(true);
          setErrorMessage('');
          try {
            await onDonate(clamped);
          } catch (error) {
            setErrorMessage(errorText(error));
          } finally {
            setBusy(false);
          }
        }}
        style={[styles.primaryButton, (busy || clamped < 1 || donationsToday >= DONATION_DAILY_LIMIT) && styles.disabledButton]}
      >
        <Text style={styles.primaryButtonText}>Donate {clamped > 0 ? clamped : ''}</Text>
      </Pressable>
    </SheetShell>
  );
}

function GiftSheet({
  userId,
  member,
  onClose,
  setNotice,
  setErrorMessage,
}: {
  userId: string;
  member: CrewMemberSummary;
  onClose: () => void;
  setNotice: (notice: string) => void;
  setErrorMessage: (message: string) => void;
}) {
  const coins = useGameStore((state) => state.coins);
  const gems = useGameStore((state) => state.gems);
  const seeds = useGameStore((state) => state.seeds);
  const payFriendGift = useGameStore((state) => state.payFriendGift);
  const [draft, setDraft] = useState<Record<'coins' | 'gems' | CropType, string>>({
    coins: '', gems: '', carrot: '', daisy: '', strawberry: '', sunflower: '', cabbage: '', corn: '', eggplant: '', pumpkin: '', watermelon: '', pineapple: '',
  });
  const [busy, setBusy] = useState(false);
  const parse = (value: string): number | null => {
    if (value === '') return 0;
    return /^\d+$/.test(value) ? Number(value) : null;
  };
  const send = async () => {
    if (busy) return;
    const parsed = {
      coins: parse(draft.coins),
      gems: parse(draft.gems),
      carrot: parse(draft.carrot),
      daisy: parse(draft.daisy),
      strawberry: parse(draft.strawberry),
      sunflower: parse(draft.sunflower),
      cabbage: parse(draft.cabbage),
      corn: parse(draft.corn),
      eggplant: parse(draft.eggplant),
      pumpkin: parse(draft.pumpkin),
      watermelon: parse(draft.watermelon),
      pineapple: parse(draft.pineapple),
    };
    if (Object.values(parsed).some((v) => v === null)) {
      setErrorMessage('Enter whole-number amounts for each gift item.');
      return;
    }
    const contents: FriendGiftContents = {
      coins: parsed.coins ?? 0,
      gems: parsed.gems ?? 0,
      seeds: {
        carrot: parsed.carrot ?? 0,
        daisy: parsed.daisy ?? 0,
        strawberry: parsed.strawberry ?? 0,
        sunflower: parsed.sunflower ?? 0,
        cabbage: parsed.cabbage ?? 0,
        corn: parsed.corn ?? 0,
        eggplant: parsed.eggplant ?? 0,
        pumpkin: parsed.pumpkin ?? 0,
        watermelon: parsed.watermelon ?? 0,
        pineapple: parsed.pineapple ?? 0,
      },
    };
    const total = contents.coins + contents.gems + Object.values(contents.seeds).reduce((a, b) => a + b, 0);
    if (total === 0) {
      setErrorMessage('Choose at least one item to send.');
      return;
    }
    if (contents.coins > coins || contents.gems > gems || CROP_TYPES.some((c) => seeds[c] < contents.seeds[c])) {
      setErrorMessage('You do not have enough coins, gems, or seeds for this gift.');
      return;
    }
    if (!userId) {
      setErrorMessage('Sign in to send gifts.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    try {
      const expectedSave = await getSyncedCloudSave(userId);
      const messageId = `crew-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const { data, error } = await getSupabaseClient().rpc('send_friend_gift', {
        p_recipient_id: member.user_id,
        p_coins: contents.coins,
        p_gems: contents.gems,
        p_seeds: contents.seeds,
        p_message_id: messageId,
        p_expected_save: expectedSave,
      });
      if (error) throw new Error(error.message);
      if (!data) throw new Error('The gift was not confirmed by the server.');
      await refreshSyncedSaveBaseline(userId);
      const payment = payFriendGift(contents);
      playSoundEffect('gift_send');
      onClose();
      setNotice(
        payment === 'paid'
          ? `Gift sent to ${member.nickname}!`
          : `Gift sent to ${member.nickname}, but your local balance could not update. Sync your garden before spending more.`,
      );
    } catch (error) {
      const message = errorText(error);
      setErrorMessage(
        message.includes('accepted friend')
          ? 'Gifts can only be sent to accepted friends. Send a friend request first (Friends panel), then gift from here.'
          : message,
      );
    } finally {
      setBusy(false);
    }
  };
  const fields: { key: 'coins' | 'gems' | CropType; label: string; available: number }[] = [
    { key: 'coins', label: 'Coins', available: coins },
    { key: 'gems', label: 'Gems', available: gems },
    ...CROP_TYPES.map((crop) => ({ key: crop as 'coins' | 'gems' | CropType, label: `${CROPS[crop].label} seeds`, available: seeds[crop] })),
  ];
  return (
    <SheetShell onClose={onClose}>
      <Text style={styles.sheetTitle}>Gift to {member.nickname}</Text>
      {fields.map((field) => (
        <View key={field.key} style={styles.giftFieldRow}>
          <Text style={styles.giftFieldLabel}>{field.label} (have {field.available})</Text>
          <TextInput
            value={draft[field.key]}
            onChangeText={(text) => setDraft((current) => ({ ...current, [field.key]: text }))}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor="#a68b67"
            style={styles.giftInput}
            accessibilityLabel={field.label}
          />
        </View>
      ))}
      <Pressable accessibilityRole="button" disabled={busy} onPress={send} style={[styles.primaryButton, busy && styles.disabledButton]}>
        <Text style={styles.primaryButtonText}>Send gift</Text>
      </Pressable>
    </SheetShell>
  );
}

function RulesOverlay({ onClose }: { onClose: () => void }) {
  return (
    <SheetShell onClose={onClose}>
      <Text style={styles.sheetTitle}>Chat rules</Text>
      {CHAT_RULES.map((rule) => (
        <Text key={rule} style={styles.ruleText}>• {rule}</Text>
      ))}
      <Text style={styles.ruleText}>Need help? Contact {SUPPORT_CONTACT}</Text>
    </SheetShell>
  );
}

function ReportsOverlay({
  reports,
  onClose,
  onChanged,
  setNotice,
  setErrorMessage,
}: {
  reports: ChatReport[];
  onClose: () => void;
  onChanged: () => Promise<void>;
  setNotice: (notice: string) => void;
  setErrorMessage: (message: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const act = async (report: ChatReport, action: 'delete' | 'ban' | 'dismiss') => {
    setBusyId(report.report_id);
    setErrorMessage('');
    try {
      if (action === 'ban') {
        await adminBanUser(report.reported_user_id, 'Banned from chat by developer');
        await adminResolveReport(report.report_id, 'delete_message');
        setNotice(`${report.reported_nickname} was banned from chat.`);
      } else if (action === 'delete') {
        await adminResolveReport(report.report_id, 'delete_message');
        setNotice('Message deleted.');
      } else {
        await adminResolveReport(report.report_id, 'reviewed');
        setNotice('Report dismissed.');
      }
      await onChanged();
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setBusyId(null);
    }
  };
  return (
    <SheetShell onClose={onClose}>
      <Text style={styles.sheetTitle}>Chat reports (developer)</Text>
      {reports.length === 0 ? (
        <Text style={styles.bodyText}>No open reports. 🎉</Text>
      ) : (
        reports.map((report) => (
          <View key={report.report_id} style={styles.reportRow}>
            <Text style={styles.reportText}>
              {report.reporter_nickname} reported {report.reported_nickname}:
            </Text>
            {report.message_body ? <Text style={styles.reportBody}>“{report.message_body}”</Text> : null}
            <View style={styles.reportActions}>
              <Pressable disabled={busyId === report.report_id} onPress={() => void act(report, 'delete')} style={styles.smallButton}>
                <Text style={styles.smallButtonText}>Delete msg</Text>
              </Pressable>
              <Pressable disabled={busyId === report.report_id} onPress={() => void act(report, 'ban')} style={styles.smallButton}>
                <Text style={styles.smallButtonText}>Ban user</Text>
              </Pressable>
              <Pressable disabled={busyId === report.report_id} onPress={() => void act(report, 'dismiss')} style={styles.smallButton}>
                <Text style={styles.smallButtonText}>Dismiss</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </SheetShell>
  );
}

const styles = StyleSheet.create({
  drawerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 50,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'visible',
  },
  centeredScrim: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(43,26,12,0.45)',
  },
  panelInner: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 34,
    paddingBottom: 16,
  },
  collapseHandle: {
    position: 'absolute',
    right: 0,
    top: '43%',
    zIndex: 5,
    width: 36,
    height: 92,
    borderWidth: 2,
    borderLeftWidth: 0,
    borderTopRightRadius: 14,
    borderBottomRightRadius: 14,
    borderColor: '#70411f',
    backgroundColor: '#f29b22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collapseHandleText: { color: '#fff7e8', fontSize: 36, lineHeight: 42, fontWeight: '900' },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 12 },
  fill: { flex: 1, gap: 8 },
  logoImage: { width: 150, height: 150 },
  logoSmall: { width: 84, height: 84, alignSelf: 'center' },
  bigTitle: { fontSize: 26, fontWeight: '900', color: '#5d3a17', textAlign: 'center' },
  bodyText: { fontSize: 14, color: '#7a5a33', textAlign: 'center', lineHeight: 20 },
  primaryButton: {
    backgroundColor: '#6db04c',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#4c7a33',
    paddingVertical: 10,
    paddingHorizontal: 22,
    alignItems: 'center',
  },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '900' },
  ghostButton: { paddingVertical: 8, alignItems: 'center' },
  ghostButtonText: { color: '#8a6a42', fontSize: 14, fontWeight: '700' },
  disabledButton: { opacity: 0.45 },
  smallButton: {
    backgroundColor: '#f3e3c3',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  smallButtonText: { color: '#7a4a21', fontSize: 13, fontWeight: '800' },
  textInput: {
    backgroundColor: '#fffaf0',
    borderWidth: 2,
    borderColor: '#c9a86a',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 16,
    color: '#5d3a17',
  },
  formBlock: { gap: 10, marginTop: 4 },
  segmentRow: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  segment: {
    backgroundColor: '#f3e3c3',
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 16,
  },
  segmentActive: { backgroundColor: '#6db04c', borderColor: '#4c7a33' },
  segmentText: { color: '#5d3a17', fontWeight: '900', fontSize: 14 },
  pickerBlock: { gap: 7 },
  pickerLabel: { fontSize: 13, fontWeight: '900', color: '#7a4a21' },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  swatchButton: { width: 40, height: 40 },
  swatch: { width: 40, height: 40 },
  swatchSelected: { position: 'absolute', inset: -4, width: 48, height: 48 },
  previewRow: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  previewImage: { width: 54, height: 54 },
  joinList: { flex: 1, marginTop: 4 },
  joinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fffaf0',
    borderWidth: 1.5,
    borderColor: '#d9bd8a',
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
  },
  joinEmblem: { width: 40, height: 40 },
  joinRowText: { flex: 1 },
  hallScreen: { paddingTop: 4 },
  hallTopBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    marginBottom: 8,
  },
  hallTabActive: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    borderBottomColor: '#fffaf0',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    backgroundColor: '#fffaf0',
    paddingHorizontal: 6,
  },
  hallTabTextActive: { color: '#5d3a17', fontSize: 14, fontWeight: '900' },
  hallTabInactive: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#80613d',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    backgroundColor: '#7c5a37',
    paddingHorizontal: 4,
  },
  hallTabTextInactive: { color: '#fff6df', fontSize: 12, fontWeight: '900', textAlign: 'center' },
  hallCloseButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#6a2d20',
    backgroundColor: '#b84a3b',
  },
  hallCloseText: { color: '#ffffff', fontSize: 28, fontWeight: '900', lineHeight: 30 },
  searchCrewHeader: { alignItems: 'flex-end', marginBottom: 8 },
  searchBackButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    borderRadius: 10,
    backgroundColor: '#fffaf0',
  },
  searchBackText: { color: '#5d3a17', fontSize: 13, fontWeight: '900' },
  crewSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 98,
    padding: 10,
    borderWidth: 2,
    borderColor: '#80613d',
    borderRadius: 12,
    backgroundColor: '#f7eccd',
  },
  crewBadgeWrap: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  crewBadge: { width: 72, height: 72, position: 'absolute' },
  crewEmblem: { width: 40, height: 40 },
  crewSummaryText: { flex: 1, gap: 3 },
  crewName: { fontSize: 19, fontWeight: '900', color: '#5d3a17' },
  crewSummaryMeta: { fontSize: 11, fontWeight: '800', color: '#8a6a42' },
  summaryActions: { alignItems: 'flex-end', justifyContent: 'center', gap: 6 },
  hallEditButton: {
    minWidth: 58,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#4c7a33',
    borderRadius: 10,
    backgroundColor: '#6db04c',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  hallLeaveButton: {
    minWidth: 58,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#9b4b31',
    borderRadius: 10,
    backgroundColor: '#d95c48',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  hallActionText: { color: '#ffffff', fontSize: 12, fontWeight: '900' },
  hallLeaveText: { color: '#ffffff', fontSize: 12, fontWeight: '900' },
  hallRosterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 6,
    paddingHorizontal: 4,
    paddingBottom: 4,
    borderBottomWidth: 2,
    borderBottomColor: '#80613d',
  },
  hallRosterTitle: { color: '#5d3a17', fontSize: 16, fontWeight: '900', textTransform: 'uppercase' },
  hallList: { flex: 1, minHeight: 0 },
  hallListContent: { paddingVertical: 2, gap: 5 },
  hallEmptyState: {
    flex: 1,
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  hallEmptyTitle: { color: '#5d3a17', fontSize: 15, fontWeight: '900' },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    height: 66,
    minHeight: 66,
    flexGrow: 0,
    flexShrink: 0,
    gap: 6,
  },
  memberRank: {
    width: 24,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    backgroundColor: '#f3e3c3',
  },
  memberRankText: { color: '#7a4a21', fontSize: 12, fontWeight: '900' },
  avatarWrap: { width: 52, height: 52 },
  avatarFrame: { width: 52, height: 52, position: 'absolute' },
  avatar: { width: 38, height: 38, marginLeft: 7, marginTop: 6 },
  statusDot: { width: 16, height: 16, position: 'absolute', right: -2, bottom: -2 },
  memberRowText: { flex: 1 },
  memberName: { fontSize: 15, fontWeight: '900', color: '#5d3a17' },
  memberSub: { fontSize: 12, color: '#8a6a42', fontWeight: '700' },
  roleIcon: { width: 36, height: 36 },
  rowAction: { width: 44, height: 44 },
  roleButton: {
    backgroundColor: '#f3e3c3',
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    borderRadius: 8,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleButtonText: { color: '#7a4a21', fontWeight: '900', fontSize: 12 },
  chatHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  chatCrewName: { flex: 1, fontSize: 16 },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabButton: {
    width: 68,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    borderRadius: 12,
    backgroundColor: '#f3e3c3',
  },
  tabButtonActive: { backgroundColor: '#6db04c', borderColor: '#4c7a33' },
  tabLabel: { color: '#7a4a21', fontSize: 13, fontWeight: '900' },
  tabLabelActive: { color: '#ffffff' },
  unreadBadge: { position: 'absolute', top: -2, right: -2 },
  unreadDot: { width: 26, height: 26 },
  unreadCount: {
    position: 'absolute',
    inset: 0,
    textAlign: 'center',
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    lineHeight: 26,
  },
  requestActionButton: {
    minWidth: 72,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderWidth: 2,
    borderColor: '#4c7a33',
    borderRadius: 12,
    backgroundColor: '#6db04c',
  },
  requestActionButtonDisabled: { borderColor: '#c9a86a', backgroundColor: '#f3e3c3' },
  requestActionText: { color: '#ffffff', fontSize: 11, fontWeight: '900', textAlign: 'center' },
  requestActionTextDisabled: { color: '#7a5a33' },
  requestActionTimer: { fontSize: 10, fontWeight: '900', lineHeight: 12 },
  chatList: { flex: 1 },
  chatListContent: { paddingVertical: 8, gap: 8 },
  messageRow: { alignItems: 'flex-start', maxWidth: '88%' },
  messageRowOwn: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  messageBubble: {
    backgroundColor: '#fffaf0',
    borderWidth: 1.5,
    borderColor: '#d9bd8a',
    borderRadius: 14,
    borderTopLeftRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  messageBubbleOwn: { backgroundColor: '#e9f4dd', borderColor: '#9cc184', borderTopLeftRadius: 14, borderTopRightRadius: 4 },
  messageMeta: { flexDirection: 'row', gap: 6, alignItems: 'baseline' },
  senderName: { fontSize: 12, fontWeight: '900', color: '#a8582c' },
  senderNameOwn: { color: '#4c7a33' },
  messageTime: { fontSize: 10, color: '#a68b67' },
  messageBody: { fontSize: 15, color: '#4a3419', lineHeight: 20 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chatInput: {
    flex: 1,
    backgroundColor: '#fffaf0',
    borderWidth: 2,
    borderColor: '#c9a86a',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 16,
    color: '#5d3a17',
  },
  charCount: { fontSize: 11, color: '#a68b67', fontWeight: '700', width: 52, textAlign: 'center' },
  sendImage: { width: 46, height: 46 },
  faded: { opacity: 0.4 },
  requestCard: {
    alignSelf: 'stretch',
    marginHorizontal: 28,
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
    backgroundColor: '#f3e3c3',
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    borderRadius: 12,
  },
  requestCardCompact: { paddingHorizontal: 8, paddingVertical: 6, gap: 6 },
  requestCardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  requestKindIcon: { width: 34, height: 34 },
  requestKindIconCompact: { width: 28, height: 28 },
  requestCardText: { flex: 1 },
  requestSenderName: { fontSize: 13, fontWeight: '900', color: '#a8582c' },
  requestTitle: { fontSize: 13, fontWeight: '800', color: '#5d3a17' },
  requestTitleCompact: { fontSize: 12 },
  requestCardFooter: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
  requestCardFooterCompact: { gap: 4 },
  requestProgressInfo: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  requestProgressTrack: { flex: 1, minWidth: 24, height: 10, overflow: 'hidden', borderRadius: 5, backgroundColor: '#dbc79b' },
  requestProgressFill: { height: '100%', borderRadius: 5, backgroundColor: '#77b84a' },
  requestItemIcon: { width: 24, height: 24 },
  requestItemIconCompact: { width: 18, height: 18 },
  requestAmount: { fontSize: 13, fontWeight: '900', color: '#5d3a17' },
  requestAmountCompact: { fontSize: 11 },
  requestCardActions: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  requestCardActionsCompact: { minHeight: 30 },
  requestCancelButtonCompact: { paddingHorizontal: 7, paddingVertical: 4 },
  requestCancelButtonTextCompact: { fontSize: 11 },
  donateButtonImage: { width: 118, height: 40 },
  donateButtonImageCompact: { width: 88, height: 30 },
  donatedRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heartIcon: { width: 36, height: 36 },
  heartIconCompact: { width: 28, height: 28 },
  requestDoneText: { fontSize: 13, fontWeight: '900', color: '#8a6a42' },
  requestDoneTextCompact: { fontSize: 11 },
  sheetBackdrop: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(43,26,12,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    zIndex: 20,
  },
  sheetBackdropCompact: { padding: 8 },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    backgroundColor: '#fdf3dd',
    borderWidth: 2,
    borderColor: '#a8582c',
    borderRadius: 20,
    padding: 16,
    gap: 10,
  },
  sheetCompact: { maxHeight: '94%', padding: 10, gap: 8 },
  sheetTitle: { fontSize: 20, fontWeight: '900', color: '#5d3a17', textAlign: 'center' },
  sheetTitleCompact: { fontSize: 18 },
  kindRow: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  kindButton: {
    alignItems: 'center',
    gap: 2,
    padding: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#d9bd8a',
    backgroundColor: '#fffaf0',
    minWidth: 84,
  },
  kindButtonCompact: { flex: 1, minWidth: 0, padding: 4 },
  kindButtonActive: { borderColor: '#6db04c', backgroundColor: '#e9f4dd' },
  kindIcon: { width: 40, height: 40 },
  kindIconCompact: { width: 28, height: 28 },
  kindLabel: { fontSize: 13, fontWeight: '900', color: '#5d3a17' },
  kindLabelCompact: { fontSize: 11 },
  cropButton: {
    padding: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#d9bd8a',
    backgroundColor: '#fffaf0',
  },
  cropButtonCompact: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  requestActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  requestSubmitButton: { flex: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  requestCloseButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  stepperButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#a8582c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperText: { color: '#fff7e8', fontSize: 22, fontWeight: '900', lineHeight: 24 },
  amountText: { fontSize: 26, fontWeight: '900', color: '#5d3a17', minWidth: 70, textAlign: 'center' },
  amountInput: {
    minWidth: 90,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '900',
    color: '#5d3a17',
    backgroundColor: '#fffaf0',
    borderWidth: 2,
    borderColor: '#c9a86a',
    borderRadius: 12,
    paddingVertical: 6,
  },
  giftFieldRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  giftFieldLabel: { fontSize: 14, fontWeight: '800', color: '#5d3a17', flex: 1 },
  giftInput: {
    width: 96,
    backgroundColor: '#fffaf0',
    borderWidth: 1.5,
    borderColor: '#c9a86a',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 15,
    color: '#5d3a17',
    textAlign: 'center',
  },
  ruleText: { fontSize: 14, color: '#6b4d27', lineHeight: 20 },
  reportRow: {
    backgroundColor: '#fffaf0',
    borderWidth: 1.5,
    borderColor: '#d9bd8a',
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  reportText: { fontSize: 13, fontWeight: '800', color: '#5d3a17' },
  reportBody: { fontSize: 13, color: '#7a5a33', fontStyle: 'italic' },
  reportActions: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  toast: {
    position: 'absolute',
    bottom: 14,
    left: 18,
    right: 18,
    backgroundColor: '#5d3a17',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastText: { color: '#fff7e8', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  toastError: { color: '#ffd9c2' },
});
