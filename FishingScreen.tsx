import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useGameStore } from './gameStore';
import HeroCharacter from './HeroCharacter';
import { getHeroFrame } from './heroRules';
import { Canvas } from '@shopify/react-native-skia';
import { playSoundEffect } from './soundEffects';
import { WARDROBE_SLOTS } from './wardrobe';
import { WARDROBE_ITEM_ASSETS } from './wardrobeAssets';
import { GIRL_WARDROBE_SLOTS } from './girlWardrobe';
import { GIRL_WARDROBE_ITEM_ASSETS } from './girlWardrobeAssets';
import {
  FISHING_CATCHES,
  FISHING_RODS,
  FISHING_ROD_ORDER,
  FISHING_SPECIES_ORDER,
  advanceFishingMarker,
  getFishingCastsRemaining,
  getFishingInventoryCounts,
  getFishingReelDifficulty,
  getFishingStruggle,
  getRandomFishingReelZoneStart,
  isFishingMarkerInZone,
  type FishingCatchId,
  type FishingPendingCatch,
  type FishingRodId,
  type FishingSpeciesId,
  type FishingStruggle,
} from './fishingRules';
import {
  FISHING_EFFECT_ASSETS,
  FISHING_FISH_ASSETS,
  FISHING_ROD_ASSETS,
  FISHING_ROD_ICON_ASSETS,
  FISHING_SCENE_ASSETS,
  FISHING_SILHOUETTE_ASSETS,
  FISHING_UI_ASSETS,
} from './fishingAssets';
import {
  Animator,
  ParticleSystem,
  TimerQueue,
  World,
  TRANSFORM,
  VELOCITY,
  type Particle,
  type Vec2,
} from './engine/index.ts';
import { useGameLoop } from './engine/useGameLoop.ts';

const DESIGN_W = 2304;
const DESIGN_H = 1296;

type Phase =
  | 'idle'
  | 'casting1'
  | 'casting2'
  | 'waiting'
  | 'bite'
  | 'struggling'
  | 'reeling'
  | 'caught'
  | 'escaped';

type RodPose = 'rod_cast_1' | 'rod_cast_2' | 'rod_idle' | 'rod_bite' | 'rod_reel';

const CAPY_X = 1500;
// The pond background's grassy bank ends at the shoreline around y=512.
// The capybara sprite's feet sit at 360/384 of its canvas, so this puts the
// feet on the grass at the water's edge instead of standing in the water.
const CAPY_Y = 160;
const CAPY_SIZE = 380;
const BOBBER_X = 1185;
const BOBBER_Y = 525;
const REEL_BAR_X = 620;
const REEL_BAR_W = 1060;
const REEL_BAR_Y = 1140;

const SHADOWS = [
  { y: 920, speed: 42, offset: 0.1 },
  { y: 1000, speed: 30, offset: 0.45 },
  { y: 1080, speed: 54, offset: 0.8 },
];

const SHADOW_SPAN = 1300;
const SHADOW_MIN_X = 150;

const WATER_DROPLET_COLORS = ['#bfe9ff', '#ffffff', '#7fd4ff', '#2e9cca'] as const;
const GOLDEN_DROPLET_COLORS = ['#ffd54a', '#ffe9a8', '#ffffff', '#ffb74d'] as const;

// Engine-driven runtime for the pond scene: drifting fish shadows, the
// bobber ripple cycle, splash droplets and every delayed sequence (cast
// poses, bite window, messages) live here and advance on the fixed-step
// loop. Gameplay decisions (what was caught, difficulty, rewards) stay in
// fishingRules.ts / gameStore — the simulation only moves pixels.
// Positions are in 2304×1296 design coordinates, same as the layout below.
type FishingSimSnapshot = {
  rippleFrame: number;
  shadows: readonly Vec2[];
  particles: readonly Particle[];
};

type FishingSimulation = {
  timers: TimerQueue;
  particles: ParticleSystem;
  /**
   * Advance one fixed step. `shadowsActive` (true only while waiting for a
   * bite) gates the drifting shadows and ripple, matching the old behavior
   * where their clock stopped outside the waiting/bite phases.
   */
  update: (dt: number, shadowsActive: boolean) => void;
  burstAtBobber: (options?: { count?: number; colors?: readonly string[] }) => void;
  snapshot: () => FishingSimSnapshot;
};

const createFishingSimulation = (): FishingSimulation => {
  const world = new World();
  const timers = new TimerQueue();
  const particles = new ParticleSystem({ seed: 11 });
  // Old timing: ripple frame switches every 12 ticks of a 50ms tick
  // (0.6s per frame). Preserved exactly as an Animator clip.
  const ripple = new Animator({
    clips: [{ id: 'ripple', frames: 3, fps: 5 / 3, loop: 'loop' }],
    initialClip: 'ripple',
  });

  const shadowIds = SHADOWS.map((shadow) => {
    const startX = SHADOW_MIN_X + (shadow.offset * SHADOW_SPAN) % SHADOW_SPAN;
    return world.spawn({
      [TRANSFORM]: { x: startX, y: shadow.y },
      [VELOCITY]: { x: shadow.speed, y: 0 },
    });
  });

  let shadowsActive = false;

  const simulation: FishingSimulation = {
    timers,
    particles,
    update: (dt, active) => {
      shadowsActive = active;
      world.update(dt);
    },
    burstAtBobber: (options) => {
      particles.burst(
        { x: BOBBER_X, y: BOBBER_Y + 40 },
        {
          count: options?.count ?? 14,
          speed: [140, 420],
          life: [0.35, 0.75],
          size: [5, 11],
          colors: options?.colors ?? WATER_DROPLET_COLORS,
          gravity: 1150,
          drag: 0.5,
        },
      );
    },
    snapshot: () => ({
      rippleFrame: ripple.frame,
      shadows: shadowIds.map((id) => {
        const transform = world.requireComponent<Vec2>(id, TRANSFORM);
        return { x: transform.x, y: transform.y };
      }),
      particles: [...particles.particles],
    }),
  };

  world.addSystem((w, dt) => {
    if (shadowsActive) {
      for (const id of shadowIds) {
        const transform = w.requireComponent<Vec2>(id, TRANSFORM);
        const velocity = w.requireComponent<Vec2>(id, VELOCITY);
        transform.x += velocity.x * dt;
        if (transform.x >= SHADOW_MIN_X + SHADOW_SPAN) transform.x -= SHADOW_SPAN;
      }
      ripple.update(dt);
    }
    particles.update(dt);
    timers.update(dt);
  });

  return simulation;
};

