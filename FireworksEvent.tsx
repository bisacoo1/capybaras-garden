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
import { WARDROBE_SLOTS, type EquippedOutfits } from './wardrobe';
import { WARDROBE_BODY_ASSETS, WARDROBE_ITEM_ASSETS } from './wardrobeAssets';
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
const ROCKET_MIN_MS = 900;
const ROCKET_MAX_MS = 1150;
// Each shell pairs a body color with a lighter accent for the delayed inner
// burst, crackles and crossette children, the way a real break splits into a
// second, paler spread.
const SHELL_PALETTES = [
  { color: '#ffd24a', accent: '#fff6c9' },
  { color: '#ff7eb6', accent: '#ffd1e8' },
  { color: '#7ec8ff', accent: '#e0f4ff' },
  { color: '#8ef0a0', accent: '#e9ffe9' },
  { color: '#ff6b6b', accent: '#ffd9d0' },
  { color: '#c084fc', accent: '#ecd9ff' },
  { color: '#ffa94d', accent: '#ffe7c4' },
  { color: '#ff8ae2', accent: '#ffe0f6' },
] as const;
const WILLOW_PALETTE = { color: '#ffd964', accent: '#fff3b0' } as const;
const GOLD_PALETTE = { color: '#ffcf3f', accent: '#ffffff' } as const;

type BurstKind = 'peony' | 'ring' | 'willow' | 'crossette' | 'gold';

type BurstKindConfig = {
  // Spark count and how far they reach, as a fraction of the burst box.
  sparks: number;
  radius: number;
  // Angle jitter (radians) around each evenly spaced ray; zero = perfect ring.
  spread: number;
  // Added droop (px) applied to the falling end of the arc.
  droop: number;
  sparkMs: [number, number];
  sparkSize: number;
  // Late, quick pops near the edge of the break.
  crackle: number;
  glowMs: number;
  flash: number;
  crossette: boolean;
};

const BURST_KINDS: Record<BurstKind, BurstKindConfig> = {
  // Fiery spherical burst: dense sparks, slight jitter, bright crackles.
  peony: { sparks: 16, radius: 1.0, spread: 0.2, droop: 34, sparkMs: [720, 1060], sparkSize: 15, crackle: 7, glowMs: 1100, flash: 0.34, crossette: false },
  // Perfectly even ring, uniform speed, zero spread — the classic crowd-pleaser.
  ring: { sparks: 22, radius: 1.18, spread: 0, droop: 10, sparkMs: [680, 760], sparkSize: 13, crackle: 0, glowMs: 950, flash: 0.3, crossette: false },
  // Drooping amber willow: slow, sparse sparks that fall long and fade late.
  willow: { sparks: 12, radius: 0.82, spread: 0.4, droop: 96, sparkMs: [1250, 1750], sparkSize: 11, crackle: 4, glowMs: 1650, flash: 0.42, crossette: false },
  // Breaks mid-flight into smaller paler stars.
  crossette: { sparks: 14, radius: 1.0, spread: 0.3, droop: 26, sparkMs: [520, 620], sparkSize: 14, crackle: 0, glowMs: 800, flash: 0.34, crossette: true },
  // White-gold dahlia with a hot flash and heavy crackle.
  gold: { sparks: 18, radius: 1.28, spread: 0.16, droop: 22, sparkMs: [820, 1160], sparkSize: 15, crackle: 9, glowMs: 1250, flash: 0.48, crossette: false },
};

const BURST_KIND_BAG: BurstKind[] = [
  'peony', 'peony', 'peony', 'peony', 'peony',
  'ring', 'ring', 'ring', 'ring',
  'willow', 'willow', 'willow', 'willow',
  'crossette', 'crossette', 'crossette',
  'gold', 'gold', 'gold', 'gold',
];

