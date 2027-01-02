import { useEffect, useMemo, useState } from 'react';
import {
  Image,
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
  StarPassPulse,
  StarPassRewardIcon,
  StarPassCanvas,
  useStarPassCanvasMetrics,
  useStarPassScale,
} from './StarPassUI';
import { STAR_PASS_HUB_ASSETS, STAR_PASS_UI_ASSETS, STAR_PASS_WEEK_ASSETS } from './starPassAssets';
import {
  getClaimableStarPassLevels,
  getStarPassPointsIntoLevel,
  getStarPassReward,
  getStarPassRewardLabel,
  getStarPassTaskRefreshLimit,
  hasClaimableStarPassRewards,
  STAR_PASS_GROWTH_REWARDS,
  STAR_PASS_LEVEL_COUNT,
  STAR_PASS_LEVEL_GEM_PRICE,
  STAR_PASS_OUTFIT_NAMES,
  STAR_PASS_POINTS_PER_LEVEL,
  STAR_PASS_SHOP_ITEMS,
  type StarPassTaskState,
  type StarPassTrack,
  type StarPassWeekId,
} from './starPassRules';
import { useGameStore } from './gameStore';
import { playSoundEffect } from './soundEffects';
import { useStarPassStore, type StarPassLeaderboardRow } from './starPassStore';
import StarPassOffer from './StarPassOffer';

type HubTab = 'rewards' | 'tasks' | 'privileges' | 'shop' | 'growth';

const TAB_LABELS: { id: HubTab; label: string }[] = [
  { id: 'rewards', label: 'Rewards' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'privileges', label: 'Privileges' },
  { id: 'shop', label: 'Shop' },
  { id: 'growth', label: 'Growth' },
];

const formatNumber = (value: number) => value.toLocaleString();

