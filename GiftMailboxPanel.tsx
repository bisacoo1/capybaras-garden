import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  ActivityIndicator,
  Easing,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { User } from '@supabase/supabase-js';
import { syncCurrentGameSave } from './accountSave';
import { CROPS, CROP_TYPES_LIST, type CropType } from './gameRules';
import { describeFriendGiftError, getFriendGiftMessage } from './friendGifts';
import { getGameSaveSnapshot, useGameStore, type FriendGiftContents } from './gameStore';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { playSoundEffect } from './soundEffects';
import { useStarPassStore, type StarPassGift } from './starPassStore';
import { STAR_PASS_WEEK_ASSETS } from './starPassAssets';
import { getStarPassWeekById } from './starPassRules';

type FriendGift = FriendGiftContents & {
  gift_id: string;
  sender_nickname: string;
  message_id: string;
  sent_at: string;
};

const cropIds: CropType[] = CROP_TYPES_LIST;

const getRewardSummary = (gift: FriendGiftContents) =>
  [
    gift.coins > 0 ? `${gift.coins} coins` : null,
    gift.gems > 0 ? `${gift.gems} gems` : null,
    ...cropIds
      .filter((crop) => gift.seeds[crop] > 0)
      .map((crop) => `${gift.seeds[crop]} ${CROPS[crop].label} seeds`),
  ]
    .filter((reward): reward is string => reward !== null)
    .join(' · ');

const describeError = (error: unknown) =>
  error instanceof Error ? error.message : 'The mailbox request failed. Please try again.';

const parseGift = (value: unknown): FriendGift => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The mailbox returned an invalid gift.');
  }
  const gift = value as Record<string, unknown>;
  const seeds = gift.seeds;
  if (!seeds || typeof seeds !== 'object' || Array.isArray(seeds)) {
    throw new Error('The mailbox returned invalid seed amounts.');
  }
  const seedAmounts = seeds as Record<string, unknown>;
  // Gifts sent before the new crops existed only carry the original keys;
  // missing amounts read as zero rather than invalidating the gift.
  const amounts = [gift.coins, gift.gems, ...cropIds.map((crop) => seedAmounts[crop] ?? 0)];
  if (
    typeof gift.gift_id !== 'string' ||
    gift.gift_id.length === 0 ||
    typeof gift.sender_nickname !== 'string' ||
    typeof gift.message_id !== 'string' ||
    !getFriendGiftMessage(gift.message_id) ||
    typeof gift.sent_at !== 'string' ||
    amounts.some(
      (amount) => typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 0,
    )
  ) {
    throw new Error('The mailbox returned an invalid gift.');
  }
  return {
    gift_id: gift.gift_id,
    sender_nickname: gift.sender_nickname,
    message_id: gift.message_id,
    sent_at: gift.sent_at,
    coins: gift.coins as number,
    gems: gift.gems as number,
    seeds: Object.fromEntries(
      cropIds.map((crop) => [crop, (seedAmounts[crop] ?? 0) as number]),
    ) as Record<CropType, number>,
  };
};

