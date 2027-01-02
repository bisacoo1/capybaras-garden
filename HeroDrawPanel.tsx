import { useEffect, useMemo, useRef, useState } from 'react';
import { useAssets } from 'expo-asset';
import {
  Animated,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageStyle,
} from 'react-native';
import { HERO_DRAW_ANIMATION, HERO_DRAW_CARDS, HERO_DRAW_GOLD_ANIMATION, HERO_DRAW_ITEMS, HERO_DRAW_PRELOADS, HERO_DRAW_UI, HERO_LOBBY, HERO_REVEAL_ASSETS } from './heroDrawAssets';
import { getHeroDrawGemCost, HERO_DROP_RATES } from './heroDrawRules';
import { useHeroDrawStore, type HeroDrawResult, type HeroDrawReward } from './heroDrawStore';
import { playSoundEffect } from './soundEffects';
import { HERO_ASSETS } from './heroAssets';
import type { HeroId } from './heroIds';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStarPassStore } from './starPassStore';

const HERO_POWER_FRAMES = ['power_1', 'power_2', 'power_3', 'power_4'] as const;
const heroLabel = (hero: string | null) =>
  hero === 'mochi_thunder' ? 'Thunder Mochi' : 'Moon Witch Plum';

// Keep static event art off separate Skia canvases to avoid exhausting mobile
// WebGL contexts (same rule as GardenScreen.PixelIcon / StarPassUI.SpImage).
// This panel mounts dozens of sprites at once; one <Canvas> per sprite used to
// knock out both this screen's background and the garden's main Skia canvas,
// leaving a white lobby and, after pressing Back, a solid-green garden.
const PIXEL_IMAGE_STYLE: ImageStyle & { imageRendering?: 'pixelated' } =
  Platform.OS === 'web' ? { imageRendering: 'pixelated' } : {};

function PixelImage({
  source,
  width,
  height,
  fit = 'contain',
  sourceRect,
}: {
  source: number;
  width: number;
  height: number;
  fit?: 'contain' | 'cover';
  sourceRect?: readonly [number, number, number, number];
}) {
  const [measured, setMeasured] = useState<{
    source: number;
    width: number;
    height: number;
  } | null>(null);
  if (!sourceRect) {
    return (
      <Image
        source={source}
        resizeMode={fit}
        style={[PIXEL_IMAGE_STYLE, { width, height }]}
      />
    );
  }
  // Cropped sprite (hero faces on reward cards): show only sourceRect by
  // positioning the full image inside an overflow-hidden box.
  const [sourceX, sourceY, sourceWidth, sourceHeight] = sourceRect;
  const natural =
    measured?.source === source ? measured : null;
  if (!natural) {
    return (
      <Image
        source={source}
        resizeMode="contain"
        onLoad={(event) => {
          const loaded = event.nativeEvent.source;
          if (loaded?.width && loaded?.height) {
            setMeasured({ source, width: loaded.width, height: loaded.height });
          }
        }}
        style={[PIXEL_IMAGE_STYLE, { width, height, opacity: 0 }]}
      />
    );
  }
  const scale =
    fit === 'cover'
      ? Math.max(width / sourceWidth, height / sourceHeight)
      : Math.min(width / sourceWidth, height / sourceHeight);
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Image
        source={source}
        resizeMode="stretch"
        style={[
          PIXEL_IMAGE_STYLE,
          {
            position: 'absolute',
            width: natural.width * scale,
            height: natural.height * scale,
            left: (width - sourceWidth * scale) / 2 - sourceX * scale,
            top: (height - sourceHeight * scale) / 2 - sourceY * scale,
          },
        ]}
      />
    </View>
  );
}

function StageImage({
  source,
  x,
  y,
  width,
  height,
  onPress,
  accessibilityLabel,
}: {
  source: number;
  x: number;
  y: number;
  width: number;
  height: number;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const image = <PixelImage source={source} width={width} height={height} />;
  if (!onPress) return <View style={[styles.stageImage, { left: x, top: y, width, height }]}>{image}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.stageImage, { left: x, top: y, width, height }]}
    >
      {image}
    </Pressable>
  );
}

const rewardAsset = (reward: HeroDrawReward) => {
  if (reward.kind === 'hero') return reward.hero === 'mochi_thunder' ? HERO_DRAW_ITEMS.mochi : HERO_DRAW_ITEMS.plum;
  if (reward.kind === 'coins') return HERO_DRAW_ITEMS.coin;
  if (reward.kind === 'carrot_seeds') return HERO_DRAW_ITEMS.carrotSeeds;
  if (reward.kind === 'strawberry_seeds') return HERO_DRAW_ITEMS.strawberrySeeds;
  if (reward.kind === 'basic_fertilizer') return HERO_DRAW_ITEMS.basicFertilizer;
  return HERO_DRAW_ITEMS.superFertilizer;
};

const cardFace = (reward: HeroDrawReward) => {
  if (reward.kind === 'hero') return HERO_DRAW_CARDS.hero;
  // >= 2000 also covers duplicate heroes, which the server converts to 20,000 coins.
  if (reward.kind === 'super_fertilizer' || reward.quantity >= 2000) return HERO_DRAW_CARDS.rare;
  return HERO_DRAW_CARDS.common;
};

