// Capybara's Garden engine core.
//
// The pure simulation layer (math, loop, camera, animation, particles,
// world, scenes). No React Native imports here on purpose: this code runs
// under plain Node for tests, same as gameRules.ts / gardenCameraRules.ts.
// The single framework binding lives in ./useGameLoop.ts — import it
// directly when building a screen.
//
// Boundary rule: engine state is ephemeral runtime state (positions,
// velocities, particles). Persistent game state — coins, crops, unlocks,
// saves — stays in gameStore.ts. See GAME_ENGINE.md for the full picture.

export * from './math.ts';
export * from './loop.ts';
export * from './camera.ts';
export * from './animation.ts';
export * from './particles.ts';
export * from './world.ts';
export * from './scene.ts';
export * from './timer.ts';
