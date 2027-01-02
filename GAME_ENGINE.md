# Game engine decision

**Recommendation: keep Expo / React Native + Skia, and grow the engine we
just added in `engine/` — don't migrate to Unity, Godot, Phaser or PixiJS.**

## Where the game stands today

Capybara's Garden is a 36k-line Expo/React Native app (SDK 58) whose
"engine" was spread across screens, re-invented per feature:

| Concern | Current home | Engine equivalent |
|---|---|---|
| Rendering | `@shopify/react-native-skia` Canvas in Garden/FarmLot/House screens | GPU canvas — already engine-grade |
| Game rules | pure `*Rules.ts` modules + Zustand `gameStore.ts` | simulation layer, ~16 test suites |
| Camera | `gardenCameraRules.ts` + `useGardenCamera.ts` | tile-tuned, tested |
| Main loop | **each screen its own**: RAF in GardenScreen, `setInterval` 50ms in FishingScreen, 33ms in MidnightCelebration | inconsistent speeds/effects per screen |
| Sprites/particles | ad-hoc arrays + intervals per screen (MidnightCelebration sparks…) | untested, duplicated |

What's missing isn't a renderer — it's the shared simulation plumbing every
engine provides. That's what `engine/` now supplies. Skia *is* our renderer
(the same job PixiJS's WebGL renderer does, running natively on RN and web).

## Engines considered

| Engine | Fit for this codebase | Verdict |
|---|---|---|
| **Stay + `engine/` core (chosen)** | Zero migration. Reuses Skia art pipeline, Zustand save, Supabase accounts/friends/crew, StarPass, all panels/UI. New code is pure TS, Node-tested like the rules modules. | ✅ Adopt incrementally |
| PixiJS (rendering only) | Fast WebGL, but on RN it needs react-native-web or a WebView; Skia already renders sprites/atlases at native speed (FarmLotScene draws 100s of tiles via Skia Atlas). Would add a second renderer for no gain. | ❌ Redundant |
| Phaser 3 | Great 2D framework/editor story, but web-first: in Expo it means a WebView game inside the RN shell — double runtime, awkward save/auth/UI bridging, touch/perf caveats. Only wins if we go web-only. | ❌ Only for a web spinoff |
| Cocos Creator | Solid mobile 2D + TS, but a full engine swap: new build/store pipeline, all React UI panels (Crew/Friends/Account/StarPass, ~8k lines) rewritten. | ❌ Rewrite cost |
| Godot 4 | Excellent free 2D engine, but GDScript/C# rewrite of everything, including the economy/save rules we have tested in TS. | ❌ Rewrite cost |
| Unity | Overkill for a cozy 2D farming sim; heavy builds, licensing, total rewrite. | ❌ Overkill |
| Defold | Lightweight but Lua — same rewrite problem. | ❌ Rewrite cost |

The deciding fact: this game's value lives in its *systems and content*
(crops, wardrobe, fishing, crew, star pass, seasonal events, Supabase sync)
and its React UI — all proven and tested. A conventional engine swap throws
that away to gain a scene editor we don't yet need. The incremental core
gets the wins (consistent timing, reusable particles/camera/animation)
without touching saves or shipping pipeline.

## What was added (`engine/`)

Pure TypeScript core — no React Native imports, unit-tested in Node like
`gameRules.ts` (see `engine.test.mjs`, wired into `npm run test:game`):

| File | Provides |
|---|---|
| `math.ts` | Vec2 ops, `damp` (frame-rate independent smoothing), seeded RNG |
| `loop.ts` | Fixed-timestep `GameLoop` (60Hz sim, render `alpha`, spiral-of-death clamp, pause/resume) |
| `camera.ts` | `Camera2D`: world↔screen, bounds clamp, deadzone follow (generalizes the garden camera pattern) |
| `animation.ts` | `Animator`: loop / once / pingpong sprite clips |
| `particles.ts` | Pooled `ParticleSystem`: bursts, gravity/drag, capped & seeded |
| `world.ts` | ECS-lite `World`: entities, components, systems, movement + bounds systems |
| `scene.ts` | `SceneManager` stack (`push`/`pop`/`replace`) for in-screen overlays |
| `useGameLoop.ts` | The one React binding: drives a loop from RAF, stops on unmount |

**Boundary rule (important):** engine state is *ephemeral runtime state*
(positions, velocities, particles, camera) and is **never persisted**.
Coins, crops, unlocks and saves remain owned by `gameStore.ts` + Supabase,
exactly as today. Scenes read store state each tick if they need it; they
never make economy decisions from the world.

## Try it

`EngineDemo.tsx` is a self-contained scene (Cappy wanders a 1600×900 world,
camera follows, tap = sparkle burst + he trots to the tap). It's **not**
linked from navigation yet. To mount it temporarily, render it from the
garden screen state in `App.tsx`:

```tsx
import EngineDemo from './EngineDemo';
// …in App's render, inside the main container:
<EngineDemo width={width} height={height} />
```

Run `npx expo start` and open the app (web works too via Skia Web).

## Adoption roadmap (small, reversible steps)

1. **Pilot FishingScreen — ✅ done.** The screen's four ad-hoc clocks
   (50ms shadow tick, 50ms struggle countdown, 16ms marker interval, and the
   `setTimeout` chains) now run on one `useGameLoop` fixed step, a `World`
   for the drifting fish shadows, an `Animator` for the bobber ripple, a
   `TimerQueue` (`engine/timer.ts`) for cast/bite/message sequences, and
   `ParticleSystem` splash droplets at the bobber (golden on rare catches).
   `fishingRules.ts`, `gameStore` actions, art, sounds and all timings are
   unchanged — same 420ms/880ms cast, 1s bite window, 3-hit/2-miss reel.
2. ~~**MidnightCelebration sparks → `ParticleSystem`**~~ — skipped: the
   fireworks event was deleted by the team, so there is nothing to migrate.
   (Note: `MidnightCelebration.tsx` and its GardenScreen wiring still exist
   on this branch, gated to New Year's Day only — remove separately if the
   leftovers should go too.)
3. **Garden ambience — ✅ done.** `GardenAmbience.tsx` is a pointer-transparent
   Skia overlay on the fixed loop: drifting pollen, falling leaves, and
   twinkling glints over ripe plots (golden-carrot plots glint gold), spawned
   only inside the visible world rect (`gardenAmbienceRules.ts`, tested).
   The existing ripe-sparkle sprites/sway in GardenCanvas are unchanged.
   (Night fireflies were tried and removed at the team's request; winter
   snowfall was also deliberately skipped — the winter theme is ending soon.)
   Evaluating `Camera2D` behind the tile camera stays deferred until a
   second camera consumer appears.
4. **Wake-up optimization** (later; first step ✅): the guard dog's 450ms
   animation clock in GardenCanvas now only runs while the dog is
   awake/barking or a golden carrot is ripe — a sleeping dog holds its pose
   instead of rebuilding the canvas ~2x/second forever. Snapshots publish per RAF tick
   (same snapshot pattern FishingScreen now uses). If profiling on low-end Android
   shows React re-render cost, move hot transforms to Skia runtime effects /
   Reanimated shared values — the simulation stays identical.

## When to revisit this decision

- A **web-only** spinoff wants an editor-driven pipeline → spike Phaser 3
  for *that* surface, keep this app.
- Feature work starts needing a **visual scene/timeline editor** the team
  iterates in daily → re-evaluate then, with the rules/store layer carried
  over as-is (it's engine-agnostic TS either way).

Either way, the `*Rules.ts` + store separation means a future engine swap
moves *presentation*, not the game itself.