function RewardCard({ reward, index }: { reward: HeroDrawReward; index: number }) {
  const [scaleX] = useState(() => new Animated.Value(1));
  const [faceUp, setFaceUp] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.timing(scaleX, { toValue: 0, duration: 60, useNativeDriver: true }).start(() => {
        setFaceUp(true);
        Animated.timing(scaleX, { toValue: 1, duration: 60, useNativeDriver: true }).start();
      });
    }, index * 120);
    return () => clearTimeout(timer);
  }, [index, scaleX]);
  return (
    <Animated.View style={[styles.rewardCard, { transform: [{ scaleX }] }]}>
      <PixelImage
        source={faceUp ? cardFace(reward) : HERO_DRAW_CARDS.back}
        width={210}
        height={270}
      />
      {faceUp && (
        <View pointerEvents="none" style={styles.rewardIconPosition}>
          <PixelImage
            source={rewardAsset(reward)}
            width={96}
            height={96}
            sourceRect={
              reward.kind === 'hero'
                ? reward.hero === 'mochi_thunder'
                  ? [70, 65, 205, 200]
                  : [60, 12, 270, 245]
                : undefined
            }
          />
          <Text style={styles.rewardQuantity}>×{reward.quantity}</Text>
          {reward.kind === 'hero' && (
            <Text style={styles.rewardHero}>{heroLabel(reward.hero)}</Text>
          )}
        </View>
      )}
    </Animated.View>
  );
}

