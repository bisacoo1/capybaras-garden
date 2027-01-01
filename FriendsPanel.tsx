import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { User } from '@supabase/supabase-js';
import { isValidNickname, normalizeNickname } from './accountRules';
import { CROPS, type CropType } from './gameRules';
import { getSyncedCloudSave, refreshSyncedSaveBaseline } from './accountSave';
import {
  describeFriendGiftError,
  FRIEND_GIFT_MESSAGES,
  type FriendGiftMessageId,
} from './friendGifts';
import { useGameStore, type FriendGiftContents } from './gameStore';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { playSoundEffect } from './soundEffects';

type PlayerProfile = { nickname: string };
type PlayerSearchResult = { user_id: string; nickname: string };
type Friend = { user_id: string; nickname: string };
type FriendRequest = {
  request_id: string;
  direction: 'incoming' | 'outgoing';
  status: 'pending';
  user_id: string;
  nickname: string;
};
type BlockedPlayer = { user_id: string; nickname: string };

const FRIEND_ASSETS = {
  friends: require('./assets_new/social/buttons/friends.png'),
  add: require('./assets_new/social/buttons/add_friend.png'),
  accept: require('./assets_new/social/buttons/accept.png'),
  decline: require('./assets_new/social/buttons/decline.png'),
  block: require('./assets_new/social/buttons/block.png'),
  gift: require('./assets_new/social/buttons/gift.png'),
  visit: require('./assets_new/guard_dog/scenery/dog_house.png'),
};

type GiftAmountField = 'coins' | 'gems' | CropType;
type GiftDraft = Record<GiftAmountField, string>;

const emptyGiftDraft = (): GiftDraft => ({
  coins: '',
  gems: '',
  carrot: '',
  daisy: '',
  strawberry: '',
  sunflower: '',
  cabbage: '',
  corn: '',
  eggplant: '',
  pumpkin: '',
  watermelon: '',
  pineapple: '',
});

const parseGiftAmount = (value: string): number | null => {
  if (value === '') return 0;
  if (!/^\d+$/.test(value)) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) ? amount : null;
};

const describeError = (error: unknown) =>
  error instanceof Error ? error.message : 'The friends request failed. Please try again.';

