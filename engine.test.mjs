import assert from 'node:assert/strict';
import test from 'node:test';
import { clamp, createRng, damp, distance, moveToward, normalize, rngInt } from './engine/math.ts';
import { GameLoop } from './engine/loop.ts';
import { Camera2D } from './engine/camera.ts';
import { Animator } from './engine/animation.ts';
import { ParticleSystem } from './engine/particles.ts';
import {
  World,
  createBoundsSystem,
  movementSystem,
  TRANSFORM,
  VELOCITY,
} from './engine/world.ts';
import { SceneManager } from './engine/scene.ts';
import { TimerQueue } from './engine/timer.ts';

test('math helpers clamp, damp, normalize and never overshoot', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);

  // damp is frame-rate independent: two half-steps land where one full step does.
  const oneStep = damp(0, 100, 5, 0.2);
  const twoSteps = damp(damp(0, 100, 5, 0.1), 100, 5, 0.1);
  assert.ok(Math.abs(oneStep - twoSteps) < 1e-9);

  assert.deepEqual(normalize({ x: 0, y: 0 }), { x: 0, y: 0 });
  assert.ok(Math.abs(distance(normalize({ x: 3, y: 4 }), { x: 0.6, y: 0.8 })) < 1e-12);

  assert.deepEqual(moveToward({ x: 0, y: 0 }, { x: 10, y: 0 }, 3), { x: 3, y: 0 });
  assert.deepEqual(moveToward({ x: 0, y: 0 }, { x: 2, y: 0 }, 3), { x: 2, y: 0 });
});

