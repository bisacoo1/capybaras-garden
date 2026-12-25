import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGameStore } from './gameStore';
import { playSoundEffect } from './soundEffects';
import SeatPickerModal from './SeatPickerModal';
import {
  claimTicketGift,
  describeFireworksError,
  fetchMySeats,
  fetchMyTicketGifts,
  fetchNickname,
  subscribeFireworksViewers,
  useSupabaseSession,
  type FireworksTicketGift,
  type FireworksViewer,
} from './eventTickets';
import { seatAnchor, spectatorsDrawOrder } from './fireworksSeatRules';

// The generated scene artwork is 1280x720 (16:9). We letterbox it inside the
// screen and position every overlay as a fraction of the image box so the
// composition lines up on any device.
const IMAGE_ASPECT = 720 / 1280;
const IMAGE_HEIGHT = 720;

const STAGE_LAUNCH_Y = 470 / IMAGE_HEIGHT;
const ROCKET_MIN_APEX = 0.08;
const ROCKET_MAX_APEX = 0.32;
const ROCKET_MS = 1050;
const BURST_MS = 1150;
const ROCKET_COLORS = [
  '#ffd24a',
  '#ff7eb6',
  '#7ec8ff',
  '#8ef0a0',
  '#ff6b6b',
  '#c084fc',
  '#ffa94d',
] as const;

const useNativeDriver = Platform.OS !== 'web';

type RocketSpec = {
  id: number;
  x: number;
  apexY: number;
  color: string;
  size: number;
};

type BurstSpec = {
  id: number;
  x: number;
  y: number;
  color: string;
  size: number;
};

function fitImage(width: number, height: number) {
  let imageWidth = width;
  let imageHeight = imageWidth * IMAGE_ASPECT;
  if (imageHeight > height) {
    imageHeight = height;
    imageWidth = imageHeight / IMAGE_ASPECT;
  }
  return {
    imageWidth,
    imageHeight,
    imageLeft: (width - imageWidth) / 2,
    imageTop: (height - imageHeight) / 2,
  };
}

function Rocket({
  rocket,
  originY,
  onApex,
}: {
  rocket: RocketSpec;
  originY: number;
  onApex: (rocket: RocketSpec) => void;
}) {
  const progress = useMemo(() => new Animated.Value(0), []);
  const opacity = useMemo(() => new Animated.Value(1), []);
  const flame = useMemo(() => new Animated.Value(1), []);

  useEffect(() => {
    const flight = Animated.timing(progress, {
      toValue: 1,
      duration: ROCKET_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver,
    });
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: 140,
      delay: ROCKET_MS - 110,
      useNativeDriver,
    });
    const flicker = Animated.loop(
      Animated.sequence([
        Animated.timing(flame, { toValue: 0.6, duration: 90, useNativeDriver }),
        Animated.timing(flame, { toValue: 1, duration: 90, useNativeDriver }),
      ]),
    );
    flicker.start();
    const animation = Animated.parallel([flight, fade]);
    animation.start(({ finished }) => {
      flicker.stop();
      if (finished) onApex(rocket);
    });
    return () => {
      animation.stop();
      flicker.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rocketHeight = 150 * rocket.size;
  const rocketWidth = rocketHeight * 0.4;

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: rocket.x - rocketWidth / 2,
        top: originY - rocketHeight / 2,
        opacity,
        zIndex: 6,
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [0, rocket.apexY - originY],
            }),
          },
        ],
      }}
    >
      <Animated.View style={{ opacity: flame }}>
        <Image
          source={require('./assets_new/fireworks/fw_rocket.png')}
          style={{ width: rocketWidth, height: rocketHeight }}
          resizeMode="contain"
          accessibilityElementsHidden
        />
      </Animated.View>
    </Animated.View>
  );
}