function HeroDrawLobby({
  info,
  timerText,
  starPassLive,
  starPassTimer,
  loading,
  error,
  preloadError,
  preloaded,
  skipAnimation,
  onClose,
  onOpenRates,
  onOpenStarPass,
  onDraw,
  onPreview,
  onToggleSkip,
  onNotice,
}: {
  info: ReturnType<typeof useHeroDrawStore.getState>['info'];
  timerText: string;
  starPassLive: boolean;
  starPassTimer: string;
  loading: boolean;
  error: string;
  preloadError: Error | null | undefined;
  preloaded: boolean;
  skipAnimation: boolean;
  onClose: () => void;
  onOpenRates: () => void;
  onOpenStarPass?: () => void;
  onDraw: (count: 1 | 10) => void;
  onPreview: (hero: HeroId) => void;
  onToggleSkip: () => void;
  onNotice: (message: string) => void;
}) {
  const tickets = info?.tickets ?? 0;
  const shortTimer = timerText.split(' ').slice(0, 2).join(' ');
  const dailyDiscount = tickets === 0 && info?.discountAvailable === true;
  const singleCost = getHeroDrawGemCost(1, tickets, info?.discountAvailable === true);
  const tenCost = getHeroDrawGemCost(10, tickets, false);
  const tenTickets = Math.min(tickets, 10);
  const tenCostLabel = tenTickets && tenCost
    ? `${tenTickets} ticket${tenTickets === 1 ? '' : 's'} + ${tenCost.toLocaleString()} gems`
    : tenTickets
      ? `${tenTickets} tickets`
      : `${tenCost.toLocaleString()} gems`;
  const singleImage = dailyDiscount ? HERO_LOBBY.drawOneDaily : HERO_LOBBY.drawOne;
  const canInteract = info?.isLive === true && !loading && preloaded;
  const drawTap = (count: 1 | 10) => {
    if (canInteract) {
      onDraw(count);
      return;
    }
    onNotice(
      preloadError
        ? 'Event art could not be loaded. Close and reopen the event to try again.'
        : loading
          ? 'Checking event time with the server…'
          : 'Preparing event art…',
    );
  };
  return (
    <View style={styles.conceptStage}>
      <StageImage source={HERO_LOBBY.back} x={32} y={28} width={220} height={142} onPress={onClose} accessibilityLabel="Back to garden" />
      <Text style={styles.conceptTitle}>Thunder &amp; Moon</Text>
      <Pressable onPress={onOpenRates} style={styles.helpButton} accessibilityRole="button" accessibilityLabel="Hero Draw rules and drop rates">
        <Text style={styles.helpText}>?</Text>
      </Pressable>
      <Text style={styles.conceptEventTimer}>{timerText}</Text>

      <View style={[styles.currencyPill, { left: 1504, top: 26 }]}>
        <PixelImage source={require('./assets_new/items/coin.png')} width={54} height={54} />
        <Text style={styles.currencyValue}>{(info?.coins ?? 0).toLocaleString()}</Text>
      </View>
      <View style={[styles.currencyPill, { left: 1805, top: 26 }]}>
        <PixelImage source={HERO_DRAW_UI.ticket} width={58} height={50} />
        <Text style={styles.currencyValue}>{tickets.toLocaleString()}</Text>
      </View>
      <View style={[styles.currencyPill, { left: 2104, top: 26, width: 265 }]}>
        <PixelImage source={require('./assets_new/items/gem.png')} width={54} height={54} />
        <Text style={styles.currencyValue}>{(info?.gems ?? 0).toLocaleString()}</Text>
      </View>

      {info?.isLive && (
        <>
          <StageImage source={HERO_LOBBY.heroTab} x={30} y={181} width={380} height={132} onPress={() => undefined} accessibilityLabel="Thunder and Moon Hero Draw" />
          <View style={[styles.tabTimerCover, { left: 47, top: 192, backgroundColor: '#367764' }]}>
            <Text style={styles.tabTimer}>{shortTimer}</Text>
          </View>
        </>
      )}
      {starPassLive && (
        <>
          <StageImage source={HERO_LOBBY.starTab} x={30} y={326} width={380} height={216} onPress={onOpenStarPass} accessibilityLabel="Open Star Pass" />
          <View style={[styles.tabTimerCover, { left: 47, top: 337, backgroundColor: '#79469d' }]}>
            <Text style={styles.tabTimer}>{starPassTimer}</Text>
          </View>
        </>
      )}

      <StageImage source={HERO_LOBBY.shop} x={445} y={192} width={172} height={184} onPress={() => onNotice('Event Shop — Coming soon')} accessibilityLabel="Event Shop, coming soon" />
      <Text pointerEvents="none" style={[styles.comingSoon, { left: 454, top: 350 }]}>Coming soon</Text>
      <StageImage source={HERO_LOBBY.totalRewards} x={445} y={386} width={172} height={184} onPress={() => onNotice('Total Rewards — Coming soon')} accessibilityLabel="Total Rewards, coming soon" />
      <Text pointerEvents="none" style={[styles.comingSoon, { left: 454, top: 544 }]}>Coming soon</Text>
      <StageImage source={HERO_LOBBY.dailySurprise} x={445} y={580} width={172} height={184} onPress={() => onNotice('Daily Surprise — Coming soon')} accessibilityLabel="Daily Surprise, coming soon" />
      <Text pointerEvents="none" style={[styles.comingSoon, { left: 454, top: 738 }]}>Coming soon</Text>
      <StageImage source={HERO_LOBBY.valuePacks} x={445} y={774} width={172} height={184} onPress={() => onNotice('Value Packs — Coming soon')} accessibilityLabel="Value Packs, coming soon" />
      <Text pointerEvents="none" style={[styles.comingSoon, { left: 454, top: 932 }]}>Coming soon</Text>

      <StageImage source={HERO_LOBBY.gift} x={2226} y={131} width={132} height={132} onPress={() => onNotice('No Hero Draw mail yet.')} accessibilityLabel="Hero Draw mailbox" />
      <StageImage source={HERO_LOBBY.rates} x={2226} y={300} width={132} height={132} onPress={onOpenRates} accessibilityLabel="View drop rates" />
      <StageImage source={HERO_LOBBY.preview} x={2226} y={469} width={132} height={132} onPress={() => onPreview('mochi_thunder')} accessibilityLabel="Preview Thunder Mochi" />

      <StageImage source={HERO_LOBBY.mochiTag} x={810} y={640} width={545} height={108} onPress={() => onPreview('mochi_thunder')} accessibilityLabel="Preview Thunder Mochi" />
      <StageImage source={HERO_LOBBY.plumTag} x={1530} y={640} width={545} height={108} onPress={() => onPreview('plum_moonwitch')} accessibilityLabel="Preview Moon Witch Plum" />
      <StageImage source={HERO_LOBBY.callout} x={2082} y={609} width={302} height={146} onPress={() => onPreview('plum_moonwitch')} accessibilityLabel="Preview Moon Witch Plum" />

      <StageImage source={HERO_LOBBY.ticketTag} x={1210} y={759} width={600} height={112} />
      <Text pointerEvents="none" style={styles.dailyDiscountNote}>First paid 1X draw daily · resets 00:00 Asia/Manila</Text>
      <StageImage source={singleImage} x={880} y={878} width={620} height={164} onPress={() => drawTap(1)} accessibilityLabel={dailyDiscount ? 'Draw once for 75 gems' : tickets ? 'Draw once using 1 Hero Ticket' : 'Draw once for 150 gems'} />
      <View pointerEvents="none" style={[styles.priceCover, { left: 1015, top: 930, width: 385, backgroundColor: '#4595cc' }]}>
        <Text style={styles.drawPriceText}>{tickets ? `${Math.min(tickets, 1)} ticket · 1X` : `${singleCost.toLocaleString()} gems · 1X`}</Text>
      </View>
      <StageImage source={HERO_LOBBY.drawTen} x={1510} y={878} width={620} height={164} onPress={() => drawTap(10)} accessibilityLabel={`Draw ten, ${tenCostLabel}`} />
      <View pointerEvents="none" style={[styles.priceCover, { left: 1640, top: 930, width: 405, backgroundColor: '#e69a27' }]}>
        <Text style={styles.drawPriceText}>{tenCostLabel} · 10X</Text>
      </View>
      <Pressable onPress={onToggleSkip} style={styles.skipToggle} accessibilityRole="button" accessibilityLabel={`Skip draw animation ${skipAnimation ? 'on' : 'off'}`}>
        <PixelImage source={HERO_LOBBY.skip} width={230} height={98} />
        <Text style={styles.skipToggleLabel}>{skipAnimation ? 'ON' : 'OFF'}</Text>
      </Pressable>

      {error !== '' && <Text accessibilityRole="alert" style={styles.conceptError}>{error}</Text>}
      {preloadError && <Text accessibilityRole="alert" style={styles.conceptError}>Event art could not be loaded: {preloadError.message}</Text>}
      {loading && <Text style={styles.conceptLoading}>Checking event time with the server…</Text>}
      {!preloaded && !preloadError && <Text style={styles.conceptLoading}>Preparing crisp event art…</Text>}
    </View>
  );
}