function useCountdownText() {
  const now = useStarPassStore((state) => state.now);
  const week = useStarPassStore((state) => state.week);
  if (!week) return 'Coming soon';
  const remaining = Math.max(0, week.endsAt - now);
  const totalMinutes = Math.floor(remaining / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export default function StarPassHub({
  visible,
  onClose,
  onNavigateTask,
}: {
  visible: boolean;
  onClose: () => void;
  onNavigateTask?: (action: string) => void;
}) {
  const metrics = useStarPassCanvasMetrics();
  const [tab, setTab] = useState<HubTab>('rewards');
  const [offerOpen, setOfferOpen] = useState(false);
  const [inspect, setInspect] = useState<{
    level: number;
    track: StarPassTrack;
  } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [prizeOpen, setPrizeOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmLevel, setConfirmLevel] = useState(false);
  const [message, setMessage] = useState('');
  const week = useStarPassStore((state) => state.week);
  const data = useStarPassStore((state) => state.data);
  const busy = useStarPassStore((state) => state.busy);
  const buyLevel = useStarPassStore((state) => state.buyLevel);
  const claimAll = useStarPassStore((state) => state.claimAll);
  const markWeekSeen = useStarPassStore((state) => state.markWeekSeen);
  const gems = useGameStore((state) => state.gems);
  const countdown = useCountdownText();
  const weekId = week?.id ?? 'w1_starbloom';
  const art = STAR_PASS_WEEK_ASSETS[weekId];

  useEffect(() => {
    if (visible && week) void markWeekSeen();
  }, [markWeekSeen, visible, week]);

  useEffect(() => {
    if (week) return undefined;
    const timer = setTimeout(() => setOfferOpen(false), 0);
    return () => clearTimeout(timer);
  }, [week]);

  const closeHub = () => {
    setOfferOpen(false);
    setTab('rewards');
    setInspect(null);
    onClose();
  };

  const claimable = useMemo(
    () =>
      getClaimableStarPassLevels(
        data.level,
        data.tier,
        data.claimedFree,
        data.claimedPass,
      ),
    [data.claimedFree, data.claimedPass, data.level, data.tier],
  );
  const hasTaskClaim = data.tasks.some((task) => !task.claimed && task.progress >= task.target);
  const hasGrowthClaim = STAR_PASS_GROWTH_REWARDS.some(
    (milestone) =>
      data.lifetimeLevels >= milestone.level && !data.growthClaimed.includes(milestone.level),
  );
  const tabRedDots: Record<HubTab, boolean> = {
    rewards: hasClaimableStarPassRewards(data.level, data.tier, data.claimedFree, data.claimedPass),
    tasks: hasTaskClaim,
    privileges: false,
    shop: false,
    growth: hasGrowthClaim,
  };

  const doClaimAll = async () => {
    const result = await claimAll();
    if (!result.ok) {
      setMessage(result.message);
      playSoundEffect('error');
      return;
    }
    playSoundEffect('daily_reward');
  };

  const doBuyLevel = async () => {
    setConfirmLevel(false);
    const result = await buyLevel();
    if (!result.ok) {
      setMessage(result.message);
      playSoundEffect('error');
      return;
    }
    playSoundEffect('star_pass_level_up');
  };

  if (!week) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={closeHub}>
        <StarPassCanvas metrics={metrics} style={styles.comingSoonCanvas}>
          <View style={styles.dim} pointerEvents="none" />
          <SpImage source={STAR_PASS_UI_ASSETS.btnBack} x={36} y={28} width={120} height={108} />
          <SpPressable
            x={36}
            y={28}
            width={120}
            height={108}
            onPress={closeHub}
            accessibilityLabel="Back to garden"
          />
          <SpText x={176} y={36} width={360} fontSize={52} align="left" weight="900">
            STAR PASS
          </SpText>
          <View style={styles.comingSoon}>
            <Text style={styles.comingSoonTitle}>New Star Pass coming soon</Text>
            <Text style={styles.comingSoonBody}>
              The next weekly pass will appear automatically when it starts.
            </Text>
          </View>
        </StarPassCanvas>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={closeHub}>
      <StarPassCanvas metrics={metrics} background={art.background}>
        <View style={styles.dim} pointerEvents="none" />
        <SpImage source={STAR_PASS_UI_ASSETS.btnBack} x={36} y={28} width={120} height={108} />
        <SpPressable x={36} y={28} width={120} height={108} onPress={closeHub} accessibilityLabel="Back to garden" />
        <SpText x={176} y={36} width={360} fontSize={52} align="left" weight="900">
          STAR PASS
        </SpText>
        <SpImage source={STAR_PASS_HUB_ASSETS.btnHelp} x={540} y={40} width={108} height={108} />
        <SpPressable
          x={540}
          y={40}
          width={108}
          height={108}
          accessibilityLabel="Star Pass help"
          onPress={() => setHelpOpen(true)}
        />
        <SpImage source={STAR_PASS_HUB_ASSETS.btnPreview} x={664} y={40} width={108} height={108} />
        <SpPressable
          x={664}
          y={40}
          width={108}
          height={108}
          accessibilityLabel="Preview outfits"
          onPress={() => setPreviewOpen(true)}
        />
        <SpText x={800} y={66} width={300} fontSize={30} align="left" color="#ffe8ad">
          {countdown}
        </SpText>

        {/* Currency pills */}
        <SpImage source={STAR_PASS_UI_ASSETS.gemPill} x={1236} y={36} width={312} height={96} />
        <SpImage source={STAR_PASS_HUB_ASSETS.starToken} x={1252} y={44} width={84} height={84} />
        <SpText x={1344} y={58} width={180} fontSize={32} weight="900">
          {formatNumber(data.tokens)}
        </SpText>
        <SpImage source={STAR_PASS_UI_ASSETS.gemPill} x={1560} y={36} width={312} height={96} />
        <SpText x={1640} y={58} width={210} fontSize={32} weight="900">
          {formatNumber(gems)}
        </SpText>

        {/* Left tabs */}
        {TAB_LABELS.map((entry, index) => {
          const selected = tab === entry.id;
          const y = 176 + index * 126;
          return (
            <View key={entry.id} pointerEvents="box-none">
              <SpImage
                source={selected ? STAR_PASS_HUB_ASSETS.tabSelected : STAR_PASS_HUB_ASSETS.tab}
                x={36}
                y={y}
                width={selected ? 372 : 336}
                height={selected ? 120 : 108}
              />
              <SpPressable
                x={36}
                y={y}
                width={selected ? 372 : 336}
                height={selected ? 120 : 108}
                accessibilityLabel={`${entry.label} tab`}
                onPress={() => {
                  playSoundEffect('button_tap');
                  setTab(entry.id);
                }}
              />
              <SpText
                x={selected ? 92 : 82}
                y={y + (selected ? 38 : 34)}
                width={240}
                fontSize={32}
                align="left"
                weight="900"
              >
                {entry.label}
              </SpText>
              {tabRedDots[entry.id] && (
                <SpImage
                  source={STAR_PASS_HUB_ASSETS.redDot}
                  x={selected ? 344 : 312}
                  y={y + 4}
                  width={48}
                  height={48}
                />
              )}
            </View>
          );
        })}

        {/* Bottom-left shortcuts */}
        <SpImage source={STAR_PASS_HUB_ASSETS.btnPrizePool} x={44} y={836} width={108} height={108} />
        <SpPressable
          x={44}
          y={836}
          width={108}
          height={108}
          accessibilityLabel="Prize pool"
          onPress={() => setPrizeOpen(true)}
        />
        <SpText x={164} y={866} width={220} fontSize={26} align="left">
          Prize pool
        </SpText>
        <SpImage source={STAR_PASS_HUB_ASSETS.btnLeaderboard} x={44} y={952} width={108} height={108} />
        <SpPressable
          x={44}
          y={952}
          width={108}
          height={108}
          accessibilityLabel="Leaderboard"
          onPress={() => setLeaderboardOpen(true)}
        />
        <SpText x={164} y={982} width={220} fontSize={26} align="left">
          Leaderboard
        </SpText>

        {tab === 'rewards' && (
          <RewardsTab
            weekId={weekId}
            claimable={claimable}
            onInspect={(level, track) => {
              const displayTier = track === 'pass' && data.tier === 'free' ? 'star' : data.tier;
              if (getStarPassReward(level, track, displayTier).length > 0) {
                setInspect({ level, track });
              }
            }}
            onClaimAll={() => void doClaimAll()}
            onBuyLevel={() => setConfirmLevel(true)}
            onPurchase={() => setOfferOpen(true)}
            onMessage={setMessage}
          />
        )}
        {tab === 'tasks' && (
          <TasksTab onNavigateTask={onNavigateTask} onMessage={setMessage} />
        )}
        {tab === 'privileges' && <PrivilegesTab />}
        {tab === 'shop' && <ShopTab onMessage={setMessage} />}
        {tab === 'growth' && <GrowthTab onMessage={setMessage} />}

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

      <StarPassOffer
        visible={offerOpen && week !== null}
        onClose={() => setOfferOpen(false)}
        onPurchased={() => {
          setOfferOpen(false);
          setTab('rewards');
          setMessage('Your Star Pass is ready. Claim your rewards!');
        }}
      />

      {inspect && (
        <Dialog onClose={() => setInspect(null)}>
          <Text style={styles.dialogTitle}>
            {`Level ${inspect.level} · ${inspect.track === 'free' ? 'Free' : 'Pass'}`}
          </Text>
          <ScrollView style={styles.inspectList}>
            {getStarPassReward(
              inspect.level,
              inspect.track,
              inspect.track === 'pass' && data.tier === 'free' ? 'star' : data.tier,
            ).map((reward, index) => (
              <View key={`${reward.kind}-${index}`} style={styles.inspectRewardRow}>
                <View style={styles.inspectReward}>
                  <StarPassRewardIcon
                    reward={reward}
                    weekId={weekId}
                    size={104}
                    x={0}
                    y={0}
                    scaleOverride={1}
                  />
                </View>
                <Text style={styles.inspectRewardText}>
                  {getStarPassRewardLabel(reward, weekId)}
                </Text>
              </View>
            ))}
          </ScrollView>
        </Dialog>
      )}

      {helpOpen && (
        <Dialog onClose={() => setHelpOpen(false)}>
          <Text style={styles.dialogTitle}>Star Pass help</Text>
          <Text style={styles.dialogBody}>
            Complete daily and weekly tasks to earn pass points. Every 100 points raises your
            pass level. Claim Free and Pass rewards, buy shop treats with Star Tokens, and
            grow lifetime levels for milestone rewards. Earned outfits, decor and frames are
            yours forever.
          </Text>
        </Dialog>
      )}

      {prizeOpen && <PrizePoolDialog weekId={weekId} onClose={() => setPrizeOpen(false)} />}
      {leaderboardOpen && <LeaderboardDialog onClose={() => setLeaderboardOpen(false)} />}
      {previewOpen && <PreviewDialog weekId={weekId} onClose={() => setPreviewOpen(false)} />}

      {confirmLevel && (
        <Dialog onClose={() => setConfirmLevel(false)}>
          <Text style={styles.dialogTitle}>Buy one pass level?</Text>
          <Text style={styles.dialogBody}>
            {`Spend ${STAR_PASS_LEVEL_GEM_PRICE} gems to gain one pass level?`}
          </Text>
          <View style={styles.dialogButtons}>
            <Pressable style={styles.dialogButton} onPress={() => setConfirmLevel(false)}>
              <Text style={styles.dialogButtonText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.dialogButton, styles.dialogConfirm]}
              onPress={() => void doBuyLevel()}
            >
              <Text style={[styles.dialogButtonText, styles.dialogConfirmText]}>Buy</Text>
            </Pressable>
          </View>
        </Dialog>
      )}

      {busy && (
        <View style={styles.busyOverlay} pointerEvents="none">
          <Text style={styles.busyText}>Working…</Text>
        </View>
      )}
    </Modal>
  );
}

