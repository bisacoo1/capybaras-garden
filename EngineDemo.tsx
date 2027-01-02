// Engine demo scene — NOT wired into navigation yet (see GAME_ENGINE.md
// "Try it" for the one-screen mount). It exists to prove the engine core in
// engine/ drives a real Capybara's Garden scene on the existing stack:
// fixed-timestep loop + ECS-lite world + camera follow + animator +
// particles, rendered with the Skia Canvas the game already uses.
//
// What to see: Cappy wanders a world larger than the screen (camera follows
// with a deadzone), sprite changes with direction, and tapping anywhere
// bursts sparkles at that world point and sends Cappy walking there.

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Canvas, Circle, Image, Rect, useImage } from '@shopify/react-native-skia';
import {
  Animator,
  Camera2D,
  ParticleSystem,
  World,
  createBoundsSystem,
  createRng,
  distance,
  movementSystem,
  normalize,
  rngRange,
  TRANSFORM,
  VELOCITY,
  type Particle,
  type Vec2,
} from './engine/index.ts';
import { useGameLoop } from './engine/useGameLoop.ts';

const WORLD_WIDTH = 1600;
const WORLD_HEIGHT = 900;
const CAPY_SPEED = 110;
const CAPY_SIZE = 150;

const CAPY_SPRITES = {
  down: require('./assets/capybara/characters/capybara_walk_down.png'),
  up: require('./assets/capybara/characters/capybara_walk_up.png'),
  left: require('./assets/capybara/characters/capybara_walk_left.png'),
  right: require('./assets/capybara/characters/capybara_walk_right.png'),
} as const;

type CapyDirection = keyof typeof CAPY_SPRITES;

type DemoSnapshot = {
  capyScreen: Vec2;
  direction: CapyDirection;
  bobOffset: number;
  particles: readonly Particle[];
  cameraCenter: Vec2;
};

type DemoScene = {
  world: World;
  camera: Camera2D;
  burstAtScreenPoint: (screenPoint: Vec2) => void;
  snapshot: () => DemoSnapshot;
};

const createDemoScene = (viewportWidth: number, viewportHeight: number): DemoScene => {
  const rng = createRng(2027);
  const world = new World();
  // The camera's world is bigger than the screen on phones, so it pans.
  const camera = new Camera2D({
    viewportWidth,
    viewportHeight,
    center: { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 },
    bounds: { minX: 0, minY: 0, maxX: WORLD_WIDTH, maxY: WORLD_HEIGHT },
  });
  const particles = new ParticleSystem({ seed: 7 });

  const animator = new Animator({
    clips: [{ id: 'walk', frames: 4, fps: 6, loop: 'loop' }],
    initialClip: 'walk',
  });

  const capy = world.spawn({
    [TRANSFORM]: { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 },
    [VELOCITY]: { x: CAPY_SPEED, y: 0 },
    direction: 'right' as CapyDirection,
  });

  let wanderTarget: Vec2 | null = null;
  let wanderTimer = 0;

  const pickWanderTarget = (): Vec2 => ({
    x: rngRange(rng, 120, WORLD_WIDTH - 120),
    y: rngRange(rng, 120, WORLD_HEIGHT - 120),
  });

  // Wander brain: pick a destination, walk at it, repick on arrival/interval.
  world.addSystem((w, dt) => {
    const transform = w.requireComponent<Vec2>(capy, TRANSFORM);
    const velocity = w.requireComponent<Vec2>(capy, VELOCITY);
    wanderTimer -= dt;
    if (!wanderTarget || wanderTimer <= 0 || distance(transform, wanderTarget) < 24) {
      wanderTarget = pickWanderTarget();
      wanderTimer = rngRange(rng, 2.5, 5);
    }
    const heading = normalize({
      x: wanderTarget.x - transform.x,
      y: wanderTarget.y - transform.y,
    });
    velocity.x = heading.x * CAPY_SPEED;
    velocity.y = heading.y * CAPY_SPEED;

    const dir = w.requireComponent<{ direction: CapyDirection }>(capy, 'direction');
    dir.direction =
      Math.abs(velocity.x) >= Math.abs(velocity.y)
        ? velocity.x < 0
          ? 'left'
          : 'right'
        : velocity.y < 0
          ? 'up'
          : 'down';

    animator.update(dt);
  });
  world.addSystem(movementSystem);
  world.addSystem(
    createBoundsSystem({ minX: 60, minY: 60, maxX: WORLD_WIDTH - 60, maxY: WORLD_HEIGHT - 60 }),
  );
  world.addSystem((w, dt) => {
    particles.update(dt);
    // Camera trails Cappy but lets him roam the deadzone freely.
    const transform = w.requireComponent<Vec2>(capy, TRANSFORM);
    camera.follow(transform, { x: 260, y: 160 }, dt);
  });

  const burstAtScreenPoint = (screenPoint: Vec2) => {
    const worldPoint = camera.screenToWorld(screenPoint);
    particles.burst(worldPoint, {
      count: 22,
      speed: [40, 260],
      life: [0.4, 1.1],
      size: [3, 7],
      colors: ['#ffd54a', '#ff8fb2', '#7ec850', '#4fc3f7', '#ffffff'],
      gravity: 220,
      drag: 1.4,
    });
    // And Cappy trots over to see what you did.
    wanderTarget = {
      x: Math.min(Math.max(worldPoint.x, 60), WORLD_WIDTH - 60),
      y: Math.min(Math.max(worldPoint.y, 60), WORLD_HEIGHT - 60),
    };
    wanderTimer = 4;
  };

  const snapshot = (): DemoSnapshot => {
    const transform = world.requireComponent<Vec2>(capy, TRANSFORM);
    const { direction } = world.requireComponent<{ direction: CapyDirection }>(
      capy,
      'direction',
    );
    return {
      capyScreen: camera.worldToScreen(transform),
      direction,
      bobOffset: animator.frame % 2 === 0 ? 0 : -5,
      particles: [...particles.particles],
      cameraCenter: { ...camera.center },
    };
  };

  return { world, camera, burstAtScreenPoint, snapshot };
};