function Burst({
  burst,
  onDone,
}: {
  burst: BurstSpec;
  onDone: (id: number) => void;
}) {
  const core = useMemo(() => new Animated.Value(0), []);
  const fade = useMemo(() => new Animated.Value(1), []);
  const sparks = useMemo(
    () => Array.from({ length: 12 }, () => new Animated.Value(0)),
    [],
  );
  const angles = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) => (index / 12) * Math.PI * 2 + (burst.id % 5) * 0.17),
    [burst.id],
  );

  useEffect(() => {
    const animations = [
      Animated.timing(core, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(fade, {
        toValue: 0,
        duration: BURST_MS,
        delay: 260,
        useNativeDriver,
      }),
      ...sparks.map((spark, index) =>
        Animated.timing(spark, {
          toValue: 1,
          duration: 750 + (index % 4) * 110,
          delay: 130,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        }),
      ),
    ];
    const combined = Animated.parallel(animations);
    combined.start(({ finished }) => {
      if (finished) onDone(burst.id);
    });
    return () => combined.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const burstSize = 260 * burst.size;
  const sparkRadius = burstSize * 0.62;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: burst.x - burstSize / 2,
        top: burst.y - burstSize / 2,
        width: burstSize,
        height: burstSize,
        zIndex: 7,
      }}
    >
      <Animated.Image
        source={require('./assets_new/fireworks/fw_burst.png')}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: burstSize,
          height: burstSize,
          tintColor: burst.color,
          opacity: fade,
          transform: [
            {
              scale: core.interpolate({
                inputRange: [0, 1],
                outputRange: [0.18, 1],
              }),
            },
          ],
        }}
        resizeMode="contain"
      />
      {sparks.map((spark, index) => {
        const angle = angles[index];
        const dx = Math.cos(angle) * sparkRadius;
        const dy = Math.sin(angle) * sparkRadius + 34;
        return (
          <Animated.Image
            key={index}
            source={require('./assets_new/fireworks/fw_spark.png')}
            style={{
              position: 'absolute',
              left: burstSize / 2 - 8,
              top: burstSize / 2 - 8,
              width: 16,
              height: 16,
              tintColor: burst.color,
              opacity: spark.interpolate({
                inputRange: [0, 0.12, 1],
                outputRange: [0, 1, 0],
              }),
              transform: [
                { translateX: spark.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
                { translateY: spark.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
              ],
            }}
            resizeMode="contain"
          />
        );
      })}
    </View>
  );
}

type FireworksEventProps = {
  onClose: () => void;
  onVisitGarden: () => void;
};