export default function FishingScreen({ onExit }: { onExit: () => void }) {
  const { width, height } = useWindowDimensions();
  const fishing = useGameStore((state) => state.fishing);
  const coins = useGameStore((state) => state.coins);
  const selectedCapybara = useGameStore((state) => state.selectedCapybara);
  const selectedHero = useGameStore((state) => state.selectedHero);
  const equippedOutfits = useGameStore((state) => state.equippedOutfits);
  const girlEquippedOutfits = useGameStore((state) => state.girlEquippedOutfits);
  const startFishingCast = useGameStore((state) => state.startFishingCast);
  const completeFishingCatch = useGameStore((state) => state.completeFishingCatch);
  const buyFishingRod = useGameStore((state) => state.buyFishingRod);
  const equipFishingRod = useGameStore((state) => state.equipFishingRod);

  const boxW = Math.min(width, (height * DESIGN_W) / DESIGN_H);
  const boxH = (boxW * DESIGN_H) / DESIGN_W;
  const s = boxW / DESIGN_W;
  const X = (value: number) => value * s;

  const [phase, setPhase] = useState<Phase>('idle');
  const [rodPose, setRodPose] = useState<RodPose | null>(null);
  const [pending, setPending] = useState<FishingPendingCatch | null>(null);
  const [caughtRecord, setCaughtRecord] = useState<FishingPendingCatch | null>(null);
  const [modal, setModal] = useState<'album' | 'upgrade' | null>(null);
  const [zoneStart, setZoneStart] = useState(0.4);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [struggle, setStruggle] = useState<FishingStruggle | null>(null);
  const [struggleTaps, setStruggleTaps] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  // Engine simulation (shadows, ripple, droplets, delayed sequences). The
  // per-frame snapshot publishes exactly what the render reads each tick:
  // reel marker position and the struggle countdown fraction, alongside the
  // ambient animation state.
  const sim = useMemo(() => createFishingSimulation(), []);
  const [simFrame, setSimFrame] = useState(() => ({
    ...sim.snapshot(),
    marker: 0.15,
    struggleTimeLeft: 1,
  }));

  const phaseRef = useRef<Phase>('idle');
  const pendingRef = useRef<FishingPendingCatch | null>(null);
  const rodRef = useRef<FishingRodId>(fishing.equippedRod);
  const markerRef = useRef({ position: 0.15, direction: 1 as 1 | -1 });
  const zoneRef = useRef({ start: 0.4, fraction: 0.3 });
  const hitsRef = useRef(0);
  const missesRef = useRef(0);
  const struggleTapsRef = useRef(0);
  const struggleRemainingRef = useRef(0);
  const struggleDurationRef = useRef(0);
  const struggleFlashTimerRef = useRef<number | null>(null);
  const messageTimerRef = useRef<number | null>(null);
  const reelFlashTimerRef = useRef<number | null>(null);

  const setPhaseBoth = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  // Delayed sequences run on the engine timer queue (loop time) instead of
  // setTimeout: same delays, but they pause with the game and are dropped
  // together on unmount. Returns a handle so callers can cancel (messages,
  // rod-pose flashes).
  const later = useCallback(
    (fn: () => void, ms: number) => sim.timers.after(ms / 1000, fn),
    [sim],
  );

  const showMessage = useCallback(
    (text: string) => {
      setMessage(text);
      if (messageTimerRef.current !== null) sim.timers.cancel(messageTimerRef.current);
      messageTimerRef.current = later(() => setMessage(null), 2400);
    },
    [later, sim],
  );

  useEffect(
    () => () => {
      sim.timers.clear();
    },
    [sim],
  );

  // Keep the displayed rod in step if the equipped rod changes while this
  // screen is mounted (e.g. a cloud save installs a newer equipped rod).
  useEffect(() => {
    rodRef.current = fishing.equippedRod;
  }, [fishing.equippedRod]);

  const resetToIdle = useCallback(() => {
    pendingRef.current = null;
    setPending(null);
    setRodPose(null);
    setCaughtRecord(null);
    setStruggle(null);
    struggleTapsRef.current = 0;
    setStruggleTaps(0);
    struggleRemainingRef.current = 0;
    struggleDurationRef.current = 0;
    setPhaseBoth('idle');
  }, [setPhaseBoth]);

  const escapeCatch = useCallback(() => {
    playSoundEffect('fishing_escape');
    setPhaseBoth('escaped');
    later(() => {
      if (phaseRef.current === 'escaped') resetToIdle();
    }, 1300);
  }, [later, resetToIdle, setPhaseBoth]);

  const finishCatch = useCallback(() => {
    const current = pendingRef.current;
    if (!current) return;
    completeFishingCatch(current);
    setCaughtRecord(current);
    setRodPose('rod_reel');
    setPhaseBoth('caught');
    const definition = FISHING_CATCHES[current.id];
    const rare = definition.stars >= 4 || current.id === 'treasure_chest';
    playSoundEffect(rare ? 'fishing_rare_catch' : 'fishing_catch');
    playSoundEffect('fishing_splash');
    sim.burstAtBobber({
      count: rare ? 26 : 18,
      colors: rare ? GOLDEN_DROPLET_COLORS : WATER_DROPLET_COLORS,
    });
  }, [completeFishingCatch, setPhaseBoth, sim]);

  const startReeling = useCallback(() => {
    const current = pendingRef.current;
    if (!current) return;
    const difficulty = getFishingReelDifficulty(current.id);
    zoneRef.current = {
      start: getRandomFishingReelZoneStart(difficulty.zoneFraction),
      fraction: difficulty.zoneFraction,
    };
    markerRef.current = { position: 0.08, direction: 1 };
    hitsRef.current = 0;
    missesRef.current = 0;
    setZoneStart(zoneRef.current.start);
    setHits(0);
    setMisses(0);
    setRodPose('rod_idle');
    setPhaseBoth('reeling');
  }, [setPhaseBoth]);

  // Heavy fish first fight the tap struggle; light fish go straight to reeling.
  const beginStruggleOrReel = useCallback(() => {
    const current = pendingRef.current;
    const struggleConfig = current ? getFishingStruggle(current) : null;
    if (!struggleConfig) {
      startReeling();
      return;
    }
    struggleTapsRef.current = 0;
    struggleDurationRef.current = struggleConfig.timeLimitMs / 1000;
    struggleRemainingRef.current = struggleDurationRef.current;
    setStruggle(struggleConfig);
    setStruggleTaps(0);
    setRodPose('rod_bite');
    setPhaseBoth('struggling');
    playSoundEffect('fishing_splash');
  }, [setPhaseBoth, startReeling]);

  const handleStruggleTap = useCallback(() => {
    if (phaseRef.current !== 'struggling' || !struggle) return;
    struggleTapsRef.current += 1;
    setStruggleTaps(struggleTapsRef.current);
    playSoundEffect('fishing_splash');
    sim.burstAtBobber({ count: 6 });
    setRodPose('rod_reel');
    if (struggleFlashTimerRef.current !== null)
      sim.timers.cancel(struggleFlashTimerRef.current);
    struggleFlashTimerRef.current = later(() => {
      if (phaseRef.current === 'struggling') setRodPose('rod_bite');
    }, 260);
    if (struggleTapsRef.current >= struggle.requiredTaps) {
      setStruggle(null);
      playSoundEffect('fishing_reel');
      startReeling();
    }
  }, [later, sim, startReeling, struggle]);

  // One fixed-step engine loop drives everything that used to be separate
  // intervals: the reel marker sweep, the struggle countdown/fish shadows
  // (inside the simulation), and every delayed sequence on the timer queue.
  // Marker speed and struggle limits still come from fishingRules — only
  // the clock changed, so 60Hz and 120Hz screens now play identically.
  useGameLoop({
    onUpdate: (dt) => {
      // Marker sweep while reeling (fixed dt replaces the 16ms interval).
      if (phaseRef.current === 'reeling') {
        const current = pendingRef.current;
        if (current) {
          const difficulty = getFishingReelDifficulty(current.id);
          markerRef.current = advanceFishingMarker(
            markerRef.current.position,
            markerRef.current.direction,
            dt,
            difficulty.markerSpeedPerSecond,
          );
        }
      }
      // Struggle countdown: run out of time and the heavy fish slips away.
      if (phaseRef.current === 'struggling') {
        struggleRemainingRef.current -= dt;
        if (struggleRemainingRef.current <= 0) escapeCatch();
      }
      sim.update(dt, phaseRef.current === 'waiting' || phaseRef.current === 'bite');
    },
    onRender: () => {
      const currentPhase = phaseRef.current;
      const animating =
        currentPhase === 'waiting' ||
        currentPhase === 'bite' ||
        currentPhase === 'casting2' ||
        currentPhase === 'struggling' ||
        currentPhase === 'reeling' ||
        sim.particles.count > 0;
      if (!animating) return;
      setSimFrame({
        ...sim.snapshot(),
        marker: markerRef.current.position,
        struggleTimeLeft:
          struggleDurationRef.current > 0
            ? Math.max(0, struggleRemainingRef.current / struggleDurationRef.current)
            : 1,
      });
    },
  });

  const beginWaiting = useCallback(() => {
    setRodPose('rod_idle');
    setPhaseBoth('waiting');
    const biteDelay = 2000 + Math.random() * 6000;
    later(() => {
      if (phaseRef.current !== 'waiting') return;
      setRodPose('rod_bite');
      setPhaseBoth('bite');
      playSoundEffect('fishing_bite');
      sim.burstAtBobber({ count: 10 });
      later(() => {
        if (phaseRef.current !== 'bite') return;
        escapeCatch();
      }, 1000);
    }, biteDelay);
  }, [escapeCatch, later, setPhaseBoth, sim]);

  const handleCast = useCallback(() => {
    if (phaseRef.current !== 'idle') return;
    const outcome = startFishingCast();
    if (outcome.result === 'limit') {
      playSoundEffect('error');
      showMessage('No casts left today — come back tomorrow!');
      return;
    }
    rodRef.current = outcome.rodId;
    pendingRef.current = outcome.pendingCatch;
    setPending(outcome.pendingCatch);
    setCaughtRecord(null);
    setRodPose('rod_cast_1');
    setPhaseBoth('casting1');
    playSoundEffect('fishing_cast');
    later(() => {
      if (phaseRef.current !== 'casting1') return;
      setRodPose('rod_cast_2');
      setPhaseBoth('casting2');
    }, 420);
    later(() => {
      if (phaseRef.current !== 'casting2') return;
      playSoundEffect('fishing_splash');
      sim.burstAtBobber({ count: 14 });
      beginWaiting();
    }, 880);
  }, [beginWaiting, later, setPhaseBoth, showMessage, sim, startFishingCast]);

  const handleReelTap = useCallback(() => {
    if (phaseRef.current !== 'reeling') return;
    const inZone = isFishingMarkerInZone(
      markerRef.current.position,
      zoneRef.current.start,
      zoneRef.current.fraction,
    );
    if (inZone) {
      hitsRef.current += 1;
      setHits(hitsRef.current);
      playSoundEffect('fishing_reel');
      playSoundEffect('fishing_splash');
      sim.burstAtBobber({ count: 8 });
      setRodPose('rod_reel');
      if (reelFlashTimerRef.current !== null) sim.timers.cancel(reelFlashTimerRef.current);
      reelFlashTimerRef.current = later(() => {
        if (phaseRef.current === 'reeling') setRodPose('rod_idle');
      }, 380);
      const current = pendingRef.current;
      if (current) {
        const difficulty = getFishingReelDifficulty(current.id);
        zoneRef.current.start = getRandomFishingReelZoneStart(difficulty.zoneFraction);
        setZoneStart(zoneRef.current.start);
      }
      if (hitsRef.current >= 3) finishCatch();
    } else {
      missesRef.current += 1;
      setMisses(missesRef.current);
      playSoundEffect('error');
      if (missesRef.current >= 2) escapeCatch();
    }
  }, [escapeCatch, finishCatch, later, sim]);

  const handleSceneTap = useCallback(() => {
    if (phaseRef.current === 'bite') beginStruggleOrReel();
    else if (phaseRef.current === 'struggling') handleStruggleTap();
  }, [beginStruggleOrReel, handleStruggleTap]);

  const castsRemaining = getFishingCastsRemaining(fishing);
  const equippedRod = fishing.ownedRods.includes(fishing.equippedRod)
    ? fishing.equippedRod
    : 'bamboo';
  const rodAssets = FISHING_ROD_ASSETS[equippedRod];
  const isGirl = selectedCapybara === 'girl';
  const heroFishingFrame = getHeroFrame(phase === 'caught' ? 'fishing-happy' : 'fishing-idle', 0);
  const counts = getFishingInventoryCounts(fishing);

  const outfitLayers = (
    isGirl ? GIRL_WARDROBE_SLOTS : WARDROBE_SLOTS
  ).flatMap((slot) => {
    const id = isGirl
      ? girlEquippedOutfits[slot as keyof typeof girlEquippedOutfits]
      : equippedOutfits[slot as keyof typeof equippedOutfits];
    if (!id) return [];
    const source = isGirl
      ? GIRL_WARDROBE_ITEM_ASSETS[id]?.sitting
      : WARDROBE_ITEM_ASSETS[id]?.sitting;
    return source === undefined ? [] : [source];
  });

  // Per-frame engine snapshot: reel marker, struggle countdown, shadows,
  // ripple frame and splash droplets.
  const marker = simFrame.marker;
  const struggleTimeLeft = simFrame.struggleTimeLeft;
  const shadowPositions = simFrame.shadows.map((shadow, index) => ({
    x: shadow.x,
    y: shadow.y,
    key: `shadow-${index}`,
  }));

  const difficulty = pending
    ? getFishingReelDifficulty(pending.id)
    : getFishingReelDifficulty('minnow');

  const pressableBox = (x: number, y: number, w: number, h: number) => ({
    position: 'absolute' as const,
    left: X(x),
    top: X(y),
    width: X(w),
    height: X(h),
  });

  return (
    <View style={[styles.root, { width, height }]}>
      <View style={styles.backdrop} />
      <View
        style={[
          styles.sceneBox,
          {
            width: boxW,
            height: boxH,
            left: (width - boxW) / 2,
            top: (height - boxH) / 2,
          },
        ]}
      >
        <Image
          source={FISHING_SCENE_ASSETS.background}
          style={[StyleSheet.absoluteFill, styles.fill]}
          resizeMode="cover"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            phase === 'bite'
              ? 'The fish is biting! Tap now!'
              : phase === 'struggling'
                ? 'The fish is heavy! Tap fast to tire it out!'
                : 'Fishing pond'
          }
          onPress={handleSceneTap}
          style={StyleSheet.absoluteFill}
        />

        {shadowPositions.length > 0 && phase !== 'idle' && (
          <>
            {shadowPositions.map((shadow) => (
              <Image
                key={shadow.key}
                source={FISHING_EFFECT_ASSETS.shadowFish}
                style={[
                  styles.absolute,
                  {
                    left: X(shadow.x),
                    top: X(shadow.y),
                    width: X(170),
                    height: X(120),
                    opacity: 0.45,
                  },
                ]}
                resizeMode="contain"
              />
            ))}
          </>
        )}

        {/* Capybara + outfit, then the rod aligned so its right half matches the capybara canvas. */}
        {selectedHero ? (
          <Canvas
            style={[
              styles.absolute,
              { left: X(CAPY_X), top: X(CAPY_Y), width: X(CAPY_SIZE), height: X(CAPY_SIZE) },
            ]}
          >
            <HeroCharacter
              folder={selectedHero}
              frame={heroFishingFrame}
              x={0}
              y={0}
              width={X(CAPY_SIZE)}
              height={X(CAPY_SIZE)}
              flipX={false}
            />
          </Canvas>
        ) : (
          <Image
            source={
              phase === 'caught'
                ? isGirl ? FISHING_SCENE_ASSETS.girlHappy : FISHING_SCENE_ASSETS.happy
                : isGirl ? FISHING_SCENE_ASSETS.girlIdle : FISHING_SCENE_ASSETS.idle
            }
            style={[
              styles.absolute,
              { left: X(CAPY_X), top: X(CAPY_Y), width: X(CAPY_SIZE), height: X(CAPY_SIZE) },
            ]}
            resizeMode="contain"
          />
        )}
        {!selectedHero && outfitLayers.map((source, index) => (
          <Image
            key={`${source}-${index}`}
            source={source}
            style={[
              styles.absolute,
              { left: X(CAPY_X), top: X(CAPY_Y), width: X(CAPY_SIZE), height: X(CAPY_SIZE) },
            ]}
            resizeMode="contain"
          />
        ))}
        {rodPose && (
          <Image
            source={rodAssets[rodPose]}
            style={[
              styles.absolute,
              {
                left: X(CAPY_X - CAPY_SIZE),
                top: X(CAPY_Y),
                width: X(CAPY_SIZE * 2),
                height: X(CAPY_SIZE),
              },
            ]}
            resizeMode="contain"
          />
        )}

        {(phase === 'waiting' || phase === 'casting2') && (
          <>
            <Image
              source={FISHING_EFFECT_ASSETS.bobber}
              style={[
                styles.absolute,
                { left: X(BOBBER_X - 45), top: X(BOBBER_Y - 60), width: X(90), height: X(120) },
              ]}
              resizeMode="contain"
            />
            <Image
              source={
                [FISHING_EFFECT_ASSETS.ripple1, FISHING_EFFECT_ASSETS.ripple2, FISHING_EFFECT_ASSETS.ripple3][
                  simFrame.rippleFrame
                ] ?? FISHING_EFFECT_ASSETS.ripple1
              }
              style={[
                styles.absolute,
                { left: X(BOBBER_X - 90), top: X(BOBBER_Y + 30), width: X(180), height: X(70), opacity: 0.8 },
              ]}
              resizeMode="contain"
            />
          </>
        )}

        {phase === 'bite' && (
          <>
            <Image
              source={rodAssets.rod_bite}
              style={[
                styles.absolute,
                {
                  left: X(CAPY_X - CAPY_SIZE),
                  top: X(CAPY_Y),
                  width: X(CAPY_SIZE * 2),
                  height: X(CAPY_SIZE),
                },
              ]}
              resizeMode="contain"
            />
            <Image
              source={FISHING_EFFECT_ASSETS.bobberDip}
              style={[
                styles.absolute,
                { left: X(BOBBER_X - 50), top: X(BOBBER_Y - 30), width: X(100), height: X(130) },
              ]}
              resizeMode="contain"
            />
            <Image
              source={FISHING_EFFECT_ASSETS.biteAlert}
              style={[
                styles.absolute,
                { left: X(BOBBER_X - 110), top: X(BOBBER_Y - 330), width: X(220), height: X(220) },
              ]}
              resizeMode="contain"
            />
          </>
        )}

        {phase === 'caught' && (
          <>
            <Image
              source={FISHING_EFFECT_ASSETS.splash2}
              style={[
                styles.absolute,
                { left: X(BOBBER_X - 120), top: X(BOBBER_Y - 90), width: X(240), height: X(200) },
              ]}
              resizeMode="contain"
            />
          </>
        )}

        {phase === 'struggling' && struggle && (
          <View style={styles.absolute} pointerEvents="none">
            <Image
              source={FISHING_EFFECT_ASSETS.bobberDip}
              style={[
                styles.absolute,
                { left: X(BOBBER_X - 50), top: X(BOBBER_Y - 30), width: X(100), height: X(130) },
              ]}
              resizeMode="contain"
            />
            <Image
              source={
                struggleTaps % 2 === 0
                  ? FISHING_EFFECT_ASSETS.splash1
                  : FISHING_EFFECT_ASSETS.splash2
              }
              style={[
                styles.absolute,
                { left: X(BOBBER_X - 120), top: X(BOBBER_Y - 90), width: X(240), height: X(200) },
              ]}
              resizeMode="contain"
            />
            <View style={[styles.struggleCue, pressableBox(752, 400, 800, 270)]}>
              <Text style={[styles.hintText, { fontSize: X(58) }]}>HEAVY FISH!</Text>
              <Text style={[styles.hintText, { fontSize: X(44) }]}>
                TAP FAST! {struggleTaps}/{struggle.requiredTaps}
              </Text>
              <View style={[styles.struggleBarOuter, { width: X(560), height: X(36) }]}>
                <View
                  style={[
                    styles.struggleBarFill,
                    {
                      width: `${Math.min(100, (struggleTaps / struggle.requiredTaps) * 100)}%`,
                      backgroundColor: '#ffd93c',
                    },
                  ]}
                />
              </View>
              <View style={[styles.struggleBarOuter, { width: X(560), height: X(20) }]}>
                <View
                  style={[
                    styles.struggleBarFill,
                    {
                      width: `${Math.max(0, struggleTimeLeft * 100)}%`,
                      backgroundColor: struggleTimeLeft < 0.3 ? '#ff5a5a' : '#6ee7ff',
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        )}

        {phase === 'reeling' && (
          <View style={styles.absolute} pointerEvents="none">
            <Image
              source={FISHING_UI_ASSETS.reelBar}
              style={[
                styles.absolute,
                { left: X(REEL_BAR_X), top: X(REEL_BAR_Y), width: X(REEL_BAR_W), height: X(105) },
              ]}
              resizeMode="stretch"
            />
            <Image
              source={FISHING_UI_ASSETS.reelZone}
              style={[
                styles.absolute,
                {
                  left: X(REEL_BAR_X + zoneStart * REEL_BAR_W),
                  top: X(REEL_BAR_Y + 14),
                  width: X(difficulty.zoneFraction * REEL_BAR_W),
                  height: X(78),
                },
              ]}
              resizeMode="stretch"
            />
            <Image
              source={FISHING_UI_ASSETS.reelMarker}
              style={[
                styles.absolute,
                {
                  left: X(REEL_BAR_X + marker * REEL_BAR_W - 35),
                  top: X(REEL_BAR_Y - 42),
                  width: X(70),
                  height: X(190),
                },
              ]}
              resizeMode="contain"
            />
            <View
              style={[
                styles.absolute,
                { left: X(REEL_BAR_X), top: X(REEL_BAR_Y - 90), width: X(REEL_BAR_W), alignItems: 'center' },
              ]}
            >
              <Text style={[styles.hintText, { fontSize: X(40) }]}>
                Tap REEL when the marker is in the zone!  ● {hits}/3
              </Text>
            </View>
          </View>
        )}

        {/* Engine splash droplets (cast landing, bite, reel hits, catches). */}
        {simFrame.particles.map((particle, index) => (
          <View
            key={index}
            pointerEvents="none"
            style={[
              styles.particle,
              {
                left: X(particle.position.x - particle.size),
                top: X(particle.position.y - particle.size),
                width: X(particle.size * 2),
                height: X(particle.size * 2),
                borderRadius: X(particle.size),
                backgroundColor: particle.color,
                opacity: particle.alpha,
              },
            ]}
          />
        ))}

        {phase === 'escaped' && (
          <View style={[styles.absoluteFillCenter]} pointerEvents="none">
            <Text style={[styles.bigMessage, { fontSize: X(64) }]}>It got away…</Text>
          </View>
        )}

        {message && phase === 'idle' && (
          <View style={[styles.absoluteFillCenter]} pointerEvents="none">
            <Text style={[styles.bigMessage, { fontSize: X(52) }]}>{message}</Text>
          </View>
        )}

        {/* Header buttons */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Leave the pond"
          onPress={() => {
            playSoundEffect('button_tap');
            onExit();
          }}
          style={[styles.iconButton, pressableBox(36, 36, 120, 120)]}
        >
          <Image source={FISHING_UI_ASSETS.btnExit} style={styles.fill} resizeMode="contain" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open fish album"
          onPress={() => {
            playSoundEffect('panel_open');
            setModal('album');
          }}
          style={[styles.iconButton, pressableBox(2048, 36, 120, 120)]}
        >
          <Image source={FISHING_UI_ASSETS.btnAlbum} style={styles.fill} resizeMode="contain" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Upgrade fishing rod"
          onPress={() => {
            playSoundEffect('panel_open');
            setModal('upgrade');
          }}
          style={[styles.iconButton, pressableBox(2048, 180, 120, 120)]}
        >
          <Image source={FISHING_UI_ASSETS.btnUpgrade} style={styles.fill} resizeMode="contain" />
        </Pressable>

        <View style={[styles.castsPill, pressableBox(56, 1160, 430, 80)]}>
          <Text style={[styles.castsText, { fontSize: X(38) }]}>
            {castsRemaining} casts left today
          </Text>
        </View>

        {phase === 'idle' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cast the line"
            onPress={handleCast}
            style={[styles.actionButton, pressableBox(2020, 1060, 190, 190)]}
          >
            <Image source={FISHING_UI_ASSETS.btnCast} style={styles.fill} resizeMode="contain" />
          </Pressable>
        )}
        {phase === 'reeling' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reel in!"
            onPress={handleReelTap}
            style={[styles.actionButton, pressableBox(1990, 1030, 220, 220)]}
          >
            <Image source={FISHING_UI_ASSETS.btnReel} style={styles.fill} resizeMode="contain" />
          </Pressable>
        )}
        {phase === 'bite' && (
          <View style={[styles.biteCue, pressableBox(872, 588, 560, 120)]} pointerEvents="none">
            <Text style={[styles.hintText, { fontSize: X(56) }]}>TAP NOW!</Text>
          </View>
        )}

        {phase === 'caught' && caughtRecord && (
          <CatchCard caught={caughtRecord} s={s} onDismiss={resetToIdle} />
        )}
      </View>

      {modal === 'album' && (
        <AlbumModal
          s={s}
          discovered={fishing.discoveredSpecies}
          biggest={fishing.biggestBySpecies}
          counts={counts}
          onClose={() => {
            playSoundEffect('panel_close');
            setModal(null);
          }}
        />
      )}
      {modal === 'upgrade' && (
        <UpgradeModal
          s={s}
          ownedRods={fishing.ownedRods}
          equippedRod={equippedRod}
          coins={coins}
          onBuy={(rodId) => {
            const result = buyFishingRod(rodId);
            if (result === 'bought') {
              playSoundEffect('fishing_upgrade');
              showMessage(`${FISHING_RODS[rodId].label} purchased!`);
            } else if (result === 'poor') {
              playSoundEffect('error');
              showMessage('Not enough coins.');
            } else if (result === 'locked') {
              playSoundEffect('error');
              showMessage('Buy the previous rod first.');
            }
          }}
          onEquip={(rodId) => {
            equipFishingRod(rodId);
            rodRef.current = rodId;
            playSoundEffect('equip_outfit');
          }}
          onClose={() => {
            playSoundEffect('panel_close');
            setModal(null);
          }}
        />
      )}
    </View>
  );
}

function CatchCard({
  caught,
  s,
  onDismiss,
}: {
  caught: FishingPendingCatch;
  s: number;
  onDismiss: () => void;
}) {
  const X = (value: number) => value * s;
  const definition = FISHING_CATCHES[caught.id];
  const range = Math.max(1, definition.maxSizeCm - definition.minSizeCm);
  const sizeScale = 0.8 + ((caught.sizeCm - definition.minSizeCm) / range) * 0.45;
  const fishBoxWidth = Math.min(500, 430 * sizeScale);
  const fishBoxHeight = fishBoxWidth * 0.72;
  const isFish = definition.kind === 'fish';

  // The catch_card art (560x700 design space) has a blue oval centred around
  // (280, 278). Layout around it: title above, fish inside, size/stars below.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`You caught a ${definition.label}. Tap to continue.`}
      onPress={onDismiss}
      style={styles.cardOverlay}
    >
      <View style={[styles.catchCard, { width: X(560), height: X(700) }]}>
        <Image
          source={FISHING_UI_ASSETS.catchCard}
          style={[StyleSheet.absoluteFill, styles.fill]}
          resizeMode="stretch"
        />
        <Text
          style={[
            styles.cardTitle,
            { fontSize: X(44), position: 'absolute', top: X(16), left: 0, right: 0 },
          ]}
        >
          {definition.label}!
        </Text>
        <Image
          source={FISHING_FISH_ASSETS[caught.id]}
          style={{
            position: 'absolute',
            left: X(280 - fishBoxWidth / 2),
            top: X(278 - fishBoxHeight / 2),
            width: X(fishBoxWidth),
            height: X(fishBoxHeight),
          }}
          resizeMode="contain"
        />
        <Text
          style={[
            styles.cardSize,
            { fontSize: X(44), position: 'absolute', top: X(492), left: X(24), right: X(24) },
          ]}
        >
          {caught.sizeCm} cm
        </Text>
        {isFish ? (
          <View
            style={[
              styles.starRow,
              { position: 'absolute', top: X(552), left: 0, right: 0 },
            ]}
          >
            {Array.from({ length: 5 }, (_, index) => (
              <Image
                key={index}
                source={index < definition.stars ? FISHING_UI_ASSETS.starFull : FISHING_UI_ASSETS.starEmpty}
                style={{ width: X(52), height: X(52) }}
                resizeMode="contain"
              />
            ))}
          </View>
        ) : (
          <Text
            style={[
              styles.cardSize,
              {
                fontSize: X(30),
                position: 'absolute',
                top: X(548),
                left: X(40),
                right: X(40),
              },
            ]}
          >
            {caught.id === 'treasure_chest'
              ? `Worth ${definition.sellPrice} coins!`
              : definition.sellPrice > 0
                ? `Worth ${definition.sellPrice} coins`
                : 'Sell it to the cat… or keep it as a souvenir.'}
          </Text>
        )}
        <Text
          style={[
            styles.cardTap,
            { fontSize: X(30), position: 'absolute', top: X(636), left: 0, right: 0 },
          ]}
        >
          Tap to continue
        </Text>
      </View>
    </Pressable>
  );
}

