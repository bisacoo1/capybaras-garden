# Code Audit — Capybara's Garden

**Date:** 2026-12-31 · **Scope:** full repo, with extra attention to recent work
(opening sequence, New Year/gem economy, six new crops, swipeable inventory).
**Status:** report only — fixes to follow separately.

## Baseline health

| Check | Result |
|---|---|
| `tsc --noEmit` | ✅ clean |
| `npm run test:game` | ✅ 181/181 pass |
| `eslint .` | ⚠️ 3 problems in 3 files (was 14; refs fixes landed) |
| TODO / `@ts-ignore` / `as any` | ✅ none found |
| Interval cleanup | ✅ every `setInterval` has a matching `clearInterval` |
| SQL hygiene | ✅ all 19 tables have RLS enabled; every `SECURITY DEFINER` function sets `search_path` |

## Findings

### 🔴 High — verify before shipping anything

1. ~~**Two supabase migrations may not be applied in production.**~~
   ✅ **Resolved 2026-12-31** — owner confirmed both migrations applied
   (`202612310002_new_year_reward_amounts.sql` and `202612310003_new_crops.sql`).

2. ~~**Refs read during render (React Compiler lint) in 4 files.**~~
   ✅ **Fixed 2026-12-31** — SnowConfettiOverlay offset and MidnightCelebration
   simulation snapshots moved to state; FishingScreen rod art derives from
   `equippedRod` state; GardenScreen profile button inlined. Lint refs errors gone.

### 🟠 Medium

3. **Disabled exhaustive-deps in CrewPanel** (`CrewPanel.tsx:333,426`) and
   **FireworksEvent** (`FireworksEvent.tsx:197,429`). CrewPanel's realtime/chat
   effects capture values (`tab`, blocked ids, callbacks) with incomplete deps —
   classic stale-closure risk (e.g. chat messages filtered by an old tab/block
   list). Fireworks effects capture mount-time props with `[]` deps; probably
   benign (fire-and-forget), worth confirming.
   *Fix: widen deps or hoist values into refs deliberately.*

4. ~~**GardenCanvas re-renders 10×/second.**~~
   ✅ **Fixed 2026-12-31** — the 100 ms `sceneNow` clock now runs only while a
   ripe plot exists or a stage bounce is settling (<300 ms); idle garden = no
   periodic redraws. Sway/sparkle/bounce visuals unchanged (phases derive from
   absolute time).

5. **No tests for the boot/network/UI layer.** Rules modules are well covered
   (15 test files), but `bootLoader.ts`, `supabaseDatabase.ts` RPC wrappers,
   `OpeningSequence`'s component logic, and everything inline in
   `GardenScreen.tsx` (7,091 lines) have **zero automated tests** — these are
   exactly the areas that produced the loading-screen and save-gate bugs.
   *Fix: extract pure logic (boot phases, gift send flow, panel state) into
   testable modules; add tests for `accountSave` normalization edge cases
   (partially covered by accountSync.test.mjs).*

6. **Server doesn't validate `animalRequests[].crop`** (new field).
   `validate_player_save` checks quantity/nextRequestAt only, so a tampered save
   can set any crop string; rewards derive from `CROPS[crop]` client-side.
   The whole economy is client-authoritative by design (server only bounds
   ranges), so impact is limited to self-cheating — flagging for completeness.
   *Fix (optional): validate crop ∈ ten crops when quantity is present.*

7. **Intro shine sweep still Reanimated-driven** (`OpeningSequence.tsx`).
   Emblem/tagline now use RN Animated, but the Skia shine uses a Reanimated
   shared value. If Reanimated web animations freeze on mobile Safari, the
   shine simply won't sweep (cosmetic only). *Fix: verify on device; move to
   RN Animated → Skia derived value if frozen.*

### 🟡 Low / hygiene

8. **Lint baseline (3 remaining)** — unused var `FishingScreen.tsx:104`,
   unescaped apostrophe `GardenScreen.tsx:5046`, `setState` in effect
   `accountAuth.ts:25`. The refs/purity errors (finding 2) are fixed. If lint
   ever becomes a CI gate, these three would need attention first.*

9. **Dead assets:** 85 `.svg` files in `assets_new/` are referenced by **zero**
   code paths, and `tomato.png/.svg` exist with no tomato crop anywhere.
   No bundle impact (Metro only bundles referenced assets) — repo bloat only.

10. **Test-account privileges keyed on a username string** (`BRAD001`):
    `accountRules.ts:13` + `grantTestingCurrency` in `gameStore.ts`.
    Gating reads `player_profiles.username`; there's no reserved-name guard in
    signup. Safe as long as BRAD001 is your own pre-registered account and
    usernames are unique — *consider gating by user UUID instead, and removing
    `grantTestingCurrency` from prod builds.*

11. **Persist merge spreads raw saved state before sanitizers**
    (`gameStore.ts` merge: `...currentState, ...savedState, …sanitized fields`).
    Every current field is sanitized, but any *future* state field added without
    updating the merge will silently accept unvalidated persisted data.
    *Fix: sanitizer checklist comment, or invert: spread currentState only and
    assign sanitized fields explicitly.*

12. **Known polish gaps (not bugs):** friend-farm scene (`FarmLotScene`) shows
    new crops but no sway/sparkle/bounce; new crops never requested by animals
    until unlocked is by design, but Wen/Jen at level 1 both ask for carrots now
    (previously duck asked for locked strawberries — intentional fix).

13. **Balance note:** the thirds change makes original crops ripen ~33% faster
    (carrot 2 min → 80 s of watering). Intentional per spec; flagging so it's a
    conscious choice.

14. **`MidnightCelebration` calls `Date.now()` during render** (purity lint,
    `:130`) — impure render; harmless in this CSR app, but can cause the
    component to compute different values across re-renders.

## What's in good shape

- Save sanitization is thorough on **both** paths (zustand persist merge and
  cloud `normalizeGameSaveSnapshot`): every field falls back to a safe default,
  old saves gain 0 of each new crop, and the "never overwrite a failed local
  save — show Retry" contract holds.
- No hardcoded four-crop lists remain in TypeScript; all ten crops flow through
  `CROP_TYPES_LIST`/`CROPS`.
- Gift/collect RPCs use optimistic concurrency (`p_expected_save`) + row locks —
  sound pattern; client must sync before sending (it does).
- Interval/timer hygiene is clean repo-wide; no `console.log` leftovers; no
  `as any` escapes.
- Rules-layer test coverage is genuinely good (economy math, wardrobe currency,
  crew/friend-gift rules, garden camera/alerts, farm lot, opening rules).

## Suggested fix order (when ready)

1. ~~Confirm/apply migrations `202612310002` + `202612310003` in production.~~ ✅ Done.
2. ~~Burn down `react-hooks/refs` lint errors (finding 2).~~ ✅ Done.
3. CrewPanel deps audit (finding 3).
4. ~~Gate the 100 ms scene tick (finding 4).~~ ✅ Done.
5. Delete dead SVGs/tomato assets; decide on BRAD001 gating (findings 9–10).
6. Add tests for bootLoader/accountSave edge cases as time allows (finding 5).
