import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SpImage,
  SpPressable,
  SpText,
  StarPassCapybara,
  StarPassRewardIcon,
  StarPassCanvas,
  useStarPassCanvasMetrics,
  useStarPassScale,
} from './StarPassUI';
import { STAR_PASS_UI_ASSETS, STAR_PASS_WEEK_ASSETS } from './starPassAssets';
import {
  getStarPassGiftCutoffMs,
  getStarPassReward,
  STAR_PASS_OUTFIT_NAMES,
  type StarPassTier,
} from './starPassRules';
import { useGameStore } from './gameStore';
import { playSoundEffect } from './soundEffects';
import { useStarPassStore } from './starPassStore';

const formatGems = (value: number) => value.toLocaleString();

function PanelBenefits({
  tier,
  x,
  y,
}: {
  tier: 'normal' | 'premium';
  x: number;
  y: number;
}) {
  const lines =
    tier === 'normal'
      ? [
          'Premium reward track',
          '+20% pass points',
          'Normal headpiece at once',
          'Normal dress at level 15',
          '1 task refresh per day',
        ]
      : [
          'Everything in Star Pass',
          '+30% pass points in total',
          'Instant +5 pass levels',
          'Deluxe headpiece at once',
          'Deluxe dress + frame at 15',
          'Garden decor at level 10',
          '3 task refreshes per day',
        ];
  return (
    <>
      {lines.map((line, index) => (
        <SpText
          key={line}
          x={x}
          y={y + index * 46}
          width={440}
          fontSize={25}
          align="left"
          weight="700"
        >
          {`• ${line}`}
        </SpText>
      ))}
    </>
  );
}