function AlbumModal({
  s,
  discovered,
  biggest,
  counts,
  onClose,
}: {
  s: number;
  discovered: FishingSpeciesId[];
  biggest: Partial<Record<FishingSpeciesId, number>>;
  counts: Record<FishingCatchId, number>;
  onClose: () => void;
}) {
  const X = (value: number) => value * s;
  return (
    <View style={styles.modalRoot}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close album" />
      <View style={[styles.modalPanel, { width: X(1750), height: X(1030) }]}>
        <Text style={[styles.modalTitle, { fontSize: X(56) }]}>Fish Album</Text>
        <ScrollView contentContainerStyle={styles.albumGrid}>
          {FISHING_SPECIES_ORDER.map((species) => {
            const seen = discovered.includes(species);
            const definition = FISHING_CATCHES[species];
            return (
              <View key={species} style={[styles.albumSlot, { width: X(390), height: X(390) }]}>
                <Image
                  source={FISHING_UI_ASSETS.albumSlot}
                  style={[StyleSheet.absoluteFill, styles.fill]}
                  resizeMode="stretch"
                />
                <View style={styles.albumSlotContent}>
                  <Image
                    source={seen ? FISHING_FISH_ASSETS[species] : FISHING_SILHOUETTE_ASSETS[species]}
                    style={{ width: X(270), height: X(200), opacity: seen ? 1 : 0.85 }}
                    resizeMode="contain"
                  />
                  <Text style={[styles.albumName, { fontSize: X(36) }]}>
                    {seen ? definition.label : '???'}
                  </Text>
                  <Text style={[styles.albumDetail, { fontSize: X(30) }]}>
                    {seen ? `Biggest: ${biggest[species] ?? definition.minSizeCm} cm` : 'Not caught yet'}
                  </Text>
                  <Text style={[styles.albumDetail, { fontSize: X(28) }]}>
                    {seen ? `In bag: ${counts[species]} · ${definition.sellPrice} coins` : ''}
                  </Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close album"
          onPress={onClose}
          style={[styles.modalClose, { width: X(220), height: X(84) }]}
        >
          <Text style={[styles.modalCloseText, { fontSize: X(38) }]}>Close</Text>
        </Pressable>
      </View>
    </View>
  );
}

function UpgradeModal({
  s,
  ownedRods,
  equippedRod,
  coins,
  onBuy,
  onEquip,
  onClose,
}: {
  s: number;
  ownedRods: FishingRodId[];
  equippedRod: FishingRodId;
  coins: number;
  onBuy: (rodId: FishingRodId) => void;
  onEquip: (rodId: FishingRodId) => void;
  onClose: () => void;
}) {
  const X = (value: number) => value * s;
  return (
    <View style={styles.modalRoot}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close rod shop" />
      <View style={[styles.modalPanel, { width: X(1750), height: X(1030) }]}>
        <Text style={[styles.modalTitle, { fontSize: X(56) }]}>
          Rod Shop · {coins.toLocaleString()} coins
        </Text>
        <ScrollView contentContainerStyle={styles.rodList}>
          {FISHING_ROD_ORDER.map((rodId, index) => {
            const definition = FISHING_RODS[rodId];
            const owned = ownedRods.includes(rodId);
            const equipped = equippedRod === rodId;
            const previousOwned = index === 0 || ownedRods.includes(FISHING_ROD_ORDER[index - 1]);
            const locked = !owned && !previousOwned;
            const odds = definition.odds;
            return (
              <View key={rodId} style={[styles.rodRow, { height: X(210) }]}>
                <View
                  style={{
                    width: X(190),
                    height: X(190),
                    overflow: 'hidden',
                    borderRadius: X(24),
                  }}
                >
                  <Image
                    source={equipped ? FISHING_UI_ASSETS.rodSlotEquipped : FISHING_UI_ASSETS.rodSlot}
                    style={[StyleSheet.absoluteFill, styles.fill]}
                    resizeMode="stretch"
                  />
                  <Image
                    source={FISHING_ROD_ICON_ASSETS[rodId]}
                    style={{
                      width: X(150),
                      height: X(150),
                      position: 'absolute',
                      left: X(20),
                      top: X(20),
                    }}
                    resizeMode="contain"
                  />
                  {locked && (
                    <Image
                      source={FISHING_UI_ASSETS.lock}
                      style={{
                        width: X(64),
                        height: X(64),
                        position: 'absolute',
                        right: X(8),
                        top: X(8),
                      }}
                      resizeMode="contain"
                    />
                  )}
                </View>
                <View style={styles.rodCopy}>
                  <Text style={[styles.rodName, { fontSize: X(42) }]}>{definition.label}</Text>
                  <Text style={[styles.rodDetail, { fontSize: X(32) }]}>
                    {`Golden Fish ${odds.golden_fish}% · Rainbow Trout ${odds.rainbow_trout}% · Koi ${odds.koi}%`}
                  </Text>
                  <Text style={[styles.rodDetail, { fontSize: X(32) }]}>
                    {`Minnow ${odds.minnow}% · Treasure Chest ${odds.treasure_chest}%`}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    equipped
                      ? `${definition.label} equipped`
                      : owned
                        ? `Equip ${definition.label}`
                        : locked
                          ? `${definition.label} is locked`
                          : `Buy ${definition.label} for ${definition.price} coins`
                  }
                  accessibilityState={{ disabled: equipped || locked }}
                  disabled={equipped || locked}
                  onPress={() => (owned ? onEquip(rodId) : onBuy(rodId))}
                  style={[
                    styles.rodAction,
                    equipped && styles.rodActionEquipped,
                    locked && styles.disabledButtonLocal,
                    { width: X(270), height: X(92) },
                  ]}
                >
                  <Text style={[styles.rodActionText, { fontSize: X(36) }]}>
                    {equipped ? 'Equipped' : owned ? 'Equip' : locked ? 'Locked' : `${definition.price.toLocaleString()} coins`}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close rod shop"
          onPress={onClose}
          style={[styles.modalClose, { width: X(220), height: X(84) }]}
        >
          <Text style={[styles.modalCloseText, { fontSize: X(38) }]}>Close</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 80,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0d2f45',
  },
  sceneBox: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: 18,
  },
  particle: {
    position: 'absolute',
  },
  absolute: {
    position: 'absolute',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  iconButton: {},
  actionButton: {},
  castsPill: {
    backgroundColor: 'rgba(20, 48, 66, 0.72)',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  castsText: {
    color: '#fff6dd',
    fontWeight: '800',
  },
  hintText: {
    color: '#ffffff',
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  biteCue: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20, 48, 66, 0.78)',
    borderRadius: 24,
    overflow: 'hidden',
  },
  struggleCue: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  struggleBarOuter: {
    borderRadius: 18,
    backgroundColor: 'rgba(20, 48, 66, 0.8)',
    overflow: 'hidden',
  },
  struggleBarFill: {
    height: '100%',
  },
  absoluteFillCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigMessage: {
    color: '#ffffff',
    fontWeight: '900',
    textAlign: 'center',
    backgroundColor: 'rgba(20, 48, 66, 0.78)',
    borderRadius: 24,
    paddingHorizontal: 36,
    paddingVertical: 18,
    overflow: 'hidden',
  },
  cardOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8, 24, 38, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catchCard: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 40,
  },
  cardTitle: {
    color: '#5a3b12',
    fontWeight: '900',
    textAlign: 'center',
  },
  cardSize: {
    color: '#7a5219',
    fontWeight: '800',
    textAlign: 'center',
  },
  cardTap: {
    color: '#9a7b4f',
    fontWeight: '700',
    textAlign: 'center',
  },
  starRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  modalRoot: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8, 24, 38, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 90,
  },
  modalPanel: {
    backgroundColor: '#fff6e3',
    borderRadius: 28,
    padding: 28,
    alignItems: 'center',
  },
  modalTitle: {
    color: '#5a3b12',
    fontWeight: '900',
    marginBottom: 14,
  },
  albumGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 18,
    paddingBottom: 12,
  },
  albumSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  albumSlotContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 16,
  },
  albumName: {
    color: '#5a3b12',
    fontWeight: '900',
  },
  albumDetail: {
    color: '#8a6a35',
    fontWeight: '700',
    textAlign: 'center',
  },
  rodList: {
    gap: 14,
    paddingBottom: 12,
  },
  rodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    backgroundColor: '#ffeecb',
    borderRadius: 20,
    paddingHorizontal: 18,
    width: '100%',
    overflow: 'hidden',
  },
  rodCopy: {
    flex: 1,
    gap: 4,
  },
  rodName: {
    color: '#5a3b12',
    fontWeight: '900',
  },
  rodDetail: {
    color: '#8a6a35',
    fontWeight: '700',
  },
  rodAction: {
    backgroundColor: '#f2a541',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rodActionEquipped: {
    backgroundColor: '#7fb069',
  },
  disabledButtonLocal: {
    backgroundColor: '#cbbd9d',
  },
  rodActionText: {
    color: '#ffffff',
    fontWeight: '900',
    textAlign: 'center',
  },
  modalClose: {
    marginTop: 10,
    backgroundColor: '#f2a541',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    color: '#ffffff',
    fontWeight: '900',
  },
});