function RewardsTab({
  weekId,
  claimable,
  onInspect,
  onClaimAll,
  onBuyLevel,
  onPurchase,
  onMessage,
}: {
  weekId: StarPassWeekId;
  claimable: { free: number[]; pass: number[] };
  onInspect: (level: number, track: StarPassTrack) => void;
  onClaimAll: () => void;
  onBuyLevel: () => void;
  onPurchase: () => void;
  onMessage: (message: string) => void;
}) {
  const data = useStarPassStore((state) => state.data);
  const claim = useStarPassStore((state) => state.claim);
  const week = useStarPassStore((state) => state.week);
  const scale = useStarPassScale();
  const [page, setPage] = useState(0);
  const pages = [0, 1, 2];
  const pointsInto = getStarPassPointsIntoLevel(data.points);
  const featuredTier = data.tier === 'premium' ? 'deluxe' : 'normal';
  const featuredName = STAR_PASS_OUTFIT_NAMES[weekId][featuredTier];

  const claimSlot = async (level: number, track: StarPassTrack) => {
    const result = await claim(level, track);
    if (!result.ok) {
      // Tapping a locked/already claimed slot inspects the reward instead.
      onInspect(level, track);
      return;
    }
    playSoundEffect(track === 'pass' ? 'daily_reward' : 'button_tap');
  };

  return (
    <>
      <SpImage source={STAR_PASS_HUB_ASSETS.headerPlate} x={452} y={164} width={732} height={120} />
      <SpImage source={STAR_PASS_HUB_ASSETS.levelBadge} x={448} y={140} width={156} height={156} />
      <SpText x={472} y={192} width={108} fontSize={44} weight="900">
        {String(data.level)}
      </SpText>
      <SpText x={624} y={178} width={500} fontSize={34} align="left" weight="900">
        {week?.name ?? 'Star Pass'}
      </SpText>
      <SpText x={624} y={224} width={500} fontSize={26} align="left" color="#ffe8ad">
        {data.level >= STAR_PASS_LEVEL_COUNT
          ? 'MAX LEVEL'
          : `${pointsInto} / ${STAR_PASS_POINTS_PER_LEVEL} points`}
      </SpText>
      <SpImage source={STAR_PASS_HUB_ASSETS.btnPlus} x={1110} y={184} width={96} height={96} />
      <SpPressable
        x={1110}
        y={184}
        width={96}
        height={96}
        accessibilityLabel="Buy one pass level"
        onPress={onBuyLevel}
      />

      <StarPassCapybara
        size={280}
        x={470}
        y={300}
        weekId={weekId}
        tier={featuredTier}
        breathing
      />
      <SpText x={790} y={360} width={520} fontSize={30} align="left" weight="900">
        {featuredName}
      </SpText>
      <SpImage source={STAR_PASS_HUB_ASSETS.btnCheck} x={790} y={420} width={180} height={66} />
      <SpPressable
        x={790}
        y={420}
        width={180}
        height={66}
        accessibilityLabel="Try on featured set"
        onPress={() => {
          const tier = data.tier === 'premium' ? 'deluxe' : 'normal';
          const owned = useGameStore.getState();
          const headId = `starpass_${weekId}_${tier}_head`;
          const dressId = `starpass_${weekId}_${tier}_dress`;
          const isGirl = owned.selectedCapybara === 'girl';
          const ownedList = isGirl ? owned.girlOwnedOutfits : owned.ownedOutfits;
          const ownsHead = ownedList.includes(headId);
          const ownsDress = ownedList.includes(dressId);
          if (!ownsHead && !ownsDress) {
            onMessage('Earn this set from the pass to try it on.');
            return;
          }
          if (isGirl) {
            useGameStore.setState({
              girlEquippedOutfits: {
                ...owned.girlEquippedOutfits,
                head: ownsHead ? headId : owned.girlEquippedOutfits.head,
                dress: ownsDress ? dressId : owned.girlEquippedOutfits.dress,
              },
            });
          } else {
            useGameStore.setState({
              equippedOutfits: {
                ...owned.equippedOutfits,
                head: ownsHead ? headId : owned.equippedOutfits.head,
                body: ownsDress ? dressId : owned.equippedOutfits.body,
              },
            });
          }
          if (!ownsHead || !ownsDress) {
            onMessage(
              ownsHead
                ? 'Headpiece equipped! The dress unlocks at pass level 15.'
                : 'Dress equipped! The matching headpiece is still locked.',
            );
          }
          playSoundEffect('equip_outfit');
        }}
      />
      <SpText x={790} y={436} width={180} fontSize={22} weight="900">
        Try on
      </SpText>

      {/* Purchase / Upgrade is the only entry point to the offer screen. */}
      {data.tier !== 'premium' && (
        <>
          <SpImage source={STAR_PASS_HUB_ASSETS.btnPurchase} x={1360} y={400} width={456} height={132} />
          <SpPressable
            x={1360}
            y={400}
            width={456}
            height={132}
            accessibilityLabel={data.tier === 'star' ? 'Upgrade Star Pass' : 'Purchase Star Pass'}
            onPress={onPurchase}
          />
          <SpText x={1380} y={444} width={416} fontSize={34} weight="900">
            {data.tier === 'star' ? 'Upgrade' : 'Purchase Pass'}
          </SpText>
        </>
      )}
      {data.tier === 'star' && (
        <SpText x={1370} y={544} width={440} fontSize={24} color="#ffe8ad">
          {`Premium for ${(week?.upgradePrice ?? 5000).toLocaleString()} gems`}
        </SpText>
      )}

      {/* Reward track: 5 levels per page, 3 pages for all 15 levels. */}
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const width = 1460 * scale;
          setPage(Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width)));
        }}
        style={[
          styles.trackScroll,
          {
            left: 420 * scale,
            top: 620 * scale,
            width: 1460 * scale,
            height: 372 * scale,
          },
        ]}
      >
        {pages.map((pageIndex) => (
          <View key={pageIndex} style={[styles.trackPage, { width: 1460 * scale }]}>
            {[1, 2, 3, 4, 5].map((offset) => {
              const level = pageIndex * 5 + offset;
              const freeClaimable = claimable.free.includes(level);
              const passClaimable = claimable.pass.includes(level);
              return (
                <View key={level} style={[styles.levelColumn, { width: 292 * scale }]}>
                  <Image
                    source={
                      level === data.level
                        ? STAR_PASS_HUB_ASSETS.columnHeaderCurrent
                        : STAR_PASS_HUB_ASSETS.columnHeader
                    }
                    style={{
                      width: 150 * scale,
                      height: 54 * scale,
                      alignSelf: 'center',
                    }}
                    resizeMode="contain"
                  />
                  <Text style={[styles.levelColumnText, { fontSize: 26 * scale }]}>
                    {level}
                  </Text>
                  <TrackSlot
                    level={level}
                    track="free"
                    claimed={data.claimedFree.includes(level)}
                    claimable={freeClaimable}
                    locked={level > data.level}
                    onPress={() => void claimSlot(level, 'free')}
                  />
                  <TrackSlot
                    level={level}
                    track="pass"
                    claimed={data.claimedPass.includes(level)}
                    claimable={passClaimable}
                    locked={data.tier === 'free' || level > data.level}
                    onPress={() => void claimSlot(level, 'pass')}
                  />
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.pageDots, { left: 1040 * scale, top: 1000 * scale }]}>
        {pages.map((pageIndex) => (
          <View
            key={pageIndex}
            style={[
              styles.pageDot,
              pageIndex === page && styles.pageDotActive,
              { width: 16 * scale, height: 16 * scale, borderRadius: 8 * scale },
            ]}
          />
        ))}
      </View>

      <SpImage source={STAR_PASS_HUB_ASSETS.btnClaimAll} x={1580} y={996} width={276} height={84} />
      <SpPressable
        x={1580}
        y={996}
        width={276}
        height={84}
        accessibilityLabel="Claim all rewards"
        onPress={onClaimAll}
      />
      <SpText x={1600} y={1018} width={236} fontSize={26} weight="900">
        Claim All
      </SpText>
    </>
  );
}

function TrackSlot({
  level,
  track,
  claimed,
  claimable,
  locked,
  onPress,
}: {
  level: number;
  track: StarPassTrack;
  claimed: boolean;
  claimable: boolean;
  locked: boolean;
  onPress: () => void;
}) {
  const scale = useStarPassScale();
  const data = useStarPassStore((state) => state.data);
  const week = useStarPassStore((state) => state.week);
  const displayTier = track === 'pass' && data.tier === 'free' ? 'star' : data.tier;
  const rewards = getStarPassReward(level, track, displayTier);
  const reward = rewards[0];
  const background = claimable
    ? STAR_PASS_HUB_ASSETS.rewardClaimable
    : track === 'free'
      ? STAR_PASS_HUB_ASSETS.rewardFree
      : STAR_PASS_HUB_ASSETS.rewardPass;
  return (
    <View style={[styles.trackSlot, { width: 292 * scale, height: 158 * scale }]}>
      <Image
        source={track === 'free' ? STAR_PASS_HUB_ASSETS.rowFree : STAR_PASS_HUB_ASSETS.rowPass}
        style={{
          position: 'absolute',
          left: 92 * scale,
          top: 0,
          width: 108 * scale,
          height: 162 * scale,
        }}
        resizeMode="contain"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${track === 'free' ? 'Free' : 'Pass'} level ${level} reward`}
        onPress={onPress}
        style={[
          styles.trackSlotButton,
          { left: 71 * scale, top: 4 * scale, width: 150 * scale, height: 150 * scale },
        ]}
      >
        {claimable ? (
          <StarPassPulse active>
            <Image source={background} style={{ width: 150 * scale, height: 150 * scale }} />
          </StarPassPulse>
        ) : (
          <Image source={background} style={{ width: 150 * scale, height: 150 * scale }} />
        )}
        {reward && week && (
          <View style={{ position: 'absolute', left: 30 * scale, top: 26 * scale }}>
            <StarPassRewardIcon
              reward={reward}
              weekId={week.id}
              size={90}
              x={0}
              y={0}
            />
          </View>
        )}
        {claimed && (
          <Image
            source={STAR_PASS_HUB_ASSETS.checkSmall}
            style={{
              position: 'absolute',
              right: 6 * scale,
              top: 6 * scale,
              width: 66 * scale,
              height: 66 * scale,
            }}
          />
        )}
        {locked && !claimed && (
          <Image
            source={STAR_PASS_HUB_ASSETS.lockSmall}
            style={{
              position: 'absolute',
              right: 10 * scale,
              top: 10 * scale,
              width: 54 * scale,
              height: 66 * scale,
            }}
          />
        )}
      </Pressable>
    </View>
  );
}

function TasksTab({
  onNavigateTask,
  onMessage,
}: {
  onNavigateTask?: (action: string) => void;
  onMessage: (message: string) => void;
}) {
  const data = useStarPassStore((state) => state.data);
  const claimTask = useStarPassStore((state) => state.claimTask);
  const refreshTask = useStarPassStore((state) => state.refreshTask);
  const scale = useStarPassScale();
  const refreshLimit = getStarPassTaskRefreshLimit(data.tier);
  const remainingRefreshes = Math.max(0, refreshLimit - data.taskRefreshesUsed);
  const sections: { title: string; kind: 'daily' | 'weekly' }[] = [
    { title: 'Daily tasks', kind: 'daily' },
    { title: 'Weekly tasks', kind: 'weekly' },
  ];

  const doClaim = async (task: StarPassTaskState) => {
    const result = await claimTask(task.key);
    if (!result.ok) {
      onMessage(result.message);
      playSoundEffect('error');
      return;
    }
    playSoundEffect(result.leveledUp ? 'star_pass_level_up' : 'daily_reward');
  };

  const doRefresh = async (task: StarPassTaskState) => {
    const result = await refreshTask(task.key);
    if (!result.ok) {
      onMessage(result.message);
      playSoundEffect('error');
    }
  };

  return (
    <ScrollView
      style={[
        styles.tabScroll,
        { left: 440 * scale, top: 170 * scale, width: 1420 * scale, height: 840 * scale },
      ]}
      contentContainerStyle={{ paddingBottom: 40 * scale, gap: 14 * scale }}
    >
      {sections.map((section) => (
        <View key={section.kind} style={{ gap: 10 * scale }}>
          <Text style={[styles.sectionTitle, { fontSize: 32 * scale }]}>
            {section.title}
            {section.kind === 'daily' && data.tier !== 'free'
              ? ` · Refresh ${remainingRefreshes}/${refreshLimit}`
              : ''}
          </Text>
          {data.tasks
            .filter((task) => task.kind === section.kind)
            .map((task) => {
              const complete = task.progress >= task.target;
              return (
                <View
                  key={task.key}
                  style={[
                    styles.taskRow,
                    { width: 1360 * scale, minHeight: 132 * scale, padding: 18 * scale },
                  ]}
                >
                  <Image
                    source={STAR_PASS_HUB_ASSETS.listRow}
                    style={StyleSheet.absoluteFill}
                    resizeMode="stretch"
                  />
                  <View style={{ flex: 1, gap: 8 * scale, paddingLeft: 12 * scale }}>
                    <Text style={[styles.taskLabel, { fontSize: 26 * scale }]}>{task.label}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * scale }}>
                      <View style={{ width: 420 * scale, height: 30 * scale }}>
                        <Image
                          source={STAR_PASS_HUB_ASSETS.miniBarFrame}
                          style={{ width: 420 * scale, height: 30 * scale }}
                          resizeMode="stretch"
                        />
                        <View
                          style={{
                            position: 'absolute',
                            left: 0,
                            top: 0,
                            width: (420 * scale * Math.min(1, task.progress / task.target)),
                            height: 30 * scale,
                            overflow: 'hidden',
                          }}
                        >
                          <Image
                            source={STAR_PASS_HUB_ASSETS.miniBarFill}
                            style={{ width: 420 * scale, height: 30 * scale }}
                            resizeMode="stretch"
                          />
                        </View>
                      </View>
                      <Text style={[styles.taskProgress, { fontSize: 22 * scale }]}>
                        {`${Math.min(task.progress, task.target)}/${task.target}`}
                      </Text>
                      <Text style={[styles.taskPoints, { fontSize: 22 * scale }]}>
                        {`+${task.points} pts`}
                      </Text>
                    </View>
                  </View>
                  {task.claimed ? (
                    <TaskButton
                      label="Done"
                      asset={STAR_PASS_HUB_ASSETS.btnTaskClaim}
                      onPress={() => undefined}
                    />
                  ) : complete ? (
                    <TaskButton
                      label="Claim"
                      asset={STAR_PASS_HUB_ASSETS.btnTaskClaim}
                      onPress={() => void doClaim(task)}
                    />
                  ) : (
                    <TaskButton
                      label="Go"
                      asset={STAR_PASS_HUB_ASSETS.btnGo}
                      onPress={() => onNavigateTask?.(task.action)}
                    />
                  )}
                  {section.kind === 'daily' &&
                    !complete &&
                    !task.claimed &&
                    data.tier !== 'free' &&
                    remainingRefreshes > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Refresh this daily task"
                      onPress={() => void doRefresh(task)}
                      style={[styles.refreshButton, { marginLeft: 10 * scale }]}
                    >
                      <Text style={[styles.refreshText, { fontSize: 20 * scale }]}>Refresh</Text>
                    </Pressable>
                  )}
                  {task.claimed && (
                    <Text style={[styles.taskClaimed, { fontSize: 22 * scale }]}>Claimed</Text>
                  )}
                </View>
              );
            })}
        </View>
      ))}
    </ScrollView>
  );
}

function TaskButton({
  label,
  asset,
  onPress,
}: {
  label: string;
  asset: number;
  onPress: () => void;
}) {
  const scale = useStarPassScale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: 168 * scale, height: 72 * scale, marginLeft: 10 * scale }}
    >
      <Image source={asset} style={{ width: 168 * scale, height: 72 * scale }} resizeMode="contain" />
      <Text style={[styles.taskButtonText, { fontSize: 22 * scale }]}>{label}</Text>
    </Pressable>
  );
}

function PrivilegesTab() {
  const scale = useStarPassScale();
  const rows = [
    { label: 'Free reward track', free: '✓', star: '✓', premium: '✓' },
    { label: 'Premium reward track', free: '—', star: '✓', premium: '✓' },
    { label: 'Pass point bonus', free: '0%', star: '+20%', premium: '+30%' },
    { label: 'Instant pass levels', free: '—', star: '—', premium: '+5' },
    { label: 'Normal outfit set', free: '—', star: '✓', premium: '✓' },
    { label: 'Deluxe outfit set', free: '—', star: '—', premium: '✓' },
    { label: 'Garden decor at level 10', free: '—', star: '—', premium: '✓' },
    { label: 'Profile frame at level 15', free: '—', star: '—', premium: '✓' },
    { label: 'Task refresh per day', free: '0', star: '1', premium: '3' },
  ];
  return (
    <View
      style={[
        styles.privileges,
        { left: 500 * scale, top: 200 * scale, width: 1300 * scale },
      ]}
    >
      <Text style={[styles.sectionTitle, { fontSize: 34 * scale }]}>Pass privileges</Text>
      <View style={[styles.privilegeHeader, { paddingVertical: 12 * scale }]}>
        <Text style={[styles.privilegeLabel, { fontSize: 24 * scale }]}>Benefit</Text>
        <Text style={[styles.privilegeCell, styles.privilegeFree, { fontSize: 24 * scale }]}>Free</Text>
        <Text style={[styles.privilegeCell, { fontSize: 24 * scale }]}>Star Pass</Text>
        <Text style={[styles.privilegeCell, { fontSize: 24 * scale }]}>Premium</Text>
      </View>
      {rows.map((row) => (
        <View key={row.label} style={[styles.privilegeRow, { paddingVertical: 12 * scale }]}>
          <Text style={[styles.privilegeLabel, { fontSize: 23 * scale }]}>{row.label}</Text>
          <Text style={[styles.privilegeCell, { fontSize: 23 * scale }]}>{row.free}</Text>
          <Text style={[styles.privilegeCell, { fontSize: 23 * scale }]}>{row.star}</Text>
          <Text style={[styles.privilegeCell, { fontSize: 23 * scale }]}>{row.premium}</Text>
        </View>
      ))}
    </View>
  );
}

function ShopTab({ onMessage }: { onMessage: (message: string) => void }) {
  const data = useStarPassStore((state) => state.data);
  const buyShopItem = useStarPassStore((state) => state.buyShopItem);
  const week = useStarPassStore((state) => state.week);
  const scale = useStarPassScale();
  const weekId = week?.id ?? 'w1_starbloom';

  const buy = async (itemId: string) => {
    const result = await buyShopItem(itemId);
    if (!result.ok) {
      onMessage(result.message);
      playSoundEffect('error');
      return;
    }
    playSoundEffect('buy');
  };

  return (
    <ScrollView
      style={[
        styles.tabScroll,
        { left: 450 * scale, top: 180 * scale, width: 1400 * scale, height: 840 * scale },
      ]}
      contentContainerStyle={[
        styles.shopGrid,
        { gap: 20 * scale, paddingBottom: 30 * scale },
      ]}
    >
      {STAR_PASS_SHOP_ITEMS.map((item) => {
        const bought = data.shopPurchases[item.id] ?? 0;
        const soldOut = bought >= item.weeklyLimit;
        const reward = item.rewards[0];
        return (
          <View
            key={item.id}
            style={[styles.shopCard, { width: 400 * scale, minHeight: 336 * scale, padding: 16 * scale }]}
          >
            <Image
              source={STAR_PASS_HUB_ASSETS.shopCard}
              style={StyleSheet.absoluteFill}
              resizeMode="stretch"
            />
            <Text style={[styles.shopName, { fontSize: 25 * scale }]}>{item.label}</Text>
            {reward && (
              <View style={{ alignItems: 'center', height: 150 * scale }}>
                <StarPassRewardIcon reward={reward} weekId={weekId} size={140} x={0} y={0} />
              </View>
            )}
            <Text style={[styles.shopLimit, { fontSize: 20 * scale }]}>
              {`${bought}/${item.weeklyLimit} this week`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Buy ${item.label} for ${item.price} Star Tokens`}
              disabled={soldOut}
              onPress={() => void buy(item.id)}
              style={[
                styles.shopBuy,
                soldOut && styles.shopBuyDisabled,
                { paddingVertical: 10 * scale, marginTop: 8 * scale },
              ]}
            >
              <Text style={[styles.shopBuyText, { fontSize: 22 * scale }]}>
                {soldOut ? 'Sold out' : `${item.price} tokens`}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

function GrowthTab({ onMessage }: { onMessage: (message: string) => void }) {
  const data = useStarPassStore((state) => state.data);
  const claimGrowth = useStarPassStore((state) => state.claimGrowth);
  const scale = useStarPassScale();

  const claim = async (level: number) => {
    const result = await claimGrowth(level);
    if (!result.ok) {
      onMessage(result.message);
      playSoundEffect('error');
      return;
    }
    playSoundEffect('daily_reward');
  };

  return (
    <View
      style={[
        styles.growth,
        { left: 500 * scale, top: 200 * scale, width: 1300 * scale },
      ]}
    >
      <Text style={[styles.sectionTitle, { fontSize: 34 * scale }]}>Lifetime pass growth</Text>
      <Text style={[styles.growthLevel, { fontSize: 30 * scale }]}>
        {`${data.lifetimeLevels} lifetime levels`}
      </Text>
      <View style={[styles.growthRow, { marginTop: 40 * scale, gap: 36 * scale }]}>
        {STAR_PASS_GROWTH_REWARDS.map((milestone) => {
          const unlocked = data.lifetimeLevels >= milestone.level;
          const claimed = data.growthClaimed.includes(milestone.level);
          return (
            <View
              key={milestone.level}
              style={[styles.growthNode, { width: 260 * scale, padding: 18 * scale, gap: 10 * scale }]}
            >
              <Image
                source={
                  unlocked
                    ? STAR_PASS_HUB_ASSETS.milestoneNodeDone
                    : STAR_PASS_HUB_ASSETS.milestoneNode
                }
                style={{ width: 96 * scale, height: 96 * scale }}
                resizeMode="contain"
              />
              <Text style={[styles.growthNodeLevel, { fontSize: 26 * scale }]}>
                {`Level ${milestone.level}`}
              </Text>
              {milestone.rewards.map((reward, index) => (
                <View key={`${milestone.level}-${index}`} style={styles.growthReward}>
                  <StarPassRewardIcon
                    reward={reward}
                    weekId="w1_starbloom"
                    size={64}
                    x={0}
                    y={0}
                  />
                  <Text style={[styles.growthRewardText, { fontSize: 18 * scale }]}>
                    {getStarPassRewardLabel(reward, 'w1_starbloom')}
                  </Text>
                </View>
              ))}
              <Pressable
                accessibilityRole="button"
                disabled={!unlocked || claimed}
                onPress={() => void claim(milestone.level)}
                style={[
                  styles.growthClaim,
                  (!unlocked || claimed) && styles.growthClaimDisabled,
                  { paddingVertical: 10 * scale, marginTop: 8 * scale },
                ]}
              >
                <Text style={[styles.growthClaimText, { fontSize: 20 * scale }]}>
                  {claimed ? 'Claimed' : unlocked ? 'Claim' : 'Locked'}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Dialog({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <Pressable style={styles.dialogScrim} onPress={onClose}>
      <Pressable style={styles.dialog} onPress={() => undefined}>
        {children}
        <Pressable style={styles.dialogButton} onPress={onClose}>
          <Text style={styles.dialogButtonText}>Close</Text>
        </Pressable>
      </Pressable>
    </Pressable>
  );
}

function PrizePoolDialog({
  weekId,
  onClose,
}: {
  weekId: StarPassWeekId;
  onClose: () => void;
}) {
  const levels = Array.from({ length: STAR_PASS_LEVEL_COUNT }, (_, index) => index + 1);
  return (
    <Dialog onClose={onClose}>
      <Text style={styles.dialogTitle}>This week&apos;s prize pool</Text>
      <ScrollView style={{ maxHeight: 420 }}>
        {levels.map((level) => (
          <View key={level} style={styles.prizeRow}>
            <Text style={styles.prizeLevel}>{`Lv ${level}`}</Text>
            <Text style={styles.prizeText}>
              {`Free: ${getStarPassReward(level, 'free', 'free')
                .map((reward) => getStarPassRewardLabel(reward, weekId))
                .join(', ')}`}
            </Text>
            {(() => {
              const passRewards = getStarPassReward(level, 'pass', 'star');
              const premiumRewards = getStarPassReward(level, 'pass', 'premium').slice(
                passRewards.length,
              );
              return (
                <>
                  <Text style={styles.prizeText}>
                    {`Pass: ${passRewards
                      .map((reward) => getStarPassRewardLabel(reward, weekId))
                      .join(', ')}`}
                  </Text>
                  {premiumRewards.length > 0 && (
                    <Text style={styles.prizeText}>
                      {`Premium: ${premiumRewards
                        .map((reward) => getStarPassRewardLabel(reward, weekId))
                        .join(', ')}`}
                    </Text>
                  )}
                </>
              );
            })()}
          </View>
        ))}
      </ScrollView>
    </Dialog>
  );
}

function LeaderboardDialog({ onClose }: { onClose: () => void }) {
  const leaderboard = useStarPassStore((state) => state.leaderboard);
  const [rows, setRows] = useState<StarPassLeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true;
    void leaderboard().then((result) => {
      if (!mounted) return;
      setRows(result);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [leaderboard]);
  return (
    <Dialog onClose={onClose}>
      <Text style={styles.dialogTitle}>Friends leaderboard</Text>
      {loading ? (
        <Text style={styles.dialogBody}>Loading…</Text>
      ) : rows.length === 0 ? (
        <Text style={styles.dialogBody}>Add friends to compare this week&apos;s pass points.</Text>
      ) : (
        rows.map((row) => (
          <View key={row.user_id} style={styles.leaderRow}>
            {row.rank <= 3 ? (
              <Image
                source={
                  row.rank === 1
                    ? STAR_PASS_HUB_ASSETS.rank1
                    : row.rank === 2
                      ? STAR_PASS_HUB_ASSETS.rank2
                      : STAR_PASS_HUB_ASSETS.rank3
                }
                style={styles.rankIcon}
                resizeMode="contain"
              />
            ) : (
              <Text style={styles.rankNumber}>{row.rank}</Text>
            )}
            <Text style={styles.leaderName}>{row.nickname}</Text>
            <Text style={styles.leaderPoints}>{`${row.points} pts`}</Text>
          </View>
        ))
      )}
      <Text style={styles.leaderNote}>Leaderboard is just for fun — no rank rewards.</Text>
    </Dialog>
  );
}

function PreviewDialog({
  weekId,
  onClose,
}: {
  weekId: StarPassWeekId;
  onClose: () => void;
}) {
  const [tier, setTier] = useState<'normal' | 'deluxe'>('deluxe');
  return (
    <Dialog onClose={onClose}>
      <Text style={styles.dialogTitle}>Featured outfits</Text>
      <View style={styles.previewStage}>
        <StarPassCapybara
          size={320}
          x={0}
          y={0}
          weekId={weekId}
          tier={tier}
          scaleOverride={1}
        />
      </View>
      <Text style={styles.dialogBody}>{STAR_PASS_OUTFIT_NAMES[weekId][tier]}</Text>
      <View style={styles.dialogButtons}>
        <Pressable style={styles.dialogButton} onPress={() => setTier('normal')}>
          <Text style={styles.dialogButtonText}>Normal</Text>
        </Pressable>
        <Pressable style={styles.dialogButton} onPress={() => setTier('deluxe')}>
          <Text style={styles.dialogButtonText}>Deluxe</Text>
        </Pressable>
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  dim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(25, 13, 40, 0.42)',
  },
  comingSoonCanvas: { backgroundColor: '#2b1938' },
  comingSoon: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  comingSoonTitle: { color: '#fff7e8', fontSize: 48, fontWeight: '900' },
  comingSoonBody: { color: '#ffe8ad', fontSize: 24, fontWeight: '700' },
  trackScroll: { position: 'absolute' },
  trackPage: { flexDirection: 'row' },
  levelColumn: { alignItems: 'center' },
  levelColumnText: {
    position: 'absolute',
    top: 8,
    color: '#5b3240',
    fontWeight: '900',
    textAlign: 'center',
    width: '100%',
  },
  trackSlot: { position: 'relative' },
  trackSlotButton: { position: 'absolute' },
  pageDots: { position: 'absolute', flexDirection: 'row', gap: 8 },
  pageDot: { backgroundColor: 'rgba(255,255,255,0.4)' },
  pageDotActive: { backgroundColor: '#ffe08a' },
  tabScroll: { position: 'absolute' },
  sectionTitle: { color: '#fff7e8', fontWeight: '900' },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    overflow: 'hidden',
  },
  taskLabel: { color: '#5b3240', fontWeight: '900' },
  taskProgress: { color: '#6b4535', fontWeight: '800' },
  taskPoints: { color: '#a04a6c', fontWeight: '900' },
  taskButtonText: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 18,
    textAlign: 'center',
    color: '#5b3240',
    fontWeight: '900',
  },
  taskClaimed: { color: '#3d7a4c', fontWeight: '900', marginLeft: 12 },
  refreshButton: {
    backgroundColor: '#f4c96b',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  refreshText: { color: '#5b3240', fontWeight: '900' },
  privileges: { position: 'absolute' },
  privilegeHeader: {
    flexDirection: 'row',
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(255,255,255,0.5)',
  },
  privilegeRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.35)',
  },
  privilegeLabel: {
    flex: 2,
    color: '#fff7e8',
    fontWeight: '700',
    textAlign: 'left',
  },
  privilegeCell: {
    flex: 1,
    color: '#fff7e8',
    fontWeight: '800',
    textAlign: 'center',
  },
  privilegeFree: { color: '#d8cbd8' },
  shopGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  shopCard: {
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
  },
  shopName: { color: '#5b3240', fontWeight: '900', textAlign: 'center' },
  shopLimit: { color: '#7b5740', fontWeight: '700' },
  shopBuy: {
    backgroundColor: '#ed9db5',
    borderRadius: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  shopBuyDisabled: { backgroundColor: '#b8a8a0' },
  shopBuyText: { color: '#fff', fontWeight: '900' },
  growth: { position: 'absolute' },
  growthLevel: { color: '#ffe8ad', fontWeight: '800', marginTop: 8 },
  growthRow: { flexDirection: 'row', flexWrap: 'wrap' },
  growthNode: { alignItems: 'center', backgroundColor: 'rgba(50,28,60,0.72)', borderRadius: 20 },
  growthNodeLevel: { color: '#fff7e8', fontWeight: '900' },
  growthReward: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  growthRewardText: { color: '#fff7e8', fontWeight: '800', flexShrink: 1 },
  growthClaim: {
    backgroundColor: '#ed9db5',
    borderRadius: 12,
    paddingHorizontal: 28,
  },
  growthClaimDisabled: { backgroundColor: '#8d7a83' },
  growthClaimText: { color: '#fff', fontWeight: '900' },
  messageWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 30,
  },
  messageBubble: {
    maxWidth: 640,
    backgroundColor: 'rgba(43,24,46,0.95)',
    borderRadius: 18,
    paddingHorizontal: 24,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 10,
  },
  messageText: { color: '#fff7e8', fontSize: 19, textAlign: 'center', fontWeight: '700' },
  messageClose: {
    backgroundColor: '#f6c453',
    paddingHorizontal: 22,
    paddingVertical: 8,
    borderRadius: 12,
  },
  messageCloseText: { color: '#4a2b1b', fontWeight: '900' },
  dialogScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15,8,25,0.66)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialog: {
    width: 520,
    maxWidth: '92%',
    maxHeight: '86%',
    backgroundColor: '#fff4df',
    borderRadius: 24,
    padding: 24,
    gap: 14,
  },
  dialogTitle: { color: '#5b3240', fontSize: 25, fontWeight: '900', textAlign: 'center' },
  dialogBody: { color: '#6c4634', fontSize: 17, lineHeight: 25, textAlign: 'center' },
  dialogButtons: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  dialogButton: {
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#ead7c1',
    alignItems: 'center',
    alignSelf: 'center',
  },
  dialogConfirm: { backgroundColor: '#e989a6' },
  dialogButtonText: { color: '#5b3240', fontSize: 16, fontWeight: '900' },
  dialogConfirmText: { color: '#fff' },
  inspectList: { maxHeight: 420 },
  inspectRewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 6,
  },
  inspectReward: { width: 110, height: 110, alignItems: 'center', justifyContent: 'center' },
  inspectRewardText: { flex: 1, color: '#6c4634', fontSize: 18, fontWeight: '800' },
  prizeRow: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#cbb29a' },
  prizeLevel: { color: '#5b3240', fontSize: 16, fontWeight: '900' },
  prizeText: { color: '#6c4634', fontSize: 14, lineHeight: 20 },
  leaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rankIcon: { width: 48, height: 54 },
  rankNumber: { width: 48, textAlign: 'center', color: '#5b3240', fontSize: 18, fontWeight: '900' },
  leaderName: { flex: 1, color: '#5b3240', fontSize: 18, fontWeight: '800' },
  leaderPoints: { color: '#a04a6c', fontSize: 17, fontWeight: '900' },
  leaderNote: { color: '#8a6a55', fontSize: 13, textAlign: 'center' },
  previewStage: { height: 320, alignItems: 'center', justifyContent: 'center' },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,10,30,0.25)',
  },
  busyText: { color: '#fff', fontSize: 22, fontWeight: '900' },
});