/**
 * Mount inside any full-screen slot (see GAME_ENGINE.md). Props are the
 * available canvas size in points.
 */
export default function EngineDemo({ width, height }: { width: number; height: number }) {
  const scene = useMemo(() => createDemoScene(width, height), [height, width]);
  const [frame, setFrame] = useState<DemoSnapshot>(() => scene.snapshot());

  const sprites = {
    down: useImage(CAPY_SPRITES.down),
    up: useImage(CAPY_SPRITES.up),
    left: useImage(CAPY_SPRITES.left),
    right: useImage(CAPY_SPRITES.right),
  };

  // Fixed 60Hz simulation; onRender publishes the immutable snapshot the
  // Skia tree draws (same simulate-into-refs pattern as MidnightCelebration).
  useGameLoop({
    onUpdate: (dt) => scene.world.update(dt),
    onRender: () => setFrame(scene.snapshot()),
  });

  const capyImage = sprites[frame.direction];
  const horizon = height * 0.42;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Engine demo. Tap to burst sparkles and call Cappy over"
      style={{ width, height }}
      onPress={(event) =>
        scene.burstAtScreenPoint({
          x: event.nativeEvent.locationX,
          y: event.nativeEvent.locationY,
        })
      }
    >
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        {/* Screen-space backdrop (parallax layer 0). */}
        <Rect x={0} y={0} width={width} height={horizon} color="#aee3ff" />
        <Rect x={0} y={horizon} width={width} height={height - horizon} color="#79c84f" />
        <Circle cx={width - 90} cy={70} r={34} color="#ffd54a" />
        {/* World-space actors, positioned through the camera. */}
        {capyImage && (
          <Image
            image={capyImage}
            x={frame.capyScreen.x - CAPY_SIZE / 2}
            y={frame.capyScreen.y - CAPY_SIZE + frame.bobOffset}
            width={CAPY_SIZE}
            height={CAPY_SIZE}
            fit="contain"
          />
        )}
        {frame.particles.map((particle, index) => {
          const screen = scene.camera.worldToScreen(particle.position);
          return (
            <Circle
              key={index}
              cx={screen.x}
              cy={screen.y}
              r={particle.size}
              color={particle.color}
              opacity={particle.alpha}
            />
          );
        })}
      </Canvas>
      <View pointerEvents="none" style={styles.hud}>
        <Text style={styles.title}>Engine demo</Text>
        <Text style={styles.subtitle}>
          Fixed-timestep loop · world · camera · animator · particles — tap anywhere
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hud: {
    position: 'absolute',
    top: 16,
    left: 20,
    pointerEvents: 'none',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#2d5016',
  },
  subtitle: {
    fontSize: 15,
    color: '#2d5016',
    opacity: 0.8,
  },
});