export default function HeroDrawPanel({
  visible,
  onClose,
  onOpenStarPass,
}: {
  visible: boolean;
  onClose: () => void;
  onOpenStarPass?: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [preloaded, preloadError] = useAssets(HERO_DRAW_PRELOADS);
  const info = useHeroDrawStore((state) => state.info);
  const now = useHeroDrawStore((state) => state.now);
  const loading = useHeroDrawStore((state) => state.loading);
  const busy = useHeroDrawStore((state) => state.busy);
  const error = useHeroDrawStore((state) => state.error);
  const refresh = useHeroDrawStore((state) => state.refresh);
  const draw = useHeroDrawStore((state) => state.draw);
  const buyTickets = useHeroDrawStore((state) => state.buyTickets);
  const clearError = useHeroDrawStore((state) => state.clearError);
  const starPassWeek = useStarPassStore((state) => state.week);
  const starPassNow = useStarPassStore((state) => state.now);
  const starPassWeekIsServer = useStarPassStore((state) => state.weekIsServer);
  const [ratesOpen, setRatesOpen] = useState(false);
  const [dialog, setDialog] = useState<'draw' | 'buy' | null>(null);
  const [drawCount, setDrawCount] = useState<1 | 10>(1);
  const [dontRemindNextDraw, setDontRemindNextDraw] = useState(false);
  const [skipDrawConfirmation, setSkipDrawConfirmation] = useState(false);
  const [ticketBundle, setTicketBundle] = useState<1 | 10>(1);
  const [page, setPage] = useState<'lobby' | 'drawing' | 'reveal' | 'results'>('lobby');
  const [animationFrame, setAnimationFrame] = useState(0);
  const [result, setResult] = useState<HeroDrawResult | null>(null);
  const [newHeroIndex, setNewHeroIndex] = useState(0);
  const [revealFrame, setRevealFrame] = useState(0);
  const [ticketOffer, setTicketOffer] = useState(false);
  const [skipAnimation, setSkipAnimation] = useState(false);
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<{ hero: HeroId; phase: 'reveal' | 'power'; frame: number } | null>(null);
  const requestId = useRef<{ signature: string; id: string } | null>(null);
  const safeWidth = width - insets.left - insets.right;
  const safeHeight = height - insets.top - insets.bottom;
  const stageScale = Math.min(safeWidth / 2400, safeHeight / 1080);
  const newHeroes = useMemo(
    () => result?.rewards.filter((reward) => reward.kind === 'hero' && reward.isNew && reward.hero) ?? [],
    [result],
  );
  const currentReveal = newHeroes[newHeroIndex];
  const eventTimeLeft = Math.max(0, (info?.endsAt ?? now) - now);
  const day = Math.floor(eventTimeLeft / 86_400_000);
  const hour = Math.floor((eventTimeLeft % 86_400_000) / 3_600_000);
  const minute = Math.floor((eventTimeLeft % 3_600_000) / 60_000);
  const timerText = info
    ? info.isLive ? `${day}d ${hour}h ${minute}m remaining` : 'Event ended'
    : 'Loading server event…';
  const ticketsToUse = Math.min(info?.tickets ?? 0, drawCount);
  const gemCost = getHeroDrawGemCost(drawCount, info?.tickets ?? 0, info?.discountAvailable === true);
  const starPassLive = starPassWeekIsServer && !!starPassWeek && starPassNow >= starPassWeek.startsAt && starPassNow < starPassWeek.endsAt;
  const starPassRemaining = Math.max(0, (starPassWeek?.endsAt ?? starPassNow) - starPassNow);
  const starPassTimer = `${Math.floor(starPassRemaining / 86_400_000)}d ${Math.floor((starPassRemaining % 86_400_000) / 3_600_000)}h`;

  useEffect(() => {
    if (visible) {
      void refresh();
    }
  }, [refresh, visible]);
  // GardenScreen already ticks the shared store every second; only poll here.
  useEffect(() => {
    if (!visible) return undefined;
    const statusTimer = setInterval(() => void refresh(), 60_000);
    return () => clearInterval(statusTimer);
  }, [refresh, visible]);
  useEffect(() => {
    if (page !== 'drawing') return undefined;
    let frame = 0;
    const timer = setInterval(() => {
      frame += 1;
      setAnimationFrame(Math.min(frame, 11));
      if (frame >= 12) {
        clearInterval(timer);
        setPage(newHeroes.length ? 'reveal' : 'results');
      }
    }, 110);
    return () => clearInterval(timer);
  }, [newHeroes.length, page]);
  useEffect(() => {
    if (page !== 'reveal' || !currentReveal?.hero) return undefined;
    const sound = currentReveal.hero === 'mochi_thunder' ? 'firework_boom' : 'gift_open';
    playSoundEffect(sound);
    let frame = 0;
    const timer = setInterval(() => {
      frame += 1;
      setRevealFrame(Math.min(frame, 11));
      if (frame >= 12) clearInterval(timer);
    }, 180);
    return () => clearInterval(timer);
  }, [currentReveal, page]);
  useEffect(() => {
    if (!preview) return undefined;
    if (preview.phase === 'reveal') {
      if (preview.frame >= 11) return undefined;
      const timer = setTimeout(() => {
        setPreview((current) => {
          if (!current) return null;
          return { ...current, frame: current.frame + 1 };
        });
      }, 180);
      return () => clearTimeout(timer);
    }
    if (preview.frame >= 4) {
      const timer = setTimeout(() => setPreview(null), 400);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => {
      setPreview((current) =>
        current ? { ...current, frame: current.frame + 1 } : null,
      );
    }, 130);
    return () => clearTimeout(timer);
  }, [preview]);

  const getRequestId = (signature: string) => {
    if (requestId.current?.signature === signature) return requestId.current.id;
    const id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
      const random = Math.floor(Math.random() * 16);
      return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
    });
    requestId.current = { signature, id };
    return id;
  };
  const beginDraw = async (count: 1 | 10 = drawCount) => {
    clearError();
    setDialog(null);
    try {
      const outcome = await draw(count, getRequestId(`draw:${count}`));
      requestId.current = null;
      setDialog(null);
      setResult(outcome);
      setAnimationFrame(0);
      setRevealFrame(0);
      setNewHeroIndex(0);
      setPage(skipAnimation ? (outcome.rewards.some((reward) => reward.kind === 'hero' && reward.isNew) ? 'reveal' : 'results') : 'drawing');
    } catch {
      setDialog(null);
    }
  };
  const completeDrawAfterSkip = () => setPage(newHeroes.length ? 'reveal' : 'results');
  const buyTicketPack = async () => {
    clearError();
    setDialog(null);
    try {
      await buyTickets(ticketBundle, getRequestId(`tickets:${ticketBundle}`));
      requestId.current = null;
      setDialog(null);
      setTicketOffer(false);
    } catch {
      setDialog(null);
    }
  };
  const startDrawTap = (count: 1 | 10) => {
    if (!info?.isLive || busy || !preloaded) return;
    setDrawCount(count);
    const needsTicketOffer = (info.tickets ?? 0) < count;
    setTicketOffer(needsTicketOffer);
    setDontRemindNextDraw(skipDrawConfirmation);
    if (skipDrawConfirmation) {
      void beginDraw(count);
      return;
    }
    setDialog('draw');
  };
  const startHeroPreview = (hero: HeroId) => {
    setNotice('');
    setPreview({ hero, phase: 'reveal', frame: 0 });
    playSoundEffect(hero === 'mochi_thunder' ? 'firework_boom' : 'gift_open');
  };
  const proceedToRevealOrResults = () => {
    setDialog(null);
    if (page === 'reveal' && newHeroIndex + 1 < newHeroes.length) {
      setRevealFrame(0);
      setNewHeroIndex((value) => value + 1);
      return;
    }
    setPage('results');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}>
      <View style={styles.backdrop}>
        <View pointerEvents="none" style={styles.fullBackground}>
          <PixelImage source={HERO_LOBBY.background} width={width} height={height} fit="cover" />
        </View>
        <View style={[styles.safeStage, { left: insets.left, right: insets.right, top: insets.top, bottom: insets.bottom }]}>
          <View style={[styles.conceptStage, { transform: [{ scale: stageScale }] }]}>
          {page === 'lobby' && (
            <HeroDrawLobby
              info={info}
              timerText={timerText}
              starPassLive={starPassLive}
              starPassTimer={starPassTimer}
              loading={loading}
              error={error}
              preloadError={preloadError}
              preloaded={!!preloaded}
              skipAnimation={skipAnimation}
              onClose={onClose}
              onOpenRates={() => setRatesOpen(true)}
              onOpenStarPass={onOpenStarPass}
              onDraw={startDrawTap}
              onPreview={startHeroPreview}
              onToggleSkip={() => setSkipAnimation((value) => !value)}
              onNotice={setNotice}
            />
          )}
          {page === 'drawing' && result && (
            <View style={[styles.stagePage, styles.animationStage]}>
              <PixelImage
                source={
                  newHeroes.length > 0 && animationFrame >= 5
                    ? HERO_DRAW_GOLD_ANIMATION[animationFrame - 5]
                    : HERO_DRAW_ANIMATION[animationFrame]
                }
                width={2400}
                height={1080}
                fit="contain"
              />
              <Pressable
                accessibilityRole="button"
                onPress={completeDrawAfterSkip}
                style={styles.drawSkipButton}
              >
                <PixelImage source={HERO_LOBBY.skip} width={250} height={105} />
              </Pressable>
            </View>
          )}
          {page === 'reveal' && currentReveal?.hero && (
            <Pressable
              style={[styles.stagePage, styles.animationStage]}
              onPress={() => {
                if (revealFrame === 11) proceedToRevealOrResults();
              }}
            >
              <PixelImage
                source={HERO_REVEAL_ASSETS[currentReveal.hero][revealFrame]}
                width={2400}
                height={1080}
                fit="contain"
              />
            </Pressable>
          )}
          {page === 'results' && result && (
            <View style={[styles.stagePage, styles.resultsPage]}>
              <Text style={styles.conceptResultTitle}>Draw Results</Text>
              <ScrollView horizontal style={styles.cardScroll} contentContainerStyle={styles.cardRow}>
                {result.rewards.map((reward, index) => (
                  <RewardCard key={`${reward.kind}-${index}`} reward={reward} index={index} />
                ))}
              </ScrollView>
              <View style={styles.resultButtons}>
                <Pressable onPress={() => { setPage('lobby'); setResult(null); }}>
                  <PixelImage source={HERO_DRAW_UI.confirm} width={330} height={120} />
                </Pressable>
                <Pressable disabled={busy} onPress={() => startDrawTap(10)}>
                  <PixelImage source={HERO_DRAW_UI.tenMore} width={350} height={120} />
                </Pressable>
              </View>
              {error !== '' && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            </View>
          )}
          {preview && (
            <Pressable
              style={[styles.stagePage, styles.animationStage]}
              onPress={() => {
                if (preview.phase === 'reveal' && preview.frame >= 11) {
                  setPreview({ ...preview, phase: 'power', frame: 0 });
                } else if (preview.phase === 'power' && preview.frame >= 4) {
                  setPreview(null);
                }
              }}
            >
              <PixelImage
                source={preview.phase === 'reveal'
                  ? HERO_REVEAL_ASSETS[preview.hero][preview.frame]
                  : HERO_ASSETS[preview.hero][HERO_POWER_FRAMES[Math.min(preview.frame, 3)] ]}
                width={2400}
                height={1080}
                fit={preview.phase === 'reveal' ? 'contain' : 'cover'}
              />
              {preview.phase === 'power' && (
                <Text style={styles.conceptTapPrompt}>
                  {preview.frame >= 4
                    ? 'Power preview · tap to return'
                    : heroLabel(preview.hero)}
                </Text>
              )}
            </Pressable>
          )}
          {dialog && (
            <View style={styles.dialogBackdrop}>
              <View style={styles.dialogCard}>
                <Text style={styles.sectionTitle}>
                  {dialog === 'buy' ? 'Confirm ticket purchase' : 'Confirm draw'}
                </Text>
                {dialog === 'buy' ? (
                  <>
                    <PixelImage
                      source={ticketBundle === 1 ? HERO_DRAW_UI.ticket : HERO_DRAW_UI.ticketTen}
                      width={ticketBundle === 1 ? 92 : 150}
                      height={90}
                    />
                    <Text style={styles.dialogCopy}>
                      Buy {ticketBundle} Hero Ticket{ticketBundle === 1 ? '' : 's'} for {ticketBundle === 1 ? '150' : '1,350'} gems?
                    </Text>
                    <Pressable disabled={busy} onPress={() => void buyTicketPack()} style={styles.confirmButton}>
                      <Text style={styles.buttonText}>Confirm purchase</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text style={styles.dialogCopy}>
                      {ticketOffer
                        ? (info?.tickets ?? 0) > 0
                          ? `Your ${info?.tickets ?? 0} ticket${(info?.tickets ?? 0) === 1 ? '' : 's'} will be used first. Buy a ticket or ticket bundle, or use ${gemCost} gems for the remaining draws.`
                          : `Buy a Hero Ticket or ticket bundle, or use ${gemCost} gems for ${drawCount} draw${drawCount === 1 ? '' : 's'}.`
                        : ticketsToUse
                          ? `Spend ${ticketsToUse} ticket${ticketsToUse === 1 ? '' : 's'}${gemCost ? ` and ${gemCost} gems` : ''} for ${drawCount} draw${drawCount === 1 ? '' : 's'}?`
                          : `Spend ${gemCost} gems for ${drawCount} draw${drawCount === 1 ? '' : 's'}?`}
                    </Text>
                    <Pressable onPress={() => setRatesOpen(true)} accessibilityRole="button">
                      <Text style={styles.dialogLink}>View drop rates</Text>
                    </Pressable>
                    {ticketOffer && (
                      <View style={styles.ticketOptions}>
                        <Pressable onPress={() => { setTicketBundle(1); setDialog('buy'); }}>
                          <PixelImage source={HERO_DRAW_UI.buyOne} width={280} height={94} />
                        </Pressable>
                        {drawCount === 10 && (
                          <Pressable onPress={() => { setTicketBundle(10); setDialog('buy'); }}>
                            <PixelImage source={HERO_DRAW_UI.buyTen} width={280} height={94} />
                          </Pressable>
                        )}
                      </View>
                    )}
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: dontRemindNextDraw }}
                      onPress={() => setDontRemindNextDraw((value) => !value)}
                      style={styles.dontRemindRow}
                    >
                      <View style={[styles.checkbox, dontRemindNextDraw && styles.checkboxChecked]}>
                        {dontRemindNextDraw && <Text style={styles.checkboxCheck}>✓</Text>}
                      </View>
                      <Text style={styles.dontRemindText}>Don&apos;t remind me for future draws</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy || !preloaded || !info?.isLive}
                      onPress={() => {
                        setSkipDrawConfirmation(dontRemindNextDraw);
                        void beginDraw();
                      }}
                      style={styles.confirmButton}
                    >
                      <Text style={styles.buttonText}>{busy ? 'Working…' : 'Confirm draw'}</Text>
                    </Pressable>
                  </>
                )}
                {error !== '' && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                <Pressable onPress={() => setDialog(null)} style={styles.cancelButton}>
                  <Text style={styles.buttonText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          )}
          {notice !== '' && (
            <View style={styles.dialogBackdrop}>
              <View style={styles.dialogCard}>
                <Text style={styles.sectionTitle}>{notice}</Text>
                <Pressable onPress={() => setNotice('')} style={styles.confirmButton}>
                  <Text style={styles.buttonText}>Close</Text>
                </Pressable>
              </View>
            </View>
          )}
          {ratesOpen && (
            <View style={styles.dialogBackdrop}>
              <View style={styles.dialogCard}>
                <Text style={styles.sectionTitle}>Drop rates</Text>
                {HERO_DROP_RATES.map(({ label, rate }) => (
                  <Text key={label} style={styles.rateLine}>{label} — {rate}%</Text>
                ))}
                <Text style={styles.helper}>14-day event. Tickets are used first. The first paid single draw each Asia/Manila day costs 75 gems. Each draw is independent; there is no guarantee or pity system. If you draw a hero you already own, it becomes 20,000 coins instead.</Text>
                <Pressable onPress={() => setRatesOpen(false)} style={styles.confirmButton}>
                  <Text style={styles.buttonText}>Close</Text>
                </Pressable>
              </View>
            </View>
          )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function HeroDrawEntry({
  onPress,
  size,
  timerText,
}: {
  onPress: () => void;
  size: number;
  timerText: string;
}) {
  return (
    <View style={{ width: size, height: size + 22, alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open Thunder and Moon Hero Draw. ${timerText}`}
        onPress={onPress}
        style={{ width: size, height: size }}
      >
        <PixelImage source={HERO_DRAW_UI.eventButton} width={size} height={size} />
      </Pressable>
      <Text pointerEvents="none" numberOfLines={1} style={styles.entryTimer}>{timerText}</Text>
    </View>
  );
}

export const HERO_DRAW_BANNER_SOURCE = HERO_DRAW_UI.banner;

export function HeroDrawEventsList({
  visible,
  timerText,
  onClose,
  onSelect,
}: {
  visible: boolean;
  timerText: string;
  onClose: () => void;
  onSelect: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bannerWidth = Math.min(
    960,
    width - insets.left - insets.right - 40,
    (height - insets.top - insets.bottom - 120) / 0.5625,
  );
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.eventsBackdrop}>
        <View style={[styles.eventsCard, { width: bannerWidth + 40 }]}>
          <View style={styles.eventsHeading}>
            <Text style={styles.eventsTitle}>Events</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close Events">
              <Text style={styles.eventsClose}>×</Text>
            </Pressable>
          </View>
          <Pressable onPress={onSelect} accessibilityRole="button" accessibilityLabel={`Thunder and Moon Hero Draw. ${timerText}`}>
            <PixelImage source={HERO_DRAW_BANNER_SOURCE} width={bannerWidth} height={bannerWidth * 0.5625} />
            <Text style={styles.eventsTimer}>{timerText}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#25193d' },
  fullBackground: StyleSheet.absoluteFill,
  safeStage: { position: 'absolute', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  conceptStage: { width: 2400, height: 1080, overflow: 'hidden' },
  stageImage: { position: 'absolute' },
  conceptTitle: { position: 'absolute', left: 284, top: 28, color: '#fff0cd', fontSize: 68, fontWeight: '900', textShadowColor: '#4d2819', textShadowRadius: 5, textShadowOffset: { width: 5, height: 5 } },
  helpButton: { position: 'absolute', left: 922, top: 23, width: 68, height: 74, alignItems: 'center', justifyContent: 'center' },
  helpText: { color: '#ffd33e', fontSize: 66, fontWeight: '900', textShadowColor: '#4b2b1d', textShadowRadius: 5, textShadowOffset: { width: 4, height: 4 } },
  conceptEventTimer: { position: 'absolute', left: 284, top: 119, color: '#ffe6ad', fontSize: 38, fontWeight: '900', textShadowColor: '#482a1d', textShadowRadius: 4, textShadowOffset: { width: 3, height: 3 } },
  currencyPill: { position: 'absolute', width: 278, height: 76, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderWidth: 6, borderColor: '#50301e', borderRadius: 38, backgroundColor: '#241a3e' },
  currencyValue: { color: '#fff3d9', fontSize: 35, fontWeight: '900', textShadowColor: '#492c1e', textShadowRadius: 3, textShadowOffset: { width: 3, height: 3 } },
  tabTimerCover: { position: 'absolute', minWidth: 132, height: 35, justifyContent: 'center', paddingHorizontal: 5 },
  tabTimer: { color: '#fff1d2', fontSize: 25, fontWeight: '900', textShadowColor: '#4f2e21', textShadowRadius: 3, textShadowOffset: { width: 2, height: 2 } },
  comingSoon: { position: 'absolute', width: 170, paddingVertical: 5, borderWidth: 3, borderColor: '#4c2b1d', borderRadius: 12, backgroundColor: '#7c4261', color: '#fff0d3', fontSize: 20, fontWeight: '900', textAlign: 'center', textShadowColor: '#4a2a1c', textShadowRadius: 3, textShadowOffset: { width: 2, height: 2 } },
  priceCover: { position: 'absolute', height: 66, justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
  drawPriceText: { color: '#fff5dd', fontSize: 33, fontWeight: '900', textShadowColor: '#4b2c1c', textShadowRadius: 3, textShadowOffset: { width: 2, height: 2 } },
  dailyDiscountNote: { position: 'absolute', left: 880, top: 1044, width: 1260, color: '#fff1cc', fontSize: 25, fontWeight: '900', textAlign: 'center', textShadowColor: '#4b281e', textShadowRadius: 4, textShadowOffset: { width: 2, height: 2 } },
  skipToggle: { position: 'absolute', left: 2150, top: 932, width: 230, height: 100, alignItems: 'center', justifyContent: 'center' },
  skipToggleLabel: { position: 'absolute', right: 22, top: 18, color: '#ffe777', fontSize: 22, fontWeight: '900', textShadowColor: '#29183e', textShadowRadius: 3 },
  conceptError: { position: 'absolute', left: 720, top: 830, width: 960, color: '#ffe0cf', fontSize: 26, fontWeight: '900', textAlign: 'center', textShadowColor: '#4b1b2b', textShadowRadius: 4 },
  conceptLoading: { position: 'absolute', left: 850, top: 850, width: 700, color: '#fff0cb', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  stagePage: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  animationStage: { backgroundColor: 'rgba(34,21,55,0.94)' },
  drawSkipButton: { position: 'absolute', right: 24, bottom: 18 },
  conceptTapPrompt: { position: 'absolute', bottom: 56, color: '#fff1cf', fontSize: 34, fontWeight: '900', textAlign: 'center', textShadowColor: '#422714', textShadowRadius: 5, textShadowOffset: { width: 3, height: 3 } },
  conceptResultTitle: { position: 'absolute', top: 100, color: '#fff0cd', fontSize: 60, fontWeight: '900', textShadowColor: '#4d2819', textShadowRadius: 5, textShadowOffset: { width: 4, height: 4 } },
  resultsPage: { backgroundColor: 'rgba(34,21,55,0.95)' },
  cardScroll: { position: 'absolute', left: 120, right: 120, top: 300, height: 430 },
  cardRow: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 28, paddingHorizontal: 20 },
  rewardCard: { width: 210, height: 320, alignItems: 'center', justifyContent: 'center' },
  rewardIconPosition: { position: 'absolute', top: 48, left: 20, right: 20, alignItems: 'center' },
  rewardQuantity: { color: '#533628', fontSize: 26, fontWeight: '900', textShadowColor: '#fff1cc', textShadowRadius: 3 },
  rewardHero: { color: '#533628', fontSize: 16, fontWeight: '900', textAlign: 'center' },
  resultButtons: { position: 'absolute', bottom: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 36 },
  ticketOptions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 },
  dialogBackdrop: { ...StyleSheet.absoluteFill, zIndex: 5, alignItems: 'center', justifyContent: 'center', padding: 80, backgroundColor: 'rgba(24,18,42,0.78)' },
  dialogCard: { width: 1450, gap: 28, padding: 52, borderWidth: 6, borderColor: '#70404d', borderRadius: 30, backgroundColor: '#fff0cc' },
  sectionTitle: { color: '#542f3d', fontSize: 54, fontWeight: '900', textAlign: 'center' },
  buttonText: { color: '#fff5db', fontSize: 46, fontWeight: '900', textAlign: 'center' },
  dialogCopy: { color: '#573d2c', fontSize: 46, lineHeight: 58, fontWeight: '700', textAlign: 'center' },
  dialogLink: { color: '#694284', fontSize: 42, fontWeight: '900', textAlign: 'center', textDecorationLine: 'underline' },
  confirmButton: { minHeight: 110, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#55a451' },
  dontRemindRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 10 },
  checkbox: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#f0d7a8', borderRadius: 6, backgroundColor: '#fff7e8' },
  checkboxChecked: { backgroundColor: '#78b951', borderColor: '#315b2d' },
  checkboxCheck: { color: '#26421f', fontSize: 38, lineHeight: 42, fontWeight: '900' },
  dontRemindText: { color: '#573d2c', fontSize: 40, fontWeight: '800' },
  cancelButton: { minHeight: 96, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#b4556f' },
  rateLine: { color: '#553a2b', fontSize: 42, fontWeight: '800' },
  helper: { color: '#684934', fontSize: 36, lineHeight: 44, fontWeight: '700' },
  error: { color: '#a3263d', fontSize: 24, fontWeight: '900', textAlign: 'center' },
  eventsBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(24,18,42,0.82)' },
  eventsCard: { gap: 16, padding: 20, borderWidth: 4, borderColor: '#542f48', borderRadius: 18, backgroundColor: '#f6dfaa' },
  eventsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eventsTitle: { color: '#572f3b', fontSize: 26, fontWeight: '900' },
  eventsClose: { color: '#572f3b', fontSize: 32, fontWeight: '900' },
  eventsTimer: { position: 'absolute', right: 12, bottom: 10, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 2, borderColor: '#4d2a1e', borderRadius: 8, backgroundColor: '#326f5d', color: '#fff0d0', fontSize: 15, fontWeight: '900' },
  entryTimer: { color: '#fff3d4', fontSize: 8, fontWeight: '900', textAlign: 'center' },
});