export default function FriendsPanel({
  onVisitGarden,
}: {
  onVisitGarden: (friend: Friend) => void;
}) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!configured);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [blockedPlayers, setBlockedPlayers] = useState<BlockedPlayer[]>([]);
  const [nicknameSearch, setNicknameSearch] = useState('');
  const [searchResults, setSearchResults] = useState<PlayerSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [giftRecipient, setGiftRecipient] = useState<Friend | null>(null);
  const [giftDraft, setGiftDraft] = useState<GiftDraft>(emptyGiftDraft);
  const [giftMessageId, setGiftMessageId] =
    useState<FriendGiftMessageId>('thinking_of_you');
  const selectedGiftMessage =
    FRIEND_GIFT_MESSAGES.find((message) => message.id === giftMessageId) ??
    FRIEND_GIFT_MESSAGES[0];
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftSentTo, setGiftSentTo] = useState<string | null>(null);
  const [giftSentWarning, setGiftSentWarning] = useState('');
  const searchRequestId = useRef(0);
  const coins = useGameStore((state) => state.coins);
  const gems = useGameStore((state) => state.gems);
  const seeds = useGameStore((state) => state.seeds);
  const payFriendGift = useGameStore((state) => state.payFriendGift);

  useEffect(() => {
    if (!configured) return;

    const client = getSupabaseClient();
    let mounted = true;
    let activeUserId: string | null = null;
    const updateUser = (nextUser: User | null) => {
      if (activeUserId !== (nextUser?.id ?? null)) {
        activeUserId = nextUser?.id ?? null;
        setProfile(null);
        setFriends([]);
        setRequests([]);
        setBlockedPlayers([]);
        setNicknameSearch('');
        setSearchResults([]);
        setHasSearched(false);
        setSearching(false);
        searchRequestId.current += 1;
        setLoading(false);
        setErrorMessage('');
        setNotice('');
        setGiftRecipient(null);
        setGiftDraft(emptyGiftDraft());
      }
      setUser(nextUser);
    };
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        updateUser(session?.user ?? null);
        setAuthReady(true);
      }
    });
    void client.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setErrorMessage(`Could not restore account: ${error.message}`);
      updateUser(data.session?.user ?? null);
      setAuthReady(true);
    }).catch((error: unknown) => {
      if (!mounted) return;
      setErrorMessage(`Could not restore account: ${describeError(error)}`);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [configured]);

  const refreshSocialData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMessage('');
    try {
      const client = getSupabaseClient();
      const [profileResult, friendsResult, requestsResult, blockedResult] = await Promise.all([
        client
          .from('player_profiles')
          .select('nickname')
          .eq('user_id', user.id)
          .maybeSingle(),
        client.rpc('list_my_friends'),
        client.rpc('list_my_friend_requests'),
        client.rpc('list_my_blocked_players'),
      ]);
      if (profileResult.error) throw new Error(`Could not load your nickname: ${profileResult.error.message}`);
      if (!profileResult.data) throw new Error('Your player profile is not ready. Please try again.');
      if (friendsResult.error) throw new Error(`Could not load friends: ${friendsResult.error.message}`);
      if (requestsResult.error) throw new Error(`Could not load friend requests: ${requestsResult.error.message}`);
      if (blockedResult.error) throw new Error(`Could not load blocked players: ${blockedResult.error.message}`);

      setProfile(profileResult.data);
      setFriends(friendsResult.data);
      setRequests(requestsResult.data);
      setBlockedPlayers(blockedResult.data);
    } catch (error) {
      setProfile(null);
      setFriends([]);
      setRequests([]);
      setBlockedPlayers([]);
      setErrorMessage(describeError(error));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return refreshSocialData();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [refreshSocialData, user]);

  const runAction = async (
    action: () => PromiseLike<{ error: { message: string } | null }>,
    successMessage: string,
  ): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setErrorMessage('');
    setNotice('');
    try {
      const result = await action();
      if (result.error) throw new Error(result.error.message);
      setNotice(successMessage);
      await refreshSocialData();
      return true;
    } catch (error) {
      setErrorMessage(describeError(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const searchPlayers = async () => {
    const nickname = normalizeNickname(nicknameSearch);
    if (!isValidNickname(nickname)) {
      setErrorMessage('Enter a valid nickname (2–20 characters).');
      setNotice('');
      setSearchResults([]);
      setHasSearched(false);
      return;
    }
    setSearching(true);
    setErrorMessage('');
    setNotice('');
    setSearchResults([]);
    setHasSearched(false);
    const requestId = ++searchRequestId.current;
    try {
      const { data, error } = await getSupabaseClient().rpc('search_players_by_nickname', {
        p_nickname: nickname,
      });
      if (error) throw new Error(error.message);
      if (requestId !== searchRequestId.current) return;
      setSearchResults(data);
      setHasSearched(true);
    } catch (error) {
      if (requestId === searchRequestId.current) setErrorMessage(describeError(error));
    } finally {
      if (requestId === searchRequestId.current) setSearching(false);
    }
  };

  const sendFriendRequest = (targetUserId: string) => {
    void runAction(
      () =>
        getSupabaseClient().rpc('send_friend_request', {
          p_target_user_id: targetUserId,
        }),
      'Friend request sent.',
    ).then((sent) => {
      if (sent) {
        playSoundEffect('friendship_up');
        setSearchResults((results) =>
          results.filter((result) => result.user_id !== targetUserId),
        );
      }
    });
  };

  const sendGift = async () => {
    if (!user || !giftRecipient || giftBusy || busy) return;
    setGiftBusy(true);
    setErrorMessage('');
    setNotice('');
    try {
      const parsed: Record<GiftAmountField, number | null> = {
        coins: parseGiftAmount(giftDraft.coins),
        gems: parseGiftAmount(giftDraft.gems),
        carrot: parseGiftAmount(giftDraft.carrot),
        daisy: parseGiftAmount(giftDraft.daisy),
        strawberry: parseGiftAmount(giftDraft.strawberry),
        sunflower: parseGiftAmount(giftDraft.sunflower),
        cabbage: parseGiftAmount(giftDraft.cabbage),
        corn: parseGiftAmount(giftDraft.corn),
        eggplant: parseGiftAmount(giftDraft.eggplant),
        pumpkin: parseGiftAmount(giftDraft.pumpkin),
        watermelon: parseGiftAmount(giftDraft.watermelon),
        pineapple: parseGiftAmount(giftDraft.pineapple),
      };
      if (Object.values(parsed).some((amount) => amount === null)) {
        throw new Error('Enter whole-number amounts for each gift item.');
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
      const total = contents.coins + contents.gems + Object.values(contents.seeds).reduce(
        (sum, amount) => sum + amount,
        0,
      );
      if (total === 0) throw new Error('Choose at least one item to send.');
      if (
        contents.coins > coins ||
        contents.gems > gems ||
        Object.entries(contents.seeds).some(([crop, amount]) => seeds[crop as CropType] < amount)
      ) {
        throw new Error('You do not have enough coins, gems, or seeds for this gift.');
      }

      const expectedSave = await getSyncedCloudSave(user.id);
      const { data, error } = await getSupabaseClient().rpc('send_friend_gift', {
        p_recipient_id: giftRecipient.user_id,
        p_coins: contents.coins,
        p_gems: contents.gems,
        p_seeds: contents.seeds,
        p_message_id: giftMessageId,
        p_expected_save: expectedSave,
      });
      if (error) throw new Error(error.message);
      if (!data) throw new Error('The gift was not confirmed by the server.');
      await refreshSyncedSaveBaseline(user.id);

      const recipientNickname = giftRecipient.nickname;
      const payment = payFriendGift(contents);
      setGiftSentTo(recipientNickname);
      if (payment !== 'paid') {
        setGiftSentWarning(
          'The gift was sent, but your local balance could not update. Sync your garden before spending more.',
        );
      } else {
        setGiftSentWarning('');
      }
        playSoundEffect('gift_send');
      setGiftRecipient(null);
      setGiftDraft(emptyGiftDraft());
    } catch (error) {
      setErrorMessage(describeFriendGiftError(error));
    } finally {
      setGiftBusy(false);
    }
  };

  if (!authReady || loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#8b5135" />
        <Text style={styles.helpText}>{authReady ? 'Loading friends…' : 'Checking account…'}</Text>
      </View>
    );
  }

  if (!configured || !user) {
    return (
      <View style={styles.container}>
        <MessageBubble
          text={
            configured
              ? 'Sign in from Settings → Account to search for friends by nickname.'
              : 'Configure Supabase and sign in to search for friends by nickname.'
          }
        />
        {!!errorMessage && <MessageBubble text={errorMessage} error />}
      </View>
    );
  }

  if (errorMessage && !profile) {
    return (
      <View style={[styles.container, styles.content]}>
        <MessageBubble text={errorMessage} error />
        <Pressable
          accessibilityRole="button"
          disabled={busy || loading}
          onPress={() => void refreshSocialData()}
          style={styles.refreshButton}
        >
          <Text style={styles.refreshText}>Refresh friends</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, styles.content]}>
      <View style={styles.sectionHeading}>
        <Image source={FRIEND_ASSETS.friends} style={styles.sectionIcon} />
        <Text style={styles.sectionTitle}>Friends</Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy || loading}
          onPress={() => void refreshSocialData()}
          style={styles.refreshButton}
        >
          <Text style={styles.refreshText}>Refresh</Text>
        </Pressable>
      </View>

      {profile ? (
        <View style={styles.profileCard}>
          <Text style={styles.cardLabel}>Your nickname</Text>
          <Text style={styles.profileNickname}>{profile.nickname}</Text>
        </View>
      ) : (
        <MessageBubble text="Your nickname is not available yet. Refresh your profile and try again." />
      )}

      <View style={styles.searchCard}>
        <Text style={styles.cardTitle}>Find friends</Text>
        <Text style={styles.helpText}>
          Exact nickname matches only. Shared nicknames show separate matches.
        </Text>
        <View style={styles.searchRow}>
          <TextInput
            accessibilityLabel="Search nickname"
            autoCapitalize="words"
            autoCorrect={false}
            editable={!searching && !busy}
            maxLength={20}
            onChangeText={(value) => {
              setNicknameSearch(value);
              setSearchResults([]);
              setHasSearched(false);
              setErrorMessage('');
              setNotice('');
            }}
            onSubmitEditing={() => void searchPlayers()}
            placeholder="Enter a nickname"
            placeholderTextColor="#96775f"
            returnKeyType="search"
            style={styles.input}
            value={nicknameSearch}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search players by nickname"
            disabled={searching || busy || !profile}
            onPress={() => void searchPlayers()}
            style={[styles.searchButton, (searching || busy || !profile) && styles.disabled]}
          >
            {searching ? (
              <ActivityIndicator color="#fff8dc" />
            ) : (
              <Text style={styles.searchButtonText}>Search</Text>
            )}
          </Pressable>
        </View>
        {hasSearched && searchResults.length === 0 && (
          <MessageBubble text="No available players found with that nickname." />
        )}
        {searchResults.map((result, index) => (
          <View key={result.user_id} style={styles.searchResultRow}>
            <View style={styles.friendCopy}>
              <Text style={styles.nickname}>{result.nickname}</Text>
              {searchResults.length > 1 && (
                <Text style={styles.helpText}>Match {index + 1} of {searchResults.length}</Text>
              )}
            </View>
            <SocialAction
              label="Send"
              image={FRIEND_ASSETS.add}
              disabled={busy}
              onPress={() => sendFriendRequest(result.user_id)}
            />
          </View>
        ))}
      </View>

      <View style={styles.listSection}>
        <Text style={styles.cardTitle}>Incoming requests</Text>
        {requests.filter((request) => request.direction === 'incoming').length === 0 ? (
          <MessageBubble text="No incoming requests." />
        ) : (
          requests
            .filter((request) => request.direction === 'incoming')
            .map((request) => (
              <FriendRow key={request.request_id} nickname={request.nickname}>
                <SocialAction
                  label="Accept"
                  image={FRIEND_ASSETS.accept}
                  disabled={busy}
                  onPress={() =>
                    void runAction(
                      () => getSupabaseClient().rpc('accept_friend_request', {
                        p_request_id: request.request_id,
                      }),
                      `You and ${request.nickname} are now friends.`,
                    ).then((accepted) => {
                      if (accepted) playSoundEffect('friend_added');
                    })
                  }
                />
                <SocialAction
                  label="Decline"
                  image={FRIEND_ASSETS.decline}
                  disabled={busy}
                  onPress={() =>
                    void runAction(
                      () => getSupabaseClient().rpc('decline_friend_request', {
                        p_request_id: request.request_id,
                      }),
                      'Friend request declined.',
                    )
                  }
                />
                <SocialAction
                  label="Block"
                  image={FRIEND_ASSETS.block}
                  disabled={busy}
                  onPress={() =>
                    void runAction(
                      () => getSupabaseClient().rpc('block_player', {
                        p_blocked_user_id: request.user_id,
                      }),
                      `${request.nickname} blocked.`,
                    )
                  }
                />
              </FriendRow>
            ))
        )}
      </View>

      <View style={styles.listSection}>
        <Text style={styles.cardTitle}>Sent requests</Text>
        {requests.filter((request) => request.direction === 'outgoing').length === 0 ? (
          <MessageBubble text="No pending sent requests." />
        ) : (
          requests
            .filter((request) => request.direction === 'outgoing')
            .map((request) => (
              <FriendRow
                key={request.request_id}
                nickname={request.nickname}
                detail="Request pending"
              >
                <SocialAction
                  label="Block"
                  image={FRIEND_ASSETS.block}
                  disabled={busy}
                  onPress={() =>
                    void runAction(
                      () => getSupabaseClient().rpc('block_player', {
                        p_blocked_user_id: request.user_id,
                      }),
                      `${request.nickname} blocked.`,
                    )
                  }
                />
              </FriendRow>
            ))
        )}
      </View>

      <View style={styles.listSection}>
        <Text style={styles.cardTitle}>Your friends</Text>
        {friends.length === 0 ? (
          <MessageBubble text="Accepted friends will appear here." />
        ) : (
          friends.map((friend) => (
            <FriendRow key={friend.user_id} nickname={friend.nickname}>
              <SocialAction
                label="Visit"
                image={FRIEND_ASSETS.visit}
                disabled={busy || giftBusy}
                onPress={() => {
                  playSoundEffect('button_tap');
                  onVisitGarden(friend);
                }}
              />
              <SocialAction
                label="Gift"
                image={FRIEND_ASSETS.gift}
                disabled={busy || giftBusy}
                onPress={() => {
                  setGiftRecipient(friend);
                  setGiftDraft(emptyGiftDraft());
                  setGiftMessageId('thinking_of_you');
                  setErrorMessage('');
                  setNotice('');
                }}
              />
              <SocialAction
                label="Remove"
                image={FRIEND_ASSETS.decline}
                disabled={busy || giftBusy}
                onPress={() =>
                  void runAction(
                    () => getSupabaseClient().rpc('remove_friend', { p_friend_id: friend.user_id }),
                    `${friend.nickname} removed from friends.`,
                  )
                }
              />
              <SocialAction
                label="Block"
                image={FRIEND_ASSETS.block}
                disabled={busy || giftBusy}
                onPress={() =>
                  void runAction(
                    () => getSupabaseClient().rpc('block_player', {
                      p_blocked_user_id: friend.user_id,
                    }),
                    `${friend.nickname} blocked.`,
                  )
                }
              />
            </FriendRow>
          ))
        )}
        {giftRecipient && (
          <View style={styles.giftComposer}>
            <View style={styles.giftComposerHeading}>
              <View style={styles.friendCopy}>
                <Text style={styles.cardTitle}>Gift for {giftRecipient.nickname}</Text>
                <Text style={styles.helpText}>
                  Send as many gifts as you like. Items are deducted when each gift is sent.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={giftBusy}
                onPress={() => setGiftRecipient(null)}
                style={styles.cancelGiftButton}
              >
                <Text style={styles.cancelGiftText}>Cancel</Text>
              </Pressable>
            </View>

            <View style={styles.giftAmounts}>
              {[
                { key: 'coins' as const, label: 'Coins', available: coins },
                { key: 'gems' as const, label: 'Gems', available: gems },
                ...(Object.keys(CROPS) as CropType[]).map((crop) => ({
                  key: crop,
                  label: `${CROPS[crop].label} seeds`,
                  available: seeds[crop],
                })),
              ].map(({ key, label, available }) => (
                <View key={key} style={styles.giftAmountField}>
                  <Text style={styles.giftAmountLabel}>{label}</Text>
                  <TextInput
                    accessibilityLabel={`${label} to gift`}
                    editable={!giftBusy}
                    keyboardType="number-pad"
                    maxLength={16}
                    onChangeText={(value) =>
                      setGiftDraft((draft) => ({ ...draft, [key]: value }))
                    }
                    placeholder={`0 · have ${available}`}
                    placeholderTextColor="#96775f"
                    selectTextOnFocus
                    style={styles.giftAmountInput}
                    value={giftDraft[key]}
                  />
                </View>
              ))}
            </View>

            <View style={styles.giftMessageHeading}>
              <Text style={styles.giftAmountLabel}>Choose a message</Text>
              <Text accessibilityLiveRegion="polite" style={styles.giftMessageSelected}>
                Selected: {selectedGiftMessage.label}
              </Text>
            </View>
            <View
              accessibilityLabel="Gift message choices"
              accessibilityRole="radiogroup"
              style={styles.giftMessageGrid}
            >
              {FRIEND_GIFT_MESSAGES.map((message) => (
                <Pressable
                  key={message.id}
                  accessibilityRole="radio"
                  accessibilityLabel={message.label}
                  accessibilityState={{ selected: giftMessageId === message.id }}
                  disabled={giftBusy}
                  onPress={() => setGiftMessageId(message.id)}
                  style={[
                    styles.giftMessageChoice,
                    giftMessageId === message.id && styles.selectedGiftMessage,
                  ]}
                >
                  <View style={styles.giftMessageChoiceContent}>
                    <Image
                      source={message.image}
                      resizeMode="contain"
                      style={styles.giftMessageImage}
                    />
                    <Text numberOfLines={2} style={styles.giftMessageText}>
                      {message.label}
                    </Text>
                  </View>
                  {giftMessageId === message.id && (
                    <View pointerEvents="none" style={styles.giftMessageCheck}>
                      <Text style={styles.giftMessageCheckText}>✓</Text>
                    </View>
                  )}
                </Pressable>
              ))}
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={giftBusy}
              onPress={() => void sendGift()}
              style={[styles.sendGiftButton, giftBusy && styles.disabled]}
            >
              {giftBusy ? (
                <ActivityIndicator color="#fff8dc" />
              ) : (
                <Text style={styles.sendGiftText}>Send gift</Text>
              )}
            </Pressable>
          </View>
        )}
      </View>

      <View style={styles.listSection}>
        <Text style={styles.cardTitle}>Blocked players</Text>
        {blockedPlayers.length === 0 ? (
          <MessageBubble text="No blocked players." />
        ) : (
          blockedPlayers.map((blocked) => (
            <FriendRow key={blocked.user_id} nickname={blocked.nickname}>
              <SocialAction
                label="Unblock"
                image={FRIEND_ASSETS.add}
                disabled={busy}
                onPress={() =>
                  void runAction(
                    () => getSupabaseClient().rpc('unblock_player', {
                      p_blocked_user_id: blocked.user_id,
                    }),
                    `${blocked.nickname} unblocked.`,
                  )
                }
              />
            </FriendRow>
          ))
        )}
      </View>

      {!!notice && <MessageBubble text={notice} />}
      {!!errorMessage && <MessageBubble text={errorMessage} error />}
      {busy && <ActivityIndicator color="#8b5135" />}
      <Modal
        animationType="fade"
        onRequestClose={() => setGiftSentTo(null)}
        transparent
        visible={giftSentTo !== null}
      >
        <View style={styles.giftSentOverlay}>
          <View accessibilityViewIsModal style={styles.giftSentModal}>
            <Image source={FRIEND_ASSETS.gift} style={styles.giftSentIcon} />
            <Text style={styles.giftSentTitle}>Gift sent!</Text>
            <Text style={styles.giftSentRecipient}>Gift sent to {giftSentTo}.</Text>
            {!!giftSentWarning && (
              <Text accessibilityRole="alert" style={styles.giftSentWarning}>
                {giftSentWarning}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setGiftSentTo(null);
                setGiftSentWarning('');
              }}
              style={styles.giftSentButton}
            >
              <Text style={styles.giftSentButtonText}>Got it</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function MessageBubble({ text, error = false }: { text: string; error?: boolean }) {
  return (
    <View style={[styles.messageBubble, error && styles.errorNotice]}>
      <Text
        accessibilityRole={error ? 'alert' : undefined}
        style={[styles.helpText, error && styles.errorText]}
      >
        {text}
      </Text>
    </View>
  );
}

function FriendRow({
  nickname,
  detail,
  children,
}: {
  nickname: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.friendRow}>
      <View style={styles.friendCopy}>
        <Text style={styles.nickname}>{nickname}</Text>
        {detail && <Text style={styles.helpText}>{detail}</Text>}
      </View>
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

function SocialAction({
  label,
  image,
  disabled,
  onPress,
}: {
  label: string;
  image: number;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.actionButton, disabled && styles.disabled]}
    >
      <Image source={image} style={styles.actionIcon} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 4 },
  content: { gap: 10, paddingBottom: 12 },
  loading: { minHeight: 80, alignItems: 'center', justifyContent: 'center', gap: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionIcon: { width: 30, height: 30, resizeMode: 'contain' },
  sectionTitle: { flex: 1, color: '#573722', fontSize: 18, fontWeight: '900' },
  refreshButton: { minHeight: 34, paddingHorizontal: 8, justifyContent: 'center' },
  refreshText: { color: '#754a32', fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' },
  profileCard: {
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#c29a74',
    borderRadius: 12,
    backgroundColor: '#fff8e9',
  },
  cardLabel: { color: '#806047', fontSize: 11, fontWeight: '700' },
  profileNickname: { color: '#573722', fontSize: 17, fontWeight: '900' },
  searchCard: {
    gap: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#c29a74',
    borderRadius: 12,
    backgroundColor: '#fff8e9',
  },
  cardTitle: { color: '#573722', fontSize: 15, fontWeight: '900' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nickname: { color: '#573722', fontSize: 14, fontWeight: '800' },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#c29a74',
    borderRadius: 10,
    color: '#573722',
    backgroundColor: '#fffaf1',
    fontSize: 14,
  },
  searchButton: {
    minWidth: 76,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 10,
    backgroundColor: '#8ecf66',
  },
  searchButtonText: { color: '#35552a', fontSize: 13, fontWeight: '900' },
  searchResultRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 6,
    borderWidth: 1,
    borderColor: '#d2b08a',
    borderRadius: 10,
    backgroundColor: '#fffaf1',
  },
  listSection: {
    gap: 7,
    padding: 10,
    borderWidth: 1,
    borderColor: '#d0ae88',
    borderRadius: 12,
    backgroundColor: '#fff8e9',
  },
  giftComposer: {
    gap: 9,
    marginTop: 4,
    padding: 11,
    borderWidth: 1,
    borderColor: '#bd8e61',
    borderRadius: 12,
    backgroundColor: '#fff4df',
  },
  giftComposerHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cancelGiftButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#f0dfc6',
  },
  cancelGiftText: { color: '#754a32', fontSize: 12, fontWeight: '800' },
  giftAmounts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  giftAmountField: { flexBasis: '48%', flexGrow: 1, minWidth: 105, gap: 4 },
  giftAmountLabel: { color: '#573722', fontSize: 12, fontWeight: '800' },
  giftAmountInput: {
    minHeight: 38,
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: '#c29a74',
    borderRadius: 8,
    color: '#573722',
    backgroundColor: '#fffaf1',
    fontSize: 13,
  },
  giftMessageHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  giftMessageSelected: { color: '#426b32', fontSize: 11, fontWeight: '900' },
  giftMessageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  giftMessageChoice: {
    flexBasis: '48%',
    flexGrow: 1,
    minWidth: 110,
    minHeight: 66,
    overflow: 'hidden',
    justifyContent: 'center',
    padding: 4,
    borderWidth: 2,
    borderColor: '#d2b08a',
    borderRadius: 9,
  },
  selectedGiftMessage: {
    borderWidth: 3,
    borderColor: '#5b913f',
    backgroundColor: '#edf7e4',
  },
  giftMessageCheck: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 19,
    height: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fffaf1',
    borderRadius: 10,
    backgroundColor: '#5b913f',
  },
  giftMessageCheckText: {
    color: '#fffaf1',
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 16,
  },
  giftMessageChoiceContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  giftMessageImage: { width: 72, height: 54, borderRadius: 4 },
  giftMessageText: {
    flex: 1,
    color: '#573722',
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'left',
    textShadowColor: '#fffaf1',
    textShadowRadius: 4,
  },
  sendGiftButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 10,
    backgroundColor: '#8ecf66',
  },
  sendGiftText: { color: '#35552a', fontSize: 14, fontWeight: '900' },
  giftSentOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(44, 28, 18, 0.55)',
  },
  giftSentModal: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 10,
    padding: 24,
    borderWidth: 3,
    borderColor: '#754a32',
    borderRadius: 18,
    backgroundColor: '#fff4df',
  },
  giftSentIcon: { width: 56, height: 56, resizeMode: 'contain' },
  giftSentTitle: { color: '#573722', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  giftSentRecipient: { color: '#63452f', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  giftSentWarning: {
    color: '#9e3025',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
    textAlign: 'center',
  },
  giftSentButton: {
    width: '100%',
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 10,
    backgroundColor: '#8ecf66',
  },
  giftSentButtonText: { color: '#35552a', fontSize: 14, fontWeight: '900' },
  messageBubble: {
    width: '100%',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e2c9a9',
    borderRadius: 9,
    backgroundColor: '#fffaf1',
  },
  helpText: { flexShrink: 1, color: '#63452f', fontSize: 12, lineHeight: 16 },
  errorText: { color: '#9e3025', fontWeight: '700' },
  errorNotice: {
    width: '100%',
    minHeight: 56,
    justifyContent: 'center',
    padding: 12,
    borderWidth: 1,
    borderColor: '#be6c59',
    borderRadius: 8,
    backgroundColor: '#fff0e8',
  },
  friendRow: {
    width: '100%',
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  friendCopy: { flex: 1, minWidth: 0, gap: 2 },
  actions: {
    maxWidth: '60%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  actionButton: {
    minWidth: 44,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  actionIcon: { width: 24, height: 24, resizeMode: 'contain' },
  actionText: { color: '#573722', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  disabled: { opacity: 0.5 },
});
