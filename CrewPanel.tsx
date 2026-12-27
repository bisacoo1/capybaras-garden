import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { CROPS, type CropType } from './gameRules';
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

const CROP_TYPES: CropType[] = ['carrot', 'daisy', 'strawberry', 'sunflower'];
const SEED_ICONS: Record<CropType, number> = {
  carrot: require('./assets_new/items/seeds_carrot.png'),
  daisy: require('./assets_new/items/seeds_daisy.png'),
  strawberry: require('./assets_new/items/seeds_strawberry.png'),
  sunflower: require('./assets_new/items/seeds_sunflower.png'),
};
const CROP_ICONS: Record<CropType, number> = {
  carrot: require('./assets_new/items/carrot.png'),
  daisy: require('./assets_new/items/daisy.png'),
  strawberry: require('./assets_new/items/strawberry.png'),
  sunflower: require('./assets_new/items/sunflower.png'),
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

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';

export default function CrewPanel({
  onClose,
  onVisitGarden,
}: {
  onClose: () => void;
  onVisitGarden: (friend: { user_id: string; nickname: string }) => void;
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
  const [view, setView] = useState<'chat' | 'hall'>('chat');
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

  const panelWidth = Math.min(width * 0.96, height * 0.94 * 0.75, 620);
  const panelHeight = panelWidth / 0.75;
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
        const memberRows = await fetchCrewMembers(crewRow.crew_id).catch(() => []);
        setMembers(memberRows);
        setNicknames((current) => ({
          ...current,
          ...Object.fromEntries(memberRows.map((row) => [row.user_id, row.nickname])),
        }));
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
              setNicknames((current) => ({
                ...current,
                ...Object.fromEntries(rows.map((row) => [row.user_id, row.nickname])),
              }));
            })
            .catch(() => undefined);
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
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ImageBackground source={CREW_ASSETS.panel} style={{ width: panelWidth, height: panelHeight }} resizeMode="contain">
          <View style={styles.panelInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close Capy Crew"
              onPress={() => {
                playSoundEffect('button_tap');
                onClose();
              }}
              style={styles.closeButton}
            >
              <Text style={styles.closeButtonText}>✕</Text>
            </Pressable>

            {loading ? (
              <View style={styles.centerFill}>
                <ActivityIndicator size="large" color="#7a4a21" />
              </View>
            ) : !userId ? (
              <GuestView onClose={onClose} />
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
                onlineIds={onlineIds}
                userId={userId}
                panelWidth={panelWidth}
                onBack={() => setView('chat')}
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
              <ChatView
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
    </Modal>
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
  onCreated,
  onCancelledEditing,
  setNotice,
  setErrorMessage,
}: {
  myCrew: MyCrew | null;
  onCreated: () => Promise<void> | void;
  onCancelledEditing: () => void;
  setNotice: (notice: string) => void;
  setErrorMessage: (message: string) => void;
}) {
  const [mode, setMode] = useState<'create' | 'join'>(myCrew ? 'create' : 'create');
  const [name, setName] = useState(myCrew?.name ?? '');
  const [color, setColor] = useState<CrewColor>((myCrew?.color as CrewColor) || 'green');
  const [kind, setKind] = useState<'flag' | 'badge'>('flag');
  const [shape, setShape] = useState<'circle' | 'shield'>('circle');
  const [emblem, setEmblem] = useState<CrewEmblem>('capy');
  const [crews, setCrews] = useState<CrewSummary[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode === 'join' && !myCrew) {
      listCrews().then(setCrews).catch((error) => setErrorMessage(errorText(error)));
    }
  }, [mode, myCrew, setErrorMessage]);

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
      <Text style={styles.bigTitle}>{myCrew ? 'Edit Crew' : 'Capy Crew'}</Text>
      {!myCrew && (
        <View style={styles.segmentRow}>
          <Pressable accessibilityRole="button" onPress={() => setMode('create')} style={[styles.segment, mode === 'create' && styles.segmentActive]}>
            <Text style={styles.segmentText}>Create</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setMode('join')} style={[styles.segment, mode === 'join' && styles.segmentActive]}>
            <Text style={styles.segmentText}>Join</Text>
          </Pressable>
        </View>
      )}
      {mode === 'create' || myCrew ? (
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
          ListEmptyComponent={<Text style={styles.bodyText}>No crews yet — create the first Capy Crew!</Text>}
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
  onlineIds,
  userId,
  panelWidth,
  onBack,
  onLeave,
  onVisit,
  onGift,
  onEditCrew,
  onRoleChange,
}: {
  crew: MyCrew;
  members: CrewMemberSummary[];
  onlineIds: ReadonlySet<string>;
  userId: string;
  panelWidth: number;
  onBack: () => void;
  onLeave: () => void;
  onVisit: (member: CrewMemberSummary) => void;
  onGift: (member: CrewMemberSummary) => void;
  onEditCrew: () => void;
  onRoleChange: (member: CrewMemberSummary, role: 'co_leader' | 'member') => void;
}) {
  const isLeader = crew.my_role === 'leader';
  const roleIcon = (role: CrewMemberSummary['role']) =>
    role === 'leader' ? CREW_ASSETS.roleLeader : role === 'co_leader' ? CREW_ASSETS.roleCoLeader : CREW_ASSETS.roleMember;
  return (
    <View style={styles.fill}>
      <Image source={CREW_ASSETS.header} style={{ width: panelWidth * 0.86, height: panelWidth * 0.86 * (228 / 1008) }} resizeMode="contain" />
      <View style={styles.crewTitleRow}>
        <Image source={CREW_ASSETS.icon} style={styles.headerIcon} resizeMode="contain" />
        <Text style={styles.crewName}>{crew.name}</Text>
        <Text style={styles.memberSub}>
          {members.length}/{CREW_MAX_MEMBERS}
        </Text>
        {isLeader && (
          <Pressable accessibilityRole="button" onPress={onEditCrew} style={styles.smallButton}>
            <Text style={styles.smallButtonText}>Edit</Text>
          </Pressable>
        )}
      </View>
      <FlatList
        data={members}
        keyExtractor={(item) => item.user_id}
        style={styles.hallList}
        contentContainerStyle={styles.hallListContent}
        renderItem={({ item }) => {
          const isYou = item.user_id === userId;
          const online = onlineIds.has(item.user_id);
          return (
            <ImageBackground source={isYou ? CREW_ASSETS.rowYou : CREW_ASSETS.row} style={styles.memberRow} resizeMode="stretch">
              <View style={styles.avatarWrap}>
                <Image source={CREW_ASSETS.avatarFrame} style={styles.avatarFrame} resizeMode="contain" />
                <Image source={AVATAR} style={styles.avatar} resizeMode="contain" />
                <Image source={online ? CREW_ASSETS.statusOnline : CREW_ASSETS.statusOffline} style={styles.statusDot} resizeMode="contain" />
              </View>
              <View style={styles.memberRowText}>
                <Text style={styles.memberName} numberOfLines={1}>{item.nickname}{isYou ? ' (You)' : ''}</Text>
                <Text style={styles.memberSub}>{online ? 'Online' : 'Offline'}</Text>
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
      <View style={styles.hallButtons}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to chat" onPress={() => { playSoundEffect('button_tap'); onBack(); }}>
          <Image source={CREW_ASSETS.btnBack} style={styles.hallButtonImage} resizeMode="contain" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Leave crew" onPress={onLeave}>
          <Image source={CREW_ASSETS.btnLeave} style={styles.hallButtonImage} resizeMode="contain" />
        </Pressable>
      </View>
    </View>
  );
}

function ChatView(props: {
  userId: string;
  crew: MyCrew;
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
  const [nowMs] = useState(() => Date.now());
  const cooldownLeft = requestCooldownRemainingMs(props.lastOwnRequestAt, nowMs);
  const cooldownMinutes = Math.ceil(cooldownLeft / 60000);
  return (
    <View style={styles.fill}>
      <View style={styles.chatHeader}>
        <Image source={CREW_ASSETS.icon} style={styles.headerIcon} resizeMode="contain" />
        <Text style={styles.crewName} numberOfLines={1}>{props.crew.name}</Text>
        <Pressable accessibilityRole="button" onPress={props.onOpenHall} style={styles.smallButton}>
          <Text style={styles.smallButtonText}>Members</Text>
        </Pressable>
      </View>

      <View style={styles.tabRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Global chat" onPress={() => { playSoundEffect('button_tap'); props.setTab('global'); }} style={styles.tabButton}>
          <Image source={CREW_ASSETS.tabGlobal} style={[styles.tabImage, props.tab === 'global' && styles.tabActive]} resizeMode="contain" />
          {props.unread.global > 0 && props.tab !== 'global' && (
            <View style={styles.unreadBadge}>
              <Image source={CREW_ASSETS.unreadDot} style={styles.unreadDot} resizeMode="contain" />
              <Text style={styles.unreadCount}>{props.unread.global}</Text>
            </View>
          )}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Crew chat" onPress={() => { playSoundEffect('button_tap'); props.setTab('crew'); }} style={styles.tabButton}>
          <Image source={CREW_ASSETS.tabCrew} style={[styles.tabImage, props.tab === 'crew' && styles.tabActive]} resizeMode="contain" />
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

      {props.tab === 'crew' && (
        <View style={styles.requestBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="New request" onPress={() => { playSoundEffect('button_tap'); props.onNewRequest(); }}>
            <Image source={CREW_ASSETS.btnRequest} style={styles.requestButtonImage} resizeMode="contain" />
          </Pressable>
          <Text style={styles.requestHint}>
            {cooldownLeft > 0 ? `Next request in ${cooldownMinutes} min · ` : ''}
            Donations today: {props.donationsToday}/{DONATION_DAILY_LIMIT}
          </Text>
        </View>
      )}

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
  donorBalance,
  alreadyDonated,
  showHeart,
  onDonate,
  onCancel,
}: {
  request: CrewRequest;
  requesterName: string;
  isOwn: boolean;
  donorBalance: number;
  alreadyDonated: boolean;
  showHeart: boolean;
  onDonate: () => void;
  onCancel: () => void;
}) {
  const card =
    request.kind === 'seeds' ? CREW_ASSETS.cardSeeds : request.kind === 'crops' ? CREW_ASSETS.cardCrops : CREW_ASSETS.cardCoins;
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
  const remaining = requestRemaining(request.amount, request.fulfilled);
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
    <ImageBackground source={card} style={styles.requestCard} resizeMode="stretch">
      <View style={styles.requestCardContent}>
        <View style={styles.requestCardTop}>
          <Image source={kindIcon} style={styles.requestKindIcon} resizeMode="contain" />
          <View style={styles.requestCardText}>
            <Text style={styles.requestTitle} numberOfLines={1}>
              {requesterName} needs {itemLabel}
            </Text>
            <View style={styles.requestItemRow}>
              <Image source={itemIcon} style={styles.requestItemIcon} resizeMode="contain" />
              <Text style={styles.requestAmount}>
                ×{request.amount} · got {request.fulfilled}
                {request.status === 'fulfilled' ? ' · Fulfilled!' : request.status === 'cancelled' ? ' · Cancelled' : remaining > 0 ? ` · ${remaining} to go` : ''}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.progressWrap}>
          <Image source={CREW_ASSETS.progressFrame} style={styles.progressFrame} resizeMode="stretch" />
          <View style={[styles.progressFillClip, { width: `${Math.round(progress * 100)}%` }]}>
            <Image source={CREW_ASSETS.progressFill} style={styles.progressFill} resizeMode="stretch" />
          </View>
        </View>
        <View style={styles.requestCardActions}>
          {isOwn ? (
            donatable ? (
              <Pressable accessibilityRole="button" onPress={onCancel} style={styles.smallButton}>
                <Text style={styles.smallButtonText}>Cancel request</Text>
              </Pressable>
            ) : (
              <Text style={styles.requestDoneText}>{request.status === 'fulfilled' ? 'Fulfilled — thank you, crew!' : 'Closed'}</Text>
            )
          ) : request.status === 'fulfilled' ? (
            <View style={styles.donatedRow}>
              <Image source={CREW_ASSETS.donated} style={styles.donateButtonImage} resizeMode="contain" />
              {alreadyDonated && <Image source={CREW_ASSETS.heartFloat} style={styles.heartIcon} resizeMode="contain" />}
            </View>
          ) : request.status !== 'open' || !donatable ? (
            <Text style={styles.requestDoneText}>Closed</Text>
          ) : alreadyDonated ? (
            <View style={styles.donatedRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Donate more" onPress={() => { playSoundEffect('button_tap'); onDonate(); }}>
                <Image source={CREW_ASSETS.donated} style={styles.donateButtonImage} resizeMode="contain" />
              </Pressable>
              <Animated.Image source={CREW_ASSETS.heartFloat} style={[styles.heartIcon, { transform: [{ scale: heartScale }] }]} resizeMode="contain" />
            </View>
          ) : donorBalance <= 0 ? (
            <Image source={CREW_ASSETS.donateOff} style={styles.donateButtonImage} resizeMode="contain" />
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Donate" onPress={() => { playSoundEffect('button_tap'); onDonate(); }}>
              <Image source={CREW_ASSETS.donate} style={styles.donateButtonImage} resizeMode="contain" />
            </Pressable>
          )}
        </View>
      </View>
    </ImageBackground>
  );
}

function SheetShell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <View style={styles.sheetBackdrop}>
      <View style={styles.sheet}>
        {children}
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.ghostButton}>
          <Text style={styles.ghostButtonText}>Close</Text>
        </Pressable>
      </View>
    </View>
  );
}

function RequestSheet({
  lastOwnRequestAt,
  onClose,
  onPost,
  setErrorMessage,
}: {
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
    <SheetShell onClose={onClose}>
      <Text style={styles.sheetTitle}>New crew request</Text>
      <View style={styles.kindRow}>
        {kinds.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            onPress={() => { playSoundEffect('button_tap'); setKind(option.value); setAmount(1); }}
            style={[styles.kindButton, kind === option.value && styles.kindButtonActive]}
          >
            <Image source={option.icon} style={styles.kindIcon} resizeMode="contain" />
            <Text style={styles.kindLabel}>{option.label}</Text>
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
              style={[styles.cropButton, crop === option && styles.kindButtonActive]}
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
        style={[styles.primaryButton, (busy || cooldownLeft > 0) && styles.disabledButton]}
      >
        <Text style={styles.primaryButtonText}>Post request</Text>
      </Pressable>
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
    coins: '', gems: '', carrot: '', daisy: '', strawberry: '', sunflower: '',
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
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(43,26,12,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelInner: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 34,
    paddingBottom: 16,
  },
  closeButton: {
    position: 'absolute',
    top: 8,
    right: 14,
    zIndex: 5,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#a8582c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: { color: '#fff7e8', fontSize: 16, fontWeight: '900' },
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
  crewTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
  crewName: { fontSize: 19, fontWeight: '900', color: '#5d3a17' },
  headerIcon: { width: 34, height: 34 },
  hallList: { flex: 1 },
  hallListContent: { paddingVertical: 6, gap: 10 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 64,
    gap: 8,
  },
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
  hallButtons: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6, paddingTop: 2 },
  hallButtonImage: { width: 120, height: 120 },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabButton: { width: 74, height: 54 },
  tabImage: { width: 74, height: 54, opacity: 0.55 },
  tabActive: { opacity: 1 },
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
  requestBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,250,240,0.85)',
    borderWidth: 1.5,
    borderColor: '#d9bd8a',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  requestButtonImage: { width: 52, height: 52 },
  requestHint: { flex: 1, fontSize: 13, fontWeight: '800', color: '#7a4a21' },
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
    fontSize: 15,
    color: '#5d3a17',
  },
  charCount: { fontSize: 11, color: '#a68b67', fontWeight: '700', width: 52, textAlign: 'center' },
  sendImage: { width: 46, height: 46 },
  faded: { opacity: 0.4 },
  requestCard: { width: '100%', aspectRatio: 768 / 498, marginBottom: 4 },
  requestCardContent: { flex: 1, paddingLeft: '36%', paddingRight: 12, paddingVertical: 10, justifyContent: 'space-between' },
  requestCardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  requestKindIcon: { width: 34, height: 34 },
  requestCardText: { flex: 1 },
  requestTitle: { fontSize: 15, fontWeight: '900', color: '#5d3a17' },
  requestItemRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  requestItemIcon: { width: 24, height: 24 },
  requestAmount: { fontSize: 13, fontWeight: '800', color: '#7a5a33' },
  progressWrap: { height: 22, justifyContent: 'center' },
  progressFrame: { width: '100%', height: 22, position: 'absolute' },
  progressFillClip: { height: 12, marginHorizontal: 4, overflow: 'hidden', borderRadius: 6 },
  progressFill: { width: 220, height: 12 },
  requestCardActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', minHeight: 44 },
  donateButtonImage: { width: 118, height: 40 },
  donatedRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heartIcon: { width: 36, height: 36 },
  requestDoneText: { fontSize: 13, fontWeight: '900', color: '#8a6a42' },
  sheetBackdrop: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(43,26,12,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    zIndex: 20,
  },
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
  sheetTitle: { fontSize: 20, fontWeight: '900', color: '#5d3a17', textAlign: 'center' },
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
  kindButtonActive: { borderColor: '#6db04c', backgroundColor: '#e9f4dd' },
  kindIcon: { width: 40, height: 40 },
  kindLabel: { fontSize: 13, fontWeight: '900', color: '#5d3a17' },
  cropButton: {
    padding: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#d9bd8a',
    backgroundColor: '#fffaf0',
  },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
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