export default function GiftMailboxPanel({
  onPendingChange,
}: {
  onPendingChange: (count: number) => void;
}) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!configured);
  const [gifts, setGifts] = useState<FriendGift[]>([]);
  const [starPassGifts, setStarPassGifts] = useState<StarPassGift[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [busyGiftId, setBusyGiftId] = useState<string | null>(null);
  const [busyStarPassGiftId, setBusyStarPassGiftId] = useState<string | null>(null);
  const [starPassNotice, setStarPassNotice] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [claimedGift, setClaimedGift] = useState<FriendGift | null>(null);
  const [claimModalOpacity] = useState(() => new Animated.Value(0));
  const [claimModalScale] = useState(() => new Animated.Value(0.72));
  const requestId = useRef(0);

  useEffect(() => {
    if (!claimedGift) return;
    claimModalOpacity.setValue(0);
    claimModalScale.setValue(0.72);
    const animation = Animated.parallel([
      Animated.timing(claimModalOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
      Animated.spring(claimModalScale, {
        toValue: 1,
        friction: 7,
        tension: 90,
        useNativeDriver: false,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [claimModalOpacity, claimModalScale, claimedGift]);

  useEffect(() => {
    if (!configured) return;
    const client = getSupabaseClient();
    let mounted = true;
    const updateUser = (nextUser: User | null) => {
      requestId.current += 1;
      setUser(nextUser);
      setGifts([]);
      setStarPassGifts([]);
      setStarPassNotice('');
      setErrorMessage('');
      setAuthReady(true);
    };
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (mounted) updateUser(session?.user ?? null);
    });
    void client.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setErrorMessage(`Could not restore account: ${error.message}`);
      updateUser(data.session?.user ?? null);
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

  const refreshInbox = useCallback(async () => {
    const currentRequest = ++requestId.current;
    if (!user) {
      setGifts([]);
      onPendingChange(0);
      return;
    }
    setRefreshing(true);
    setErrorMessage('');
    let nextGifts: FriendGift[] = [];
    let nextStarPassGifts: StarPassGift[] = [];
    let friendError: unknown = null;
    let starPassError: unknown = null;
    try {
      const { data, error } = await getSupabaseClient().rpc('list_my_friend_gifts');
      if (error) throw new Error(error.message);
      nextGifts = (data ?? []).map(parseGift);
    } catch (error) {
      friendError = error;
    }
    try {
      const { data, error } = await getSupabaseClient().rpc('star_pass_list_gifts');
      if (error) throw new Error(error.message);
      nextStarPassGifts = (data ?? []) as StarPassGift[];
    } catch (error) {
      starPassError = error;
    }
    if (currentRequest !== requestId.current) return;
    if (friendError && starPassError) {
      setErrorMessage(describeFriendGiftError(friendError));
    } else {
      setGifts(nextGifts);
      setStarPassGifts(nextStarPassGifts);
      onPendingChange(nextGifts.length + nextStarPassGifts.length);
      if (friendError) setErrorMessage(describeFriendGiftError(friendError));
      else if (starPassError) setErrorMessage(describeFriendGiftError(starPassError));
    }
    if (currentRequest === requestId.current) setRefreshing(false);
  }, [onPendingChange, user]);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return refreshInbox();
      return undefined;
    });
    return () => {
      cancelled = true;
      requestId.current += 1;
    };
  }, [authReady, refreshInbox]);

  const claimGift = async (giftId: string) => {
    if (!user || busyGiftId) return;
    setBusyGiftId(giftId);
    setErrorMessage('');
    try {
      const previousSave = getGameSaveSnapshot();
      const { data, error } = await getSupabaseClient().rpc('claim_friend_gift', {
        p_gift_id: giftId,
      });
      if (error) throw new Error(error.message);
      if (!data || data.length !== 1) throw new Error('The server did not return this gift.');
      const gift = parseGift(data[0]);
      const claimResult = useGameStore.getState().claimFriendGift(gift.gift_id, gift);
      if (claimResult === 'invalid') throw new Error('This gift contains invalid amounts.');
      if (claimResult === 'overflow') {
        throw new Error('Your resource balance is too high to add this gift safely. Spend some items, then try again.');
      }

      const syncResult = await syncCurrentGameSave(user.id, previousSave);
      if (!syncResult.snapshot.appliedFriendGiftIds.includes(gift.gift_id)) {
        setErrorMessage(
          'Your account save changed on another device, so this gift was not saved yet. Please claim it again.',
        );
        return;
      }

      const { data: acknowledged, error: acknowledgeError } =
        await getSupabaseClient().rpc('acknowledge_friend_gift', {
          p_gift_id: gift.gift_id,
        });
      if (acknowledgeError) throw new Error(acknowledgeError.message);
      if (!acknowledged) throw new Error('The gift reward synced, but the mailbox did not update.');

      const remaining = gifts.filter((entry) => entry.gift_id !== gift.gift_id);
      setGifts(remaining);
      onPendingChange(remaining.length + starPassGifts.length);
      playSoundEffect('gift_open');
      setClaimedGift(gift);
    } catch (error) {
      setErrorMessage(describeFriendGiftError(error));
    } finally {
      setBusyGiftId(null);
    }
  };

  const claimStarPassGift = async (giftId: string) => {
    if (!user || busyStarPassGiftId) return;
    setBusyStarPassGiftId(giftId);
    setErrorMessage('');
    setStarPassNotice('');
    try {
      const result = await useStarPassStore.getState().claimGift(giftId);
      if (!result.ok) throw new Error(result.message);
      const remaining = starPassGifts.filter((entry) => entry.gift_id !== giftId);
      setStarPassGifts(remaining);
      onPendingChange(gifts.length + remaining.length);
      setStarPassNotice('Star Pass claimed! Open the Pass Hub to see your rewards.');
      playSoundEffect('gift_open');
    } catch (error) {
      setErrorMessage(describeError(error));
    } finally {
      setBusyStarPassGiftId(null);
    }
  };

  if (!authReady || refreshing && !gifts.length && !starPassGifts.length && !errorMessage) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#8b5135" />
        <Text style={styles.helpText}>{authReady ? 'Checking your mailbox…' : 'Checking account…'}</Text>
      </View>
    );
  }

  if (!configured || !user) {
    return (
      <View style={styles.container}>
        <Message text={
          configured
            ? 'Sign in from Settings → Account to send and receive gifts.'
            : 'Configure Supabase and sign in to send and receive gifts.'
        } />
        {!!errorMessage && <Message error text={errorMessage} />}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <Image source={require('./assets_new/social/buttons/mail.png')} style={styles.mailIcon} />
        <Text style={styles.title}>
          Gifts waiting ({gifts.length + starPassGifts.length})
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={refreshing || busyGiftId !== null}
          onPress={() => void refreshInbox()}
          style={styles.refreshButton}
        >
          <Text style={styles.refreshText}>{refreshing ? 'Checking…' : 'Refresh'}</Text>
        </Pressable>
      </View>

      {starPassGifts.map((gift) => {
        const week = getStarPassWeekById(gift.week_id);
        return (
          <View key={gift.gift_id} style={styles.giftCard}>
            <View style={styles.giftCardHeader}>
              {week && (
                <Image
                  source={STAR_PASS_WEEK_ASSETS[week.id].emblem}
                  resizeMode="contain"
                  style={styles.giftArt}
                />
              )}
              <View style={styles.giftCopy}>
                <Text style={styles.sender}>From {gift.sender_nickname}</Text>
                <Text style={styles.messageText}>
                  {gift.tier === 'premium' ? 'Premium Star Pass' : 'Star Pass'}
                  {week ? ` · ${week.name}` : ''}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={busyStarPassGiftId !== null}
              onPress={() => void claimStarPassGift(gift.gift_id)}
              style={[styles.claimButton, busyStarPassGiftId !== null && styles.disabled]}
            >
              {busyStarPassGiftId === gift.gift_id ? (
                <ActivityIndicator color="#fff8dc" />
              ) : (
                <Text style={styles.claimText}>Claim Star Pass</Text>
              )}
            </Pressable>
          </View>
        );
      })}

      {!!starPassNotice && <Message text={starPassNotice} />}
      {gifts.length === 0 && starPassGifts.length === 0 ? (
        errorMessage ? null : (
          <Message text="No gifts yet. Your friends can send you coins, gems, seeds, and Star Passes." />
        )
      ) : (
        gifts.map((gift) => {
          const message = getFriendGiftMessage(gift.message_id);
          if (!message) return null;
          return (
            <View key={gift.gift_id} style={styles.giftCard}>
              <View style={styles.giftCardHeader}>
                <Image
                  accessibilityLabel={message.label}
                  resizeMode="contain"
                  source={message.image}
                  style={styles.giftArt}
                />
                <View style={styles.giftCopy}>
                  <Text style={styles.sender}>From {gift.sender_nickname}</Text>
                  <Text style={styles.messageText}>{message.label}</Text>
                </View>
              </View>
              <Text style={styles.rewardText}>Contents: {getRewardSummary(gift)}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={busyGiftId !== null}
                onPress={() => void claimGift(gift.gift_id)}
                style={[styles.claimButton, busyGiftId !== null && styles.disabled]}
              >
                {busyGiftId === gift.gift_id ? (
                  <ActivityIndicator color="#fff8dc" />
                ) : (
                  <Text style={styles.claimText}>Claim gift</Text>
                )}
              </Pressable>
            </View>
          );
        })
      )}

      {!!errorMessage && <Message error text={errorMessage} />}
      <Modal
        animationType="fade"
        onRequestClose={() => setClaimedGift(null)}
        transparent
        visible={claimedGift !== null}
      >
        <View style={styles.claimedOverlay}>
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.claimedModal,
              {
                opacity: claimModalOpacity,
                transform: [{ scale: claimModalScale }],
              },
            ]}
          >
            <Image
              source={require('./assets_new/social/buttons/gift.png')}
              style={styles.claimedGiftIcon}
            />
            <Text style={styles.claimedTitle}>Gift claimed!</Text>
            <Text style={styles.claimedSender}>From {claimedGift?.sender_nickname}</Text>
            <Text style={styles.claimedRewards}>
              +{claimedGift ? getRewardSummary(claimedGift) : ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setClaimedGift(null)}
              style={styles.claimedButton}
            >
              <Text style={styles.claimedButtonText}>Lovely!</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

function Message({ text, error = false }: { text: string; error?: boolean }) {
  return (
    <View style={[styles.message, error && styles.errorMessage]}>
      <Text style={[styles.helpText, error && styles.errorText]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10, paddingBottom: 12 },
  loading: { minHeight: 90, alignItems: 'center', justifyContent: 'center', gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mailIcon: { width: 30, height: 30, resizeMode: 'contain' },
  title: { flex: 1, color: '#573722', fontSize: 18, fontWeight: '900' },
  refreshButton: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 8 },
  refreshText: { color: '#754a32', fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' },
  giftCard: {
    gap: 7,
    padding: 10,
    borderWidth: 1,
    borderColor: '#c29a74',
    borderRadius: 12,
    backgroundColor: '#fff8e9',
  },
  giftCardHeader: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 10 },
  giftArt: { width: 104, height: 78, borderRadius: 7, backgroundColor: '#fffaf1' },
  giftCopy: { flex: 1, minWidth: 0, gap: 5 },
  sender: { color: '#573722', fontSize: 14, fontWeight: '900' },
  messageText: { color: '#63452f', fontSize: 13, fontWeight: '800' },
  rewardText: { color: '#63452f', fontSize: 13, lineHeight: 18 },
  claimedOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(44, 28, 18, 0.55)',
  },
  claimedModal: {
    width: '100%',
    maxWidth: 330,
    alignItems: 'center',
    gap: 10,
    padding: 24,
    borderWidth: 3,
    borderColor: '#754a32',
    borderRadius: 18,
    backgroundColor: '#fff4df',
  },
  claimedGiftIcon: { width: 68, height: 68, resizeMode: 'contain' },
  claimedTitle: { color: '#573722', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  claimedSender: { color: '#63452f', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  claimedRewards: { color: '#426b34', fontSize: 15, fontWeight: '900', textAlign: 'center' },
  claimedButton: {
    width: '100%',
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 10,
    backgroundColor: '#8ecf66',
  },
  claimedButtonText: { color: '#35552a', fontSize: 14, fontWeight: '900' },
  claimButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#567e35',
    borderRadius: 10,
    backgroundColor: '#8ecf66',
  },
  claimText: { color: '#35552a', fontSize: 14, fontWeight: '900' },
  disabled: { opacity: 0.55 },
  message: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e2c9a9',
    borderRadius: 9,
    backgroundColor: '#fffaf1',
  },
  errorMessage: { borderColor: '#be6c59', backgroundColor: '#fff0e8' },
  helpText: { color: '#63452f', fontSize: 12, lineHeight: 16 },
  errorText: { color: '#9e3025', fontWeight: '700' },
});