test('seeded RNG is reproducible and in range', () => {
  const a = createRng(42);
  const b = createRng(42);
  const seqA = [a(), a(), a(), a()];
  const seqB = [b(), b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.ok(seqA.every((v) => v >= 0 && v < 1));

  const rng = createRng(7);
  for (let i = 0; i < 200; i += 1) {
    const v = rngInt(rng, 2, 5);
    assert.ok(Number.isInteger(v) && v >= 2 && v <= 5);
  }
});

test('game loop runs fixed updates regardless of frame cadence', () => {
  let updates = 0;
  let renders = 0;
  const loop = new GameLoop({
    step: 0.1,
    onUpdate: (dt) => {
      assert.equal(dt, 0.1);
      updates += 1;
    },
    onRender: () => {
      renders += 1;
    },
  });

  assert.equal(loop.frame(0), 0); // first frame only stamps the clock
  assert.equal(loop.frame(100), 1);
  assert.equal(loop.frame(350), 2); // 250ms -> two 100ms steps, 50ms buffered
  assert.ok(Math.abs(loop.alpha - 0.5) < 1e-9);
  assert.equal(updates, 3);
  assert.equal(renders, 3);

  // A huge stall is clamped to maxFrameTime (0.25s): no spiral of death.
  assert.equal(loop.frame(100000), 3);
  assert.equal(loop.updateCount, 6);
});

test('game loop pause drops elapsed time instead of simulating it', () => {
  const loop = new GameLoop({ step: 0.1, onUpdate: () => {} });
  loop.frame(0);
  loop.frame(100);
  loop.pause();
  assert.equal(loop.frame(500), 0);
  assert.equal(loop.frame(9000), 0);
  loop.resume();
  assert.equal(loop.frame(9050), 0); // clock re-stamped on resume
  assert.equal(loop.frame(9150), 1);
});

test('camera converts world<->screen and clamps to bounds', () => {
  const camera = new Camera2D({
    viewportWidth: 800,
    viewportHeight: 600,
    center: { x: 400, y: 300 },
    zoom: 2,
  });
  assert.deepEqual(camera.worldToScreen({ x: 500, y: 400 }), { x: 600, y: 500 });
  assert.deepEqual(camera.screenToWorld({ x: 600, y: 500 }), { x: 500, y: 400 });

  // Viewport larger than the world: the world is centered, never panned off.
  const small = new Camera2D({
    viewportWidth: 800,
    viewportHeight: 600,
    center: { x: 999, y: 999 },
    bounds: { minX: 0, minY: 0, maxX: 400, maxY: 300 },
  });
  assert.deepEqual(small.center, { x: 200, y: 150 });

  small.panByScreenDelta(5000, 5000);
  assert.deepEqual(small.center, { x: 200, y: 150 });
});

test('camera follow stays still inside the deadzone and eases outside it', () => {
  const camera = new Camera2D({
    viewportWidth: 200,
    viewportHeight: 200,
    center: { x: 0, y: 0 },
    bounds: { minX: -500, minY: -500, maxX: 500, maxY: 500 },
  });
  camera.follow({ x: 10, y: 0 }, { x: 100, y: 100 }, 0.5);
  assert.deepEqual(camera.center, { x: 0, y: 0 });

  camera.follow({ x: 200, y: 0 }, { x: 100, y: 100 }, 0.5);
  assert.ok(camera.center.x > 100 && camera.center.x < 150);
  assert.equal(camera.center.y, 0);
});

test('animator loops, holds the last frame of one-shots, and pingpongs', () => {
  const looper = new Animator({ clips: [{ id: 'walk', frames: 4, fps: 10 }] });
  const loopFrames = [];
  for (let i = 0; i < 4; i += 1) {
    looper.update(0.1);
    loopFrames.push(looper.frame);
  }
  assert.deepEqual(loopFrames, [1, 2, 3, 0]);

  const outfit = new Animator({
    clips: [{ id: 'pop', frames: 3, fps: 10, loop: 'once' }],
  });
  outfit.update(0.1);
  outfit.update(0.1);
  assert.equal(outfit.finished, false);
  outfit.update(0.5);
  assert.equal(outfit.finished, true);
  assert.equal(outfit.frame, 2);

  const sway = new Animator({
    clips: [{ id: 'sway', frames: 3, fps: 10, loop: 'pingpong' }],
  });
  const swayFrames = [];
  for (let i = 0; i < 5; i += 1) {
    sway.update(0.1);
    swayFrames.push(sway.frame);
  }
  assert.deepEqual(swayFrames, [1, 2, 1, 0, 1]);

  assert.throws(() => looper.play('nope'), /Unknown animation clip/);
});

test('particles burst, integrate, fade, die, and respect the cap deterministically', () => {
  const burstOptions = {
    count: 10,
    speed: [0, 0],
    life: [10, 10],
    size: [2, 2],
    colors: ['#ffffff'],
    gravity: 100,
  };
  const a = new ParticleSystem({ seed: 42, maxParticles: 5 });
  const b = new ParticleSystem({ seed: 42, maxParticles: 5 });
  a.burst({ x: 0, y: 0 }, burstOptions);
  b.burst({ x: 0, y: 0 }, burstOptions);
  assert.equal(a.count, 5); // capped
  assert.deepEqual(a.particles[0].velocity, b.particles[0].velocity); // same seed, same burst

  a.update(0.5);
  const p = a.particles[0];
  assert.equal(p.velocity.y, 50); // gravity 100 * 0.5s
  // Semi-implicit Euler: velocity integrates first, so this step's
  // displacement uses the NEW velocity (50 * 0.5), not the average.
  assert.equal(p.position.y, 25);
  assert.ok(Math.abs(p.alpha - 0.95) < 1e-12);

  const short = new ParticleSystem({ seed: 1 });
  short.burst({ x: 0, y: 0 }, { ...burstOptions, count: 3, life: [0.1, 0.1], gravity: 0 });
  short.update(0.2);
  assert.equal(short.count, 0);
});

test('world moves entities, bounces at bounds, and queries by component', () => {
  const world = new World();
  world.addSystem(movementSystem);
  world.addSystem(createBoundsSystem({ minX: 0, minY: 0, maxX: 100, maxY: 100 }));

  const mover = world.spawn({
    [TRANSFORM]: { x: 95, y: 50 },
    [VELOCITY]: { x: 20, y: 0 },
  });
  const still = world.spawn({ [TRANSFORM]: { x: 10, y: 10 } });

  assert.deepEqual(world.query(TRANSFORM, VELOCITY), [mover]);
  world.update(1);
  assert.deepEqual(world.getComponent(mover, TRANSFORM), { x: 100, y: 50 });
  assert.deepEqual(world.getComponent(mover, VELOCITY), { x: -20, y: 0 });
  assert.deepEqual(world.getComponent(still, TRANSFORM), { x: 10, y: 10 });

  assert.equal(world.despawn(still), true);
  assert.equal(world.size, 1);
  assert.throws(() => world.requireComponent(999, TRANSFORM), /missing required component/);
});

test('scene manager pushes, suspends, pops and replaces with lifecycle hooks', () => {
  const log = [];
  const makeScene = (name) => ({
    enter: () => log.push(`${name}:enter`),
    exit: () => log.push(`${name}:exit`),
    update: (dt) => log.push(`${name}:update:${dt}`),
  });
  const manager = new SceneManager();
  const garden = makeScene('garden');
  const pause = makeScene('pause');

  manager.push(garden);
  manager.update(0.1);
  manager.push(pause); // garden suspended
  manager.update(0.1);
  manager.pop(); // garden re-entered
  manager.replace(makeScene('fishing'));
  manager.update(0.1);

  assert.deepEqual(log, [
    'garden:enter',
    'garden:update:0.1',
    'garden:exit',
    'pause:enter',
    'pause:update:0.1',
    'pause:exit',
    'garden:enter',
    'garden:exit',
    'fishing:enter',
    'fishing:update:0.1',
  ]);
  assert.equal(manager.depth, 1);
});

test('timer queue fires in delay order, respects cancel, and chains safely', () => {
  const queue = new TimerQueue();
  const fired = [];
  queue.after(0.3, () => fired.push('late'));
  queue.after(0.1, () => fired.push('early'));
  const cancelled = queue.after(0.1, () => fired.push('cancelled'));
  assert.equal(queue.cancel(cancelled), true);
  assert.equal(queue.cancel(9999), false);
  assert.equal(queue.pendingCount, 2);

  queue.update(0.05);
  assert.deepEqual(fired, []); // 0.05s accumulated < 0.1s delay
  queue.update(0.05);
  assert.deepEqual(fired, ['early']); // 0.1s accumulated reaches the delay
  queue.update(0.2);
  assert.deepEqual(fired, ['early', 'late']);
  assert.equal(queue.pendingCount, 0);

  // A callback scheduling another timer chains on the NEXT update, and a
  // callback can cancel a sibling that is due in the same tick.
  const chained = new TimerQueue();
  const order = [];
  chained.after(0, () => {
    order.push('first');
    chained.after(0, () => order.push('chained'));
    chained.cancel(sibling);
  });
  const sibling = chained.after(0, () => order.push('sibling'));
  chained.update(0.016);
  assert.deepEqual(order, ['first']);
  chained.update(0.016);
  assert.deepEqual(order, ['first', 'chained']);

  chained.after(5, () => order.push('never'));
  chained.clear();
  chained.update(10);
  assert.deepEqual(order, ['first', 'chained']);
});