export default function StarPassOffer({
  visible,
  onClose,
  onPurchased,
}: {
  visible: boolean;
  onClose: () => void;
  onPurchased: () => void;
}) {
  const metrics = useStarPassCanvasMetrics();
  const [slide] = useState(() => new Animated.Value(1080));
  const [confirmTier, setConfirmTier] = useState<Exclude<StarPassTier, 'free'> | null>(null);
  const [giftTier, setGiftTier] = useState<Exclude<StarPassTier, 'free'> | null>(null);
  const [giftTarget, setGiftTarget] = useState<{
    id: string;
    nickname: string;
  } | null>(null);
  const [friends, setFriends] = useState<{ user_id: string; nickname: string }[]>([]);
  const [message, setMessage] = useState('');
  const [localBusy, setLocalBusy] = useState(false);
  const week = useStarPassStore((state) => state.week);
  const data = useStarPassStore((state) => state.data);
  const now = useStarPassStore((state) => state.now);
  const busy = useStarPassStore((state) => state.busy);
  const buy = useStarPassStore((state) => state.buy);
  const gift = useStarPassStore((state) => state.gift);
  const listFriends = useStarPassStore((state) => state.listFriends);
  const gems = useGameStore((state) => state.gems);
  const [previewTier, setPreviewTier] = useState<'normal' | 'deluxe'>('deluxe');

  useEffect(() => {
    if (!visible) return;
    slide.setValue(1080);
    const animation = Animated.timing(slide, {
      toValue: 0,
      duration: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [slide, visible]);

  useEffect(() => {
    if (!giftTier) return;
    let mounted = true;
    void listFriends().then((rows) => {
      if (mounted) setFriends(rows);
    });
    return () => {
      mounted = false;
    };
  }, [giftTier, listFriends]);

  const weekId = week?.id ?? 'w1_starbloom';
  const art = STAR_PASS_WEEK_ASSETS[weekId];
  const outfitName = STAR_PASS_OUTFIT_NAMES[weekId][previewTier];
  const starOwned = data.tier === 'star' || data.tier === 'premium';
  const premiumOwned = data.tier === 'premium';
  const premiumPrice =
    data.tier === 'star'
      ? (week?.upgradePrice ?? 5000)
      : (week?.premiumPrice ?? 10000);
  const starPrice = week?.normalPrice ?? 5000;
  const giftClosed = !week || week.endsAt - now < getStarPassGiftCutoffMs();

  const doPurchase = async (tier: Exclude<StarPassTier, 'free'>) => {
    setConfirmTier(null);
    setLocalBusy(true);
    const result = await buy(tier);
    setLocalBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      playSoundEffect('error');
      return;
    }
    playSoundEffect('unlock_premium');
    onPurchased();
  };

  const doGift = async () => {
    if (!giftTier || !giftTarget) return;
    setLocalBusy(true);
    const result = await gift(giftTarget.id, giftTier);
    setLocalBusy(false);
    setMessage(result.ok ? result.message ?? 'Gift sent!' : result.message);
    if (result.ok) {
      playSoundEffect('gift_send');
    } else {
      playSoundEffect('error');
    }
    // Close the picker so the result is visible on the offer screen.
    setGiftTier(null);
    setGiftTarget(null);
  };

  const level15Icons = getStarPassReward(15, 'pass', 'premium');
  const giftPrice =
    giftTier === 'star'
      ? (week?.normalPrice ?? 5000)
      : (week?.premiumPrice ?? 10000);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [
              {
                translateY: slide.interpolate({
                  inputRange: [0, 1080],
                  outputRange: [0, metrics.height],
                }),
              },
            ],
          },
        ]}
      >
        <StarPassCanvas metrics={metrics} background={art.background}>
          <SpImage source={STAR_PASS_UI_ASSETS.btnBack} x={40} y={32} width={120} height={108} />
          <SpPressable x={40} y={32} width={120} height={108} onPress={onClose} accessibilityLabel="Back to Star Pass hub" />
          <SpText x={180} y={40} width={420} fontSize={54} align="left" weight="900">
            STAR PASS
          </SpText>
          <SpText x={180} y={108} width={320} fontSize={28} align="left" color="#ffe8ad">
            {week ? `${week.name} · ${formatCountdown(week.endsAt, now)}` : 'Coming soon'}
          </SpText>
          <SpImage source={STAR_PASS_UI_ASSETS.btnInfo} x={520} y={44} width={84} height={84} />
          <SpPressable
            x={520}
            y={44}
            width={84}
            height={84}
            accessibilityLabel="Star Pass information"
            onPress={() =>
              setMessage(
                'Earn pass points from daily and weekly tasks. Claim rewards on both tracks, and keep earned outfits, decor and frames forever.',
              )
            }
          />

          <SpImage source={STAR_PASS_UI_ASSETS.gemPill} x={1560} y={36} width={312} height={96} />
          <SpText x={1640} y={58} width={210} fontSize={34} weight="900">
            {formatGems(gems)}
          </SpText>

          {/* Star Pass panel */}
          <SpImage source={STAR_PASS_UI_ASSETS.panelNormal} x={60} y={250} width={516} height={720} />
          <SpText x={96} y={292} width={444} fontSize={42} weight="900">
            STAR PASS
          </SpText>
          <PanelBenefits tier="normal" x={104} y={372} />
          <SpText x={104} y={616} width={420} fontSize={24} color="#ffe8ad" align="left">
            Normal outfit set
          </SpText>
          <SpText x={104} y={652} width={420} fontSize={24} color="#ffe8ad" align="left">
            Headpiece now · Dress at level 15
          </SpText>
          {!starOwned && (
            <>
              <SpImage source={STAR_PASS_UI_ASSETS.btnBuyNormal} x={100} y={806} width={324} height={108} />
              <SpPressable
                x={100}
                y={806}
                width={324}
                height={108}
                disabled={localBusy || busy}
                accessibilityLabel="Buy Star Pass"
                onPress={() => setConfirmTier('star')}
              />
            </>
          )}
          <SpText x={120} y={838} width={284} fontSize={30} weight="900">
            {starOwned ? 'Owned' : `${starPrice.toLocaleString()} gems`}
          </SpText>
          <SpImage source={STAR_PASS_UI_ASSETS.btnGift} x={440} y={806} width={108} height={108} />
          <SpPressable
            x={440}
            y={806}
            width={108}
            height={108}
            accessibilityLabel="Gift Star Pass"
            onPress={() => {
              if (giftClosed) {
                setMessage('Gifting closes during the final 24 hours of a Star Pass week.');
                return;
              }
              setGiftTier('star');
            }}
          />

          {/* Featured capybara */}
          <StarPassCapybara
            size={768}
            x={576}
            y={132}
            weekId={weekId}
            tier={previewTier}
            breathing
          />
          <SpImage source={STAR_PASS_UI_ASSETS.nameplate} x={660} y={872} width={600} height={108} />
          <SpPressable
            x={660}
            y={872}
            width={600}
            height={108}
            accessibilityLabel="Switch outfit preview"
            onPress={() => setPreviewTier((tier) => (tier === 'deluxe' ? 'normal' : 'deluxe'))}
          />
          <SpText x={690} y={902} width={540} fontSize={32} weight="900">
            {`${outfitName} · Tap to switch`}
          </SpText>

          {/* Premium panel */}
          <SpImage source={STAR_PASS_UI_ASSETS.panelPremium} x={1320} y={180} width={540} height={840} />
          <SpText x={1356} y={218} width={468} fontSize={42} weight="900">
            PREMIUM
          </SpText>
          <PanelBenefits tier="premium" x={1360} y={296} />
          <SpText x={1360} y={622} width={460} fontSize={24} color="#ffe8ad" align="left">
            Level 15 rewards
          </SpText>
          {level15Icons.map((reward, index) => (
            <StarPassRewardIcon
              key={`${reward.kind}-${index}`}
              reward={reward}
              weekId={weekId}
              size={80}
              x={1360 + index * 92}
              y={664}
            />
          ))}
          {starOwned && !premiumOwned && (
            <SpText x={1380} y={790} width={284} fontSize={24} color="#ffe8ad">
              {`${premiumPrice.toLocaleString()} gems`}
            </SpText>
          )}
          {!premiumOwned && (
            <>
              <SpImage source={STAR_PASS_UI_ASSETS.btnBuyPremium} x={1360} y={836} width={324} height={108} />
              <SpPressable
                x={1360}
                y={836}
                width={324}
                height={108}
                disabled={localBusy || busy}
                accessibilityLabel={starOwned ? 'Upgrade to Premium Star Pass' : 'Buy Premium Star Pass'}
                onPress={() => setConfirmTier('premium')}
              />
            </>
          )}
          <SpText x={1380} y={868} width={284} fontSize={30} weight="900">
            {premiumOwned
              ? 'Owned'
              : starOwned
                ? 'Upgrade'
                : `${premiumPrice.toLocaleString()} gems`}
          </SpText>
          <SpImage source={STAR_PASS_UI_ASSETS.btnGift} x={1704} y={836} width={108} height={108} />
          <SpPressable
            x={1704}
            y={836}
            width={108}
            height={108}
            accessibilityLabel="Gift Premium Star Pass"
            onPress={() => {
              if (giftClosed) {
                setMessage('Gifting closes during the final 24 hours of a Star Pass week.');
                return;
              }
              setGiftTier('premium');
            }}
          />

          {message !== '' && (
            <View style={styles.messageWrap} pointerEvents="box-none">
              <View style={styles.messageBubble}>
                <Text style={styles.messageText}>{message}</Text>
                <Pressable accessibilityRole="button" onPress={() => setMessage('')} style={styles.messageClose}>
                  <Text style={styles.messageCloseText}>OK</Text>
                </Pressable>
              </View>
            </View>
          )}
        </StarPassCanvas>
      </Animated.View>

      {confirmTier && (
        <View style={styles.dialogScrim}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>
              {confirmTier === 'premium' ? 'Premium Star Pass' : 'Star Pass'}
            </Text>
            <Text style={styles.dialogBody}>
              {`${
                confirmTier === 'premium' && starOwned ? 'Upgrade to' : 'Buy'
              } ${
                confirmTier === 'premium' ? 'Premium Star Pass' : 'Star Pass'
              } for ${
                confirmTier === 'premium'
                  ? premiumPrice.toLocaleString()
                  : starPrice.toLocaleString()
              } gems?`}
            </Text>
            <View style={styles.dialogButtons}>
              <Pressable style={styles.dialogButton} onPress={() => setConfirmTier(null)}>
                <Text style={styles.dialogButtonText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.dialogButton, styles.dialogConfirm]}
                onPress={() => void doPurchase(confirmTier)}
              >
                <Text style={[styles.dialogButtonText, styles.dialogConfirmText]}>Buy</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {giftTier && (
        <View style={styles.dialogScrim}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>
              {`Gift ${giftTier === 'premium' ? 'Premium Star Pass' : 'Star Pass'}`}
            </Text>
            {giftTarget ? (
              <>
                <Text style={styles.dialogBody}>
                  {`Send this pass to ${giftTarget.nickname} for ${giftPrice.toLocaleString()} gems?`}
                </Text>
                <View style={styles.dialogButtons}>
                  <Pressable
                    style={styles.dialogButton}
                    onPress={() => setGiftTarget(null)}
                  >
                    <Text style={styles.dialogButtonText}>Back</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.dialogButton, styles.dialogConfirm]}
                    onPress={() => void doGift()}
                  >
                    <Text style={[styles.dialogButtonText, styles.dialogConfirmText]}>
                      Send gift
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.dialogBody}>
                  {`${giftPrice.toLocaleString()} gems · choose a friend`}</Text>
                {friends.length === 0 ? (
                  <Text style={styles.dialogBody}>
                    Add friends to send a Star Pass gift.
                  </Text>
                ) : (
                  <ScrollView style={styles.friendList}>
                    {friends.map((friend) => (
                      <Pressable
                        key={friend.user_id}
                        style={styles.friendRow}
                        onPress={() =>
                          setGiftTarget({ id: friend.user_id, nickname: friend.nickname })
                        }
                      >
                        <Text style={styles.friendName}>{friend.nickname}</Text>
                        <Text style={styles.friendAction}>Choose</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
                <Pressable
                  style={styles.dialogButton}
                  onPress={() => {
                    setGiftTier(null);
                    setGiftTarget(null);
                  }}
                >
                  <Text style={styles.dialogButtonText}>Close</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      )}
    </Modal>
  );
}

const formatCountdown = (endsAt: number, now: number) => {
  const remaining = Math.max(0, endsAt - now);
  const totalMinutes = Math.floor(remaining / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

const styles = StyleSheet.create({
  messageWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 40,
  },
  messageBubble: {
    maxWidth: 620,
    backgroundColor: 'rgba(43, 24, 46, 0.95)',
    borderRadius: 20,
    paddingHorizontal: 28,
    paddingVertical: 20,
    alignItems: 'center',
    gap: 12,
  },
  messageText: {
    color: '#fff7e8',
    fontSize: 20,
    textAlign: 'center',
    fontWeight: '700',
  },
  messageClose: {
    paddingHorizontal: 24,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#f6c453',
  },
  messageCloseText: { color: '#4a2b1b', fontWeight: '900' },
  dialogScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 8, 25, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialog: {
    width: 440,
    maxWidth: '90%',
    maxHeight: '82%',
    backgroundColor: '#fff4df',
    borderRadius: 24,
    padding: 24,
    gap: 16,
  },
  dialogTitle: { color: '#5b3240', fontSize: 26, fontWeight: '900', textAlign: 'center' },
  dialogBody: { color: '#6c4634', fontSize: 18, lineHeight: 26, textAlign: 'center' },
  dialogButtons: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  dialogButton: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#ead7c1',
    alignItems: 'center',
  },
  dialogConfirm: { backgroundColor: '#e989a6' },
  dialogButtonText: { color: '#5b3240', fontSize: 17, fontWeight: '900' },
  dialogConfirmText: { color: '#fff' },
  friendList: { maxHeight: 280 },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#c9ad92',
  },
  friendName: { color: '#5b3240', fontSize: 18, fontWeight: '800' },
  friendAction: { color: '#b25072', fontSize: 15, fontWeight: '800' },
});

// Small helper used by the offer panel to avoid re-rendering the whole tree
// every second just for the countdown text.
export function OfferCountdown({ endsAt }: { endsAt: number }) {
  const now = useStarPassStore((state) => state.now);
  const remaining = Math.max(0, endsAt - now);
  const totalMinutes = Math.floor(remaining / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  return <>{days > 0 ? `${days}d ${hours}h` : `${hours}h ${totalMinutes % 60}m`}</>;
}

export { useStarPassScale };