// Deterministic per-burst randomness: pure for the React compiler, stable
// across re-renders, and still varied shot to shot.
const seededUnit = (seed: number) => {
  let t = seed + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const useNativeDriver = Platform.OS !== 'web';

type RocketSpec = {
  id: number;
  x: number;
  apexY: number;
  color: string;
  accent: string;
  kind: BurstKind;
  size: number;
  ms: number;
  drift: number;
};

type BurstSpec = {
  id: number;
  x: number;
  y: number;
  color: string;
  accent: string;
  kind: BurstKind;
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
  const trailFade = useMemo(() => new Animated.Value(1), []);

  useEffect(() => {
    const flight = Animated.timing(progress, {
      toValue: 1,
      duration: rocket.ms,
      easing: Easing.out(Easing.quad),
      useNativeDriver,
    });
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: 150,
      delay: rocket.ms - 130,
      useNativeDriver,
    });
    const trail = Animated.timing(trailFade, {
      toValue: 0,
      duration: 130,
      delay: rocket.ms - 150,
      useNativeDriver,
    });
    const flicker = Animated.loop(
      Animated.sequence([
        Animated.timing(flame, { toValue: 0.6, duration: 90, useNativeDriver }),
        Animated.timing(flame, { toValue: 1, duration: 90, useNativeDriver }),
      ]),
    );
    flicker.start();
    const animation = Animated.parallel([flight, fade, trail]);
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
  const trailHeight = 130 * rocket.size;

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
          {
            translateX: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [0, rocket.drift],
            }),
          },
        ],
      }}
    >
      {/* Smoke and spark trail streaming behind the shell. */}
      <Animated.Image
        source={require('./assets_new/fireworks/fw_trail.png')}
        style={{
          position: 'absolute',
          left: rocketWidth / 2 - rocketWidth * 0.55,
          top: rocketHeight,
          width: rocketWidth * 1.1,
          height: trailHeight,
          opacity: trailFade.interpolate({ inputRange: [0, 1], outputRange: [0, 0.75] }),
          tintColor: '#ffd9a0',
        }}
        accessibilityElementsHidden
      />
      {/* Hot head glow. */}
      <Image
        source={require('./assets_new/fireworks/fw_glow.png')}
        style={{
          position: 'absolute',
          left: rocketWidth / 2 - rocketHeight * 0.17,
          top: rocketHeight * 0.08,
          width: rocketHeight * 0.34,
          height: rocketHeight * 0.34,
          opacity: 0.85,
          tintColor: rocket.color,
        }}
        accessibilityElementsHidden
      />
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
  const config = BURST_KINDS[burst.kind];

  const flash = useMemo(() => new Animated.Value(1), []);
  const flashScale = useMemo(() => new Animated.Value(0.12), []);
  const glowScale = useMemo(() => new Animated.Value(0.25), []);
  const glowOpacity = useMemo(() => new Animated.Value(0.85), []);
  const coreScale = useMemo(() => new Animated.Value(0.18), []);
  const coreOpacity = useMemo(() => new Animated.Value(1), []);
  const innerScale = useMemo(() => new Animated.Value(0.12), []);
  const innerOpacity = useMemo(() => new Animated.Value(0), []);
  const sparks = useMemo(
    () => Array.from({ length: config.sparks }, () => new Animated.Value(0)),
    [config.sparks],
  );
  const crackles = useMemo(
    () => Array.from({ length: config.crackle }, () => new Animated.Value(0)),
    [config.crackle],
  );
  const crossettes = useMemo(
    () => (config.crossette ? Array.from({ length: 10 }, () => new Animated.Value(0)) : []),
    [config.crossette],
  );
  const rays = useMemo(
    () =>
      Array.from({ length: config.sparks }, (_, index) => ({
        angle:
          (index / config.sparks) * Math.PI * 2 +
          (seededUnit(burst.id * 57 + index * 29) - 0.5) * 2 * config.spread +
          (burst.id % 7) * 0.11,
        distance: 0.68 + seededUnit(burst.id * 97 + index * 13) * 0.4,
      })),
    [burst.id, config.sparks, config.spread],
  );
  const sparkDurations = useMemo(
    () =>
      Array.from(
        { length: config.sparks },
        (_, index) =>
          config.sparkMs[0] + seededUnit(burst.id * 131 + index * 17) * (config.sparkMs[1] - config.sparkMs[0]),
      ),
    [burst.id, config.sparkMs, config.sparks],
  );
  const crackleRays = useMemo(
    () =>
      Array.from({ length: config.crackle }, (_, index) => ({
        angle: seededUnit(burst.id * 181 + index * 41) * Math.PI * 2,
        distance: 0.35 + seededUnit(burst.id * 193 + index * 37) * 0.6,
        delay: 400 + seededUnit(burst.id * 199 + index * 43) * 340,
      })),
    [burst.id, config.crackle],
  );
  const crossetteRays = useMemo(
    () =>
      config.crossette
        ? rays.slice(0, 10).map((ray, index) => ({
            angle: ray.angle + (seededUnit(burst.id * 211 + index * 23) - 0.5) * 0.22,
            distance: ray.distance * 0.72,
          }))
        : [],
    [rays, burst.id, config.crossette],
  );

  useEffect(() => {
    const animations = [
      // White-hot center flashes first, then gives way to color.
      Animated.timing(flashScale, {
        toValue: 0.62,
        duration: 230,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(flash, {
        toValue: 0,
        duration: 280,
        delay: 110,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }),
      // The paler inner double-break, a beat after the shell cracks.
      Animated.timing(innerScale, {
        toValue: 0.68,
        duration: 340,
        delay: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.sequence([
        Animated.delay(200),
        Animated.timing(innerOpacity, { toValue: 0.95, duration: 90, useNativeDriver }),
        Animated.timing(innerOpacity, { toValue: 0, duration: 430, delay: 70, useNativeDriver }),
      ]),
      // The colored break body blooms, then dims.
      Animated.timing(coreScale, {
        toValue: 1,
        duration: 430,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(coreOpacity, {
        toValue: 0,
        duration: Math.max(420, config.glowMs * 0.5),
        delay: Math.round(config.glowMs * 0.32),
        useNativeDriver,
      }),
      // A wide colored afterglow lingers longest (willows slowest of all).
      Animated.timing(glowScale, {
        toValue: 1.34,
        duration: config.glowMs,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }),
      Animated.timing(glowOpacity, {
        toValue: 0,
        duration: config.glowMs,
        delay: 150,
        useNativeDriver,
      }),
      // Sparks arc outward with a drooping tail.
      ...sparks.map((spark, index) =>
        Animated.timing(spark, {
          toValue: 1,
          duration: sparkDurations[index],
          delay: 110,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        }),
      ),
      // Crackles pop late, near the rim of the break.
      ...crackles.map((crackle, index) =>
        Animated.timing(crackle, {
          toValue: 1,
          duration: 320,
          delay: crackleRays[index].delay,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        }),
      ),
      // Crossette children bloom mid-flight.
      ...crossettes.map((value) =>
        Animated.timing(value, {
          toValue: 1,
          duration: 360,
          delay: 330,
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

  const burstSize = 250 * burst.size;
  const center = burstSize / 2;
  const reach = center * config.radius;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: burst.x - center,
        top: burst.y - center,
        width: burstSize,
        height: burstSize,
        zIndex: 7,
      }}
    >
      {/* Wide lingering afterglow. */}
      <Animated.Image
        source={require('./assets_new/fireworks/fw_glow.png')}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: burstSize,
          height: burstSize,
          tintColor: burst.color,
          opacity: glowOpacity,
          transform: [{ scale: glowScale }],
        }}
        resizeMode="contain"
      />
      {/* White-hot center flash. */}
      <Animated.Image
        source={require('./assets_new/fireworks/fw_glow.png')}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: burstSize,
          height: burstSize,
          tintColor: '#ffffff',
          opacity: flash,
          transform: [{ scale: flashScale }],
        }}
        resizeMode="contain"
      />
      {/* The break body. */}
      <Animated.Image
        source={require('./assets_new/fireworks/fw_burst.png')}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: burstSize,
          height: burstSize,
          tintColor: burst.color,
          opacity: coreOpacity,
          transform: [{ scale: coreScale }],
        }}
        resizeMode="contain"
      />
      {/* Paler inner double-break. */}
      <Animated.Image
        source={require('./assets_new/fireworks/fw_burst.png')}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: burstSize,
          height: burstSize,
          tintColor: burst.accent,
          opacity: innerOpacity,
          transform: [{ scale: innerScale }],
        }}
        resizeMode="contain"
      />
      {rays.map((ray, index) => {
        const spark = sparks[index];
        const distance = reach * ray.distance;
        const dx = Math.cos(ray.angle) * distance;
        const dy = Math.sin(ray.angle) * distance + config.droop;
        return (
          <Animated.Image
            key={`spark-${index}`}
            source={require('./assets_new/fireworks/fw_spark.png')}
            style={{
              position: 'absolute',
              left: center - config.sparkSize / 2,
              top: center - config.sparkSize / 2,
              width: config.sparkSize,
              height: config.sparkSize,
              tintColor: index % 4 === 3 ? burst.accent : burst.color,
              opacity: spark.interpolate({
                inputRange: [0, 0.1, 1],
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
      {crackleRays.map((ray, index) => {
        const distance = reach * ray.distance;
        const px = center + Math.cos(ray.angle) * distance;
        const py = center + Math.sin(ray.angle) * distance;
        const value = crackles[index];
        return (
          <Animated.Image
            key={`crackle-${index}`}
            source={require('./assets_new/fireworks/fw_spark.png')}
            style={{
              position: 'absolute',
              left: px - 4.5,
              top: py - 4.5,
              width: 9,
              height: 9,
              tintColor: '#ffffff',
              opacity: value.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 0] }),
            }}
            resizeMode="contain"
          />
        );
      })}
      {crossetteRays.map((ray, index) => {
        const distance = reach * ray.distance;
        const px = center + Math.cos(ray.angle) * distance;
        const py = center + Math.sin(ray.angle) * distance;
        const value = crossettes[index];
        if (!value) return null;
        return (
          <Animated.Image
            key={`crossette-${index}`}
            source={require('./assets_new/fireworks/fw_spark.png')}
            style={{
              position: 'absolute',
              left: px - 9,
              top: py - 9,
              width: 18,
              height: 18,
              tintColor: burst.accent,
              opacity: value.interpolate({ inputRange: [0, 0.18, 0.62, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { scale: value.interpolate({ inputRange: [0, 0.32, 1], outputRange: [0.2, 1.6, 1.1] }) },
              ],
            }}
            resizeMode="contain"
          />
        );
      })}
    </View>
  );
}


// Spectators watch the show from the far side, like a real crowd: backs to
// the camera, faces to the stage. The wardrobe back pose is compact and
// shares the sitting pose's canvas metrics, so seat anchors hold; outfit
// layers line up because every item ships a matching back_1 layer.
function SittingCapybara({
  size,
  outfits,
  accessibilityLabel,
}: {
  size: number;
  outfits: EquippedOutfits | null;
  accessibilityLabel: string;
}) {
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={{ width: size, height: size }}>
      <Image
        source={WARDROBE_BODY_ASSETS.back_1}
        style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}
        resizeMode="contain"
        accessibilityElementsHidden
      />
      {WARDROBE_SLOTS.map((slot) => {
        const id = outfits?.[slot];
        if (!id) return null;
        const source = WARDROBE_ITEM_ASSETS[id]?.back_1;
        return source === undefined ? null : (
          <Image
            key={`${slot}-${id}`}
            source={source}
            style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}
            resizeMode="contain"
            accessibilityElementsHidden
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
  const equippedOutfits = useGameStore((state) => state.equippedOutfits);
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
    const kind = BURST_KIND_BAG[Math.floor(Math.random() * BURST_KIND_BAG.length)];
    const palette =
      kind === 'willow'
        ? WILLOW_PALETTE
        : kind === 'gold'
          ? GOLD_PALETTE
          : SHELL_PALETTES[Math.floor(Math.random() * SHELL_PALETTES.length)];
    const rocket: RocketSpec = {
      id,
      x: imageLeft + (0.5 + (Math.random() - 0.5) * 0.26) * imageWidth,
      apexY:
        imageTop +
        (ROCKET_MIN_APEX + Math.random() * (ROCKET_MAX_APEX - ROCKET_MIN_APEX)) * imageHeight,
      color: palette.color,
      accent: palette.accent,
      kind,
      size: 0.8 + Math.random() * 0.4,
      ms: ROCKET_MIN_MS + Math.random() * (ROCKET_MAX_MS - ROCKET_MIN_MS),
      drift: (Math.random() - 0.5) * 46,
    };
    setRockets((current) => (current.length >= 6 ? current : [...current, rocket]));
  }, [imageHeight, imageLeft, imageTop, imageWidth]);

  const handleApex = useCallback(
    (rocket: RocketSpec) => {
      setRockets((current) => current.filter((entry) => entry.id !== rocket.id));
      setBursts((current) => [
        ...current.slice(-5),
        {
          id: rocket.id,
          x: rocket.x + rocket.drift,
          y: rocket.apexY,
          color: rocket.color,
          accent: rocket.accent,
          kind: rocket.kind,
          size: 0.85 + Math.random() * 0.5,
        },
      ]);
      flash.setValue(BURST_KINDS[rocket.kind].flash);
      Animated.timing(flash, {
        toValue: 0,
        duration: 380,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }).start();
      playSoundEffect('firework_boom');
    },
    [flash],
  );

  const handleBurstDone = useCallback((id: number) => {
    setBursts((current) => current.filter((entry) => entry.id !== id));
  }, []);

  // Irregular barrage cadence: a shell every ~0.4–1.1s, with occasional rapid
  // follow-ups so breaks overlap in the sky like the real thing.
  useEffect(() => {
    if (phase !== 'show') return undefined;
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const tick = () => {
      if (cancelled) return;
      spawnRocket();
      const roll = Math.random();
      if (roll > 0.72) {
        timers.push(setTimeout(spawnRocket, 140 + Math.random() * 160));
      }
      if (roll > 0.94) {
        timers.push(setTimeout(spawnRocket, 300 + Math.random() * 140));
        timers.push(setTimeout(spawnRocket, 440 + Math.random() * 160));
      }
      timers.push(setTimeout(tick, 400 + Math.random() * 720));
    };
    timers.push(setTimeout(tick, 250));
    return () => {
      cancelled = true;
      timers.forEach((timer) => clearTimeout(timer));
    };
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
      outfits: equippedOutfits,
      onSync: (next) => setViewers(next),
    });
    return () => {
      unsubscribe();
    };
  }, [phase, userId, mySeat, myNickname, equippedOutfits]);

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
    if (userId === null) {
      // A guest pass admits to a single show, so spend it on entry; otherwise one pass
      // would grant unlimited shows.
      if (!useGameStore.getState().consumeEventTicket()) {
        playSoundEffect('error');
        return;
      }
    } else if (!hasAdmission) {
      playSoundEffect('error');
      return;
    }
    playSoundEffect('buy');
    setPhase('show');
  };

  // Guests have no seat, so they always take the middle of the middle row.
  const guestViewers: FireworksViewer[] =
    userId === null ? [{ key: 'guest-you', nickname: 'You', seat: 6, outfits: equippedOutfits }] : [];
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
          accessibilityLabel="Back to the garden"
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
              accessibilityLabel={hasAdmission ? 'Back to the garden' : 'Visit the frog to buy a ticket'}
              onPress={hasAdmission ? onClose : onVisitGarden}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>
                {hasAdmission ? 'Back to the Garden' : 'Visit the Frog to Buy a Ticket'}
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
            <SittingCapybara
              size={capySize}
              outfits={viewer.outfits}
              accessibilityLabel={
                isMe ? `Your capybara facing the fireworks from seat ${viewer.seat}` : `${viewer.nickname} facing the fireworks from seat ${viewer.seat}`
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
