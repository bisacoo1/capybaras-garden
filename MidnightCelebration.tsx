import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Canvas, Circle, Group } from '@shopify/react-native-skia';
import { NEW_YEAR_GARDEN_ASSETS } from './newYearAssets';
import { playSoundEffect } from './soundEffects';

type Rocket = {
  id: number;
  x: number;
  y: number;
  speed: number;
  targetY: number;
  color: string;
};

type Spark = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
};

const PALETTE = ['#ffd54a', '#ff6b9d', '#4fc3f7', '#a5d6a7', '#ce93d8', '#ffb74d', '#ffffff'];
const CONFETTI_INTERVAL_MS = 350;
const FRAME_MS = 33;
const AUTO_DISMISS_MS = 20000;

let nextId = 1;

// Full-screen midnight overlay: banner, looping confetti frames, and a
// lightweight rocket/burst fireworks show. Tap anywhere (or wait) to dismiss.
export default function MidnightCelebration({
  width,
  height,
  onDismiss,
}: {
  width: number;
  height: number;
  onDismiss: () => void;
}) {
  const rocketsRef = useRef<Rocket[]>([]);
  const sparksRef = useRef<Spark[]>([]);
  const spawnTimerRef = useRef(0);
  // The simulation mutates the refs in its interval; each tick publishes an
  // immutable snapshot through state so render never reads refs (or the
  // wall clock) mid-draw.
  const [simFrame, setSimFrame] = useState<{
    rockets: Rocket[];
    sparks: Spark[];
    now: number;
  }>({ rockets: [], sparks: [], now: 0 });
  const [confettiIndex, setConfettiIndex] = useState(0);

  useEffect(() => {
    playSoundEffect('midnight_jingle');
    const dismissTimer = setTimeout(onDismiss, AUTO_DISMISS_MS);
    const confettiTimer = setInterval(() => {
      setConfettiIndex((index) => (index + 1) % NEW_YEAR_GARDEN_ASSETS.confetti.length);
    }, CONFETTI_INTERVAL_MS);
    const frameTimer = setInterval(() => {
      const now = Date.now();
      spawnTimerRef.current -= FRAME_MS;
      if (spawnTimerRef.current <= 0 && rocketsRef.current.length < 5) {
        spawnTimerRef.current = 420 + Math.random() * 550;
        rocketsRef.current.push({
          id: nextId++,
          x: width * (0.12 + Math.random() * 0.76),
          y: height * 0.98,
          speed: height * (0.0009 + Math.random() * 0.0005),
          targetY: height * (0.12 + Math.random() * 0.3),
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        });
      }
      const stillFlying: Rocket[] = [];
      for (const rocket of rocketsRef.current) {
        rocket.y -= rocket.speed * FRAME_MS;
        if (rocket.y <= rocket.targetY) {
          const sparkCount = 42;
          for (let i = 0; i < sparkCount; i += 1) {
            const angle = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.12;
            const velocity = (0.09 + Math.random() * 0.12) * (width / 1000 + 0.4);
            sparksRef.current.push({
              id: nextId++,
              x: rocket.x,
              y: rocket.y,
              vx: Math.cos(angle) * velocity,
              vy: Math.sin(angle) * velocity,
              life: now,
              maxLife: 700 + Math.random() * 650,
              color: rocket.color,
              size: 2.5 + Math.random() * 2.5,
            });
          }
          playSoundEffect('firework_boom');
        } else {
          stillFlying.push(rocket);
        }
      }
      rocketsRef.current = stillFlying;
      sparksRef.current = sparksRef.current.filter((spark) => {
        const age = now - spark.life;
        if (age >= spark.maxLife) return false;
        spark.x += spark.vx * FRAME_MS;
        spark.y += spark.vy * FRAME_MS;
        spark.vy += 0.00016 * FRAME_MS * 16;
        spark.vx *= 0.985;
        return true;
      });
      setSimFrame({
        rockets: [...rocketsRef.current],
        sparks: [...sparksRef.current],
        now,
      });
    }, FRAME_MS);
    return () => {
      clearTimeout(dismissTimer);
      clearInterval(confettiTimer);
      clearInterval(frameTimer);
    };
  }, [height, onDismiss, width]);

  const bannerWidth = Math.min(width * 0.86, 900);
  const confettiSize = Math.min(width, height) * 0.72;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Happy New Year! Tap to close the celebration"
      onPress={onDismiss}
      style={[StyleSheet.absoluteFill, { zIndex: 60 }]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrim]} />
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Group>
          {simFrame.sparks.map((spark) => {
            const remaining = 1 - (simFrame.now - spark.life) / spark.maxLife;
            return (
              <Circle
                key={spark.id}
                cx={spark.x}
                cy={spark.y}
                r={spark.size * (0.4 + remaining * 0.6)}
                color={spark.color}
                opacity={Math.max(0, remaining)}
              />
            );
          })}
          {simFrame.rockets.map((rocket) => (
            <Circle
              key={rocket.id}
              cx={rocket.x}
              cy={rocket.y}
              r={4}
              color={rocket.color}
            />
          ))}
        </Group>
      </Canvas>
      <View pointerEvents="none" style={styles.centerStack}>
        <Image
          source={NEW_YEAR_GARDEN_ASSETS.confetti[confettiIndex]}
          style={{ width: confettiSize, height: confettiSize }}
          resizeMode="contain"
        />
      </View>
      <View pointerEvents="none" style={styles.bannerWrap}>
        <Image
          source={NEW_YEAR_GARDEN_ASSETS.banner}
          style={{ width: bannerWidth, height: bannerWidth * (348 / 1152) }}
          resizeMode="contain"
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: {
    backgroundColor: 'rgba(10, 14, 42, 0.38)',
  },
  centerStack: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerWrap: {
    position: 'absolute',
    top: 24,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