export default function FireworksEvent({ onClose, onVisitGarden }: FireworksEventProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const eventTickets = useGameStore((state) => state.eventTickets);
  const { user } = useSupabaseSession();
  const [mySeats, setMySeats] = useState<number[] | null>(null);
  const [myGifts, setMyGifts] = useState<FireworksTicketGift[]>([]);
  const [seatRefreshKey, setSeatRefreshKey] = useState(0);
  const [convertOpen, setConvertOpen] = useState(false);
  const [buyOpen, setBuyOpen] = useState(false);
  const [claimBusy, setClaimBusy] = useState<string | null>(null);
  const [giftNotice, setGiftNotice] = useState('');
  const [viewers, setViewers] = useState<FireworksViewer[]>([]);
  const [myNickname, setMyNickname] = useState<string | null>(null);
  const [phase, setPhase] = useState<'splash' | 'show'>('splash');

  const [rockets, setRockets] = useState<RocketSpec[]>([]);
  const [bursts, setBursts] = useState<BurstSpec[]>([]);
  const nextRocketId = useRef(1);
  const flash = useMemo(() => new Animated.Value(0), []);
  const capyBob = useMemo(() => new Animated.Value(0), []);

  const userId = user?.id ?? null;
  const { imageWidth, imageHeight, imageLeft, imageTop } = fitImage(width, height);
  const imageScale = imageHeight / IMAGE_HEIGHT;
  const launchOriginY = imageTop + STAGE_LAUNCH_Y * imageHeight;
  const mySeat = mySeats && mySeats.length > 0 ? mySeats[0] : null;
  const hasAdmission = userId !== null ? (mySeats?.length ?? 0) > 0 : eventTickets > 0;

  const spawnRocket = useCallback(() => {
    const id = nextRocketId.current;
    nextRocketId.current += 1;
    const rocket: RocketSpec = {
      id,
      x: imageLeft + (0.5 + (Math.random() - 0.5) * 0.1) * imageWidth,
      apexY:
        imageTop +
        (ROCKET_MIN_APEX + Math.random() * (ROCKET_MAX_APEX - ROCKET_MIN_APEX)) * imageHeight,
      color: ROCKET_COLORS[Math.floor(Math.random() * ROCKET_COLORS.length)],
      size: 0.85 + Math.random() * 0.35,
    };
    setRockets((current) => (current.length >= 5 ? current : [...current, rocket]));
  }, [imageHeight, imageLeft, imageTop, imageWidth]);

  const handleApex = useCallback(
    (rocket: RocketSpec) => {
      setRockets((current) => current.filter((entry) => entry.id !== rocket.id));
      setBursts((current) => [
        ...current.slice(-4),
        {
          id: rocket.id,
          x: rocket.x,
          y: rocket.apexY,
          color: rocket.color,
          size: 0.85 + Math.random() * 0.5,
        },
      ]);
      flash.setValue(0.32);
      Animated.timing(flash, {
        toValue: 0,
        duration: 340,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }).start();
      playSoundEffect('snowman_tap');
    },
    [flash],
  );

  const handleBurstDone = useCallback((id: number) => {
    setBursts((current) => current.filter((entry) => entry.id !== id));
  }, []);

  useEffect(() => {
    if (phase !== 'show') return;
    spawnRocket();
    const interval = setInterval(spawnRocket, 820);
    return () => clearInterval(interval);
  }, [phase, spawnRocket]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!userId) return { seats: null as number[] | null, gifts: [] as FireworksTicketGift[] };
      try {
        const [seats, gifts] = await Promise.all([fetchMySeats(), fetchMyTicketGifts()]);
        return { seats, gifts };
      } catch {
        return { seats: [] as number[], gifts: [] as FireworksTicketGift[] };
      }
    };
    void load().then(({ seats, gifts }) => {
      if (cancelled) return;
      setMySeats(seats);
      setMyGifts(gifts);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, seatRefreshKey]);

  useEffect(() => {
    if (phase !== 'show' || !userId) return;
    let cancelled = false;
    fetchNickname(userId).then((nickname) => {
      if (!cancelled) setMyNickname(nickname);
    });
    return () => {
      cancelled = true;
    };
  }, [phase, userId]);

  useEffect(() => {
    if (phase !== 'show' || !userId || mySeat === null || myNickname === null) return undefined;
    const unsubscribe = subscribeFireworksViewers({
      nickname: myNickname,
      seat: mySeat,
      onSync: (next) => setViewers(next),
    });
    return () => {
      unsubscribe();
    };
  }, [phase, userId, mySeat, myNickname]);

  const acceptGift = async (gift: FireworksTicketGift) => {
    if (claimBusy) return;
    setClaimBusy(gift.gift_id);
    setGiftNotice('');
    try {
      const seat = await claimTicketGift(gift.gift_id);
      playSoundEffect('gift_open');
      setGiftNotice(`Seat ${seat} is yours!`);
      setSeatRefreshKey((current) => current + 1);
    } catch (claimError) {
      setGiftNotice(describeFireworksError(claimError));
    } finally {
      setClaimBusy(null);
    }
  };

  useEffect(() => {
    const bob = Animated.loop(
      Animated.sequence([
        Animated.timing(capyBob, { toValue: 1, duration: 850, useNativeDriver }),
        Animated.timing(capyBob, { toValue: 0, duration: 850, useNativeDriver }),
      ]),
    );
    bob.start();
    return () => bob.stop();
  }, [capyBob]);

  const startShow = () => {
    if (hasAdmission) {
      playSoundEffect('buy');
      setPhase('show');
    } else {
      playSoundEffect('error');
    }
  };

  // Guests have no seat, so they always take the middle of the middle row.
  const guestViewers: FireworksViewer[] =
    userId === null ? [{ key: 'guest-you', nickname: 'You', seat: 6 }] : [];
  const spectators = spectatorsDrawOrder(
    userId === null ? guestViewers : viewers,
  );

  if (phase === 'splash') {
    return (
      <View style={styles.screen}>
        <View style={styles.splashBackdrop} />
        <Image
          source={require('./assets_new/fireworks/fw_splash.png')}
          style={{
            position: 'absolute',
            left: imageLeft,
            top: imageTop,
            width: imageWidth,
            height: imageHeight,
          }}
          resizeMode="contain"
          accessibilityLabel="Fireworks Night poster: colourful firework bursts over a dark garden hill"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to the menu"
          onPress={() => {
            playSoundEffect('panel_close');
            onClose();
          }}
          style={[styles.closeButton, { top: insets.top + 10, left: insets.left + 12 }]}
        >
          <Image
            source={require('./assets_new/ui/btn_close.png')}
            style={styles.closeIcon}
            resizeMode="contain"
          />
        </Pressable>
        <View style={[styles.splashPanel, { bottom: insets.bottom + 12 }]}>
          <ScrollView
            contentContainerStyle={styles.splashPanelContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.splashPanelRow}>
              <Image
                source={require('./assets_new/fireworks/fw_ticket.png')}
                style={styles.ticketArt}
                resizeMode="contain"
                accessibilityLabel="Fireworks Night ticket"
              />
              <View style={styles.splashPanelCopy}>
                <Text style={styles.splashTitle}>Fireworks Night</Text>
                <Text style={styles.splashSubtitle}>
                  One magical night over the Capybara Garden. Bring a blanket, grab a seat, and
                  look up.
                </Text>
              </View>
            </View>
            <Text style={styles.ticketCount}>
              {userId
                ? mySeats === null
                  ? 'Checking your seats…'
                  : mySeats.length > 0
                    ? `Your seat${mySeats.length > 1 ? 's' : ''}: ${mySeats.join(', ')}`
                    : 'No seats yet'
                : `Your passes: ${eventTickets} · Sign in to pick a seat`}
            </Text>
            {myGifts.length > 0 && (
              <View style={styles.giftBox}>
                <Text style={styles.giftBoxTitle}>Ticket gifts for you</Text>
                {myGifts.map((gift) => (
                  <View key={gift.gift_id} style={styles.giftRow}>
                    <Text style={styles.giftRowText}>
                      {gift.sender_nickname} sent you seat {gift.seat}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Accept seat ${gift.seat} from ${gift.sender_nickname}`}
                      disabled={claimBusy !== null}
                      onPress={() => void acceptGift(gift)}
                      style={[styles.giftAccept, claimBusy !== null && styles.giftAcceptDisabled]}
                    >
                      <Text style={styles.giftAcceptText}>
                        {claimBusy === gift.gift_id ? 'Accepting…' : 'Accept'}
                      </Text>
                    </Pressable>
                  </View>
                ))}
                {!!giftNotice && <Text style={styles.giftNotice}>{giftNotice}</Text>}
              </View>
            )}
            {userId && eventTickets > 0 && (
              <View style={styles.convertBox}>
                <Text style={styles.convertBoxText}>
                  You hold {eventTickets} pass{eventTickets === 1 ? '' : 'es'} bought before seats existed.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setConvertOpen(true)}
                  style={styles.convertButton}
                >
                  <Text style={styles.convertButtonText}>Claim seats for them</Text>
                </Pressable>
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                hasAdmission
                  ? mySeat !== null
                    ? `Watch the show from seat ${mySeat}`
                    : 'Watch the show'
                  : 'You need a ticket first'
              }
              accessibilityState={{ disabled: !hasAdmission }}
              disabled={!hasAdmission}
              onPress={startShow}
              style={[styles.watchButton, !hasAdmission && styles.watchButtonDisabled]}
            >
              <Text
                style={[
                  styles.watchButtonText,
                  !hasAdmission && styles.watchButtonTextDisabled,
                ]}
              >
                {hasAdmission
                  ? mySeat !== null
                    ? `Watch the Show · Seat ${mySeat}`
                    : 'Watch the Show'
                  : 'No ticket yet'}
              </Text>
            </Pressable>
            <Text style={styles.ticketNote}>
              The Frog at the Seed Stall sells seat tickets for 150 coins. Friends can gift you a
              seat too.
            </Text>
            {!hasAdmission && userId && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose your seat for 150 coins"
                onPress={() => setBuyOpen(true)}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Pick Your Seat · 150 coins</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hasAdmission ? 'Back to the menu' : 'Visit the frog to buy a ticket'}
              onPress={hasAdmission ? onClose : onVisitGarden}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>
                {hasAdmission ? 'Back to the Menu' : 'Visit the Frog to Buy a Ticket'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
        {convertOpen && (
          <SeatPickerModal
            mode="convert"
            passCount={eventTickets}
            onClose={() => setConvertOpen(false)}
            onCompleted={() => setSeatRefreshKey((current) => current + 1)}
          />
        )}
        {buyOpen && (
          <SeatPickerModal
            mode="buy"
            onClose={() => setBuyOpen(false)}
            onCompleted={() => setSeatRefreshKey((current) => current + 1)}
          />
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.skyMatte} />
      <View
        style={[
          styles.groundMatte,
          { top: imageTop + imageHeight * 0.63, bottom: 0 },
        ]}
      />
      <Image
        source={require('./assets_new/fireworks/fw_venue.png')}
        style={{
          position: 'absolute',
          left: imageLeft,
          top: imageTop,
          width: imageWidth,
          height: imageHeight,
        }}
        resizeMode="cover"
        accessibilityLabel="Open night venue for the fireworks show: a stage, string lights, and three rows of wooden seats facing the sky"
      />
      {spectators.map((viewer) => {
        const anchor = seatAnchor(viewer.seat);
        if (!anchor) return null;
        const viewerScale = anchor.scale * imageScale;
        const capySize = 96 * viewerScale;
        const centerX = imageLeft + anchor.x * imageScale;
        const isMe = userId !== null && viewer.seat === mySeat;
        return (
          <Animated.View
            key={`${viewer.key}-${viewer.seat}`}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: centerX - capySize / 2,
              top: imageTop + (anchor.y + 28) * imageScale - capySize,
              zIndex: 5 + Math.floor(anchor.scale * 10),
              alignItems: 'center',
              transform: [
                {
                  translateY: capyBob.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -3 * viewerScale],
                  }),
                },
              ],
            }}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.spectatorName,
                { fontSize: Math.max(9, 12 * viewerScale), maxWidth: capySize * 2.2 },
                isMe && styles.spectatorNameMe,
              ]}
            >
              {isMe ? `You · Seat ${viewer.seat}` : `${viewer.nickname} · ${viewer.seat}`}
            </Text>
            <Image
              source={require('./assets/capybara/characters/capybara_sitting.png')}
              style={{ width: capySize, height: capySize }}
              resizeMode="contain"
              accessibilityLabel={
                isMe ? `Your capybara sitting in seat ${viewer.seat}` : `${viewer.nickname} watching from seat ${viewer.seat}`
              }
            />
          </Animated.View>
        );
      })}
      {rockets.map((rocket) => (
        <Rocket key={rocket.id} rocket={rocket} originY={launchOriginY} onApex={handleApex} />
      ))}
      {bursts.map((burst) => (
        <Burst key={burst.id} burst={burst} onDone={handleBurstDone} />
      ))}
      <Animated.View
        pointerEvents="none"
        style={[styles.flash, { opacity: flash }]}
      />
      <View style={styles.showHud} pointerEvents="box-none">
        <View style={[styles.showHudInner, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.showTitle}>Fireworks Night</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Leave the show"
            onPress={() => {
              playSoundEffect('panel_close');
              onClose();
            }}
            style={styles.leaveButton}
          >
            <Text style={styles.leaveButtonText}>Leave</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#0b1437',
  },
  splashBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#0a1230',
  },
  skyMatte: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#101a3d',
  },
  groundMatte: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: '#16361f',
  },
  flash: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#ffffff',
    zIndex: 8,
  },
  closeButton: {
    position: 'absolute',
    zIndex: 10,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: {
    width: 40,
    height: 40,
  },
  splashPanel: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignSelf: 'center',
    maxWidth: 520,
    maxHeight: '46%',
    borderWidth: 4,
    borderColor: '#8b5135',
    borderRadius: 20,
    backgroundColor: '#fff0d6',
    shadowColor: '#1a1030',
    shadowOpacity: 0.45,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
    zIndex: 9,
  },
  splashPanelContent: {
    padding: 14,
    alignItems: 'center',
    gap: 8,
  },
  splashPanelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    alignSelf: 'stretch',
  },
  ticketArt: {
    width: 108,
    height: 54,
  },
  splashPanelCopy: {
    flex: 1,
  },
  splashTitle: {
    color: '#573722',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  splashSubtitle: {
    marginTop: 2,
    color: '#63452f',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  ticketCount: {
    color: '#8b5135',
    fontSize: 13,
    fontWeight: '800',
    alignSelf: 'flex-start',
  },
  giftBox: {
    alignSelf: 'stretch',
    borderWidth: 2,
    borderColor: '#c29a69',
    borderRadius: 12,
    backgroundColor: '#fdf6e3',
    padding: 8,
    gap: 6,
  },
  giftBoxTitle: {
    color: '#8b5135',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  giftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  giftRowText: {
    flex: 1,
    color: '#573722',
    fontSize: 13,
    fontWeight: '700',
  },
  giftAccept: {
    paddingHorizontal: 14,
    minHeight: 34,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#527c37',
    backgroundColor: '#8ecf66',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftAcceptDisabled: {
    opacity: 0.6,
  },
  giftAcceptText: {
    color: '#304720',
    fontSize: 12,
    fontWeight: '900',
  },
  giftNotice: {
    color: '#527c37',
    fontSize: 12,
    fontWeight: '800',
  },
  convertBox: {
    alignSelf: 'stretch',
    borderWidth: 2,
    borderColor: '#ffd24a',
    borderRadius: 12,
    backgroundColor: '#fff7d6',
    padding: 8,
    gap: 6,
  },
  convertBoxText: {
    color: '#63452f',
    fontSize: 12,
    fontWeight: '700',
  },
  convertButton: {
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#8a6d1a',
    backgroundColor: '#ffd24a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  convertButtonText: {
    color: '#4a3a00',
    fontSize: 13,
    fontWeight: '900',
  },
  spectatorName: {
    color: '#fff6e4',
    fontWeight: '800',
    textShadowColor: '#101a3d',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
    marginBottom: 1,
  },
  spectatorNameMe: {
    color: '#ffd24a',
  },
  watchButton: {
    alignSelf: 'stretch',
    minHeight: 52,
    borderWidth: 3,
    borderColor: '#527c37',
    borderRadius: 16,
    backgroundColor: '#8ecf66',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  watchButtonDisabled: {
    backgroundColor: '#c9c2b2',
    borderColor: '#8f887a',
  },
  watchButtonText: {
    color: '#304720',
    fontSize: 18,
    fontWeight: '900',
  },
  watchButtonTextDisabled: {
    color: '#6f6a5e',
  },
  ticketNote: {
    color: '#8b5135',
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    fontWeight: '600',
  },
  primaryButton: {
    alignSelf: 'stretch',
    minHeight: 48,
    borderWidth: 3,
    borderColor: '#527c37',
    borderRadius: 14,
    backgroundColor: '#8ecf66',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryButtonText: {
    color: '#304720',
    fontSize: 16,
    fontWeight: '900',
  },
  secondaryButton: {
    minHeight: 40,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#c29a69',
    backgroundColor: '#f4e6c8',
  },
  secondaryButtonText: {
    color: '#573722',
    fontSize: 15,
    fontWeight: '800',
  },
  showHud: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 9,
  },
  showHudInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  showTitle: {
    color: '#fff6e4',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1.5,
    textShadowColor: '#1a1030',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  leaveButton: {
    paddingHorizontal: 18,
    minHeight: 38,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#fff6e4',
    backgroundColor: 'rgba(11, 20, 55, 0.55)',
  },
  leaveButtonText: {
    color: '#fff6e4',
    fontSize: 15,
    fontWeight: '800',
  },
});
