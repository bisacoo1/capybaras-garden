// Fixed-timestep game loop — the heartbeat every scene shares.
//
// Why fixed timestep: GardenScreen (requestAnimationFrame), FishingScreen
// (setInterval 50ms) and MidnightCelebration (setInterval 33ms) each invented
// their own clock, so movement speed, fishing struggle and particle gravity
// all depend on how often a timer happened to fire. Here simulation always
// advances in `step` increments (default 1/60s) no matter the display's
// refresh rate; leftover time is handed to onRender as `alpha` (0..1) for
// render interpolation. A long stall (tab switch, GC pause) is clamped to
// `maxFrameTime` so the accumulator can never spiral into hundreds of
// catch-up steps ("spiral of death").
//
// The clock is injected: `frame(nowMs)` takes the timestamp, which makes the
// loop fully deterministic to test in Node — see engine.test.mjs.

const STEP_EPSILON = 1e-9;

export type LoopHandlers = {
  /** Advance the simulation by exactly `step` seconds. */
  onUpdate: (dt: number) => void;
  /** Draw. `alpha` is the fraction of a step accumulated since the last update. */
  onRender?: (alpha: number) => void;
};

export type GameLoopOptions = LoopHandlers & {
  /** Simulation step in seconds. Default 1/60. */
  step?: number;
  /** Longest single frame credited to the accumulator. Default 0.25s. */
  maxFrameTime?: number;
};

export class GameLoop {
  readonly step: number;
  readonly maxFrameTime: number;
  private readonly onUpdate: (dt: number) => void;
  private readonly onRender?: (alpha: number) => void;

  private accumulator = 0;
  private lastTimeMs: number | null = null;
  private paused = false;
  private running = false;
  private rafId: number | null = null;

  /** Total fixed updates simulated since construction/start. */
  updateCount = 0;
  /** Total renders since construction/start. */
  renderCount = 0;

  constructor(options: GameLoopOptions) {
    this.step = options.step ?? 1 / 60;
    this.maxFrameTime = options.maxFrameTime ?? 0.25;
    this.onUpdate = options.onUpdate;
    this.onRender = options.onRender;
  }

  get isRunning(): boolean {
    return this.running;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  /** Fraction of a step buffered right now (render interpolation factor). */
  get alpha(): number {
    return this.step > 0 ? this.accumulator / this.step : 0;
  }

  /**
   * Advance by one display frame stamped `nowMs` (performance.now()-style).
   * Returns how many fixed updates ran. Safe to call directly in tests.
   */
  frame(nowMs: number): number {
    if (this.lastTimeMs === null) {
      this.lastTimeMs = nowMs;
      this.render(0);
      return 0;
    }
    const deltaSeconds = Math.min(
      Math.max(0, (nowMs - this.lastTimeMs) / 1000),
      this.maxFrameTime,
    );
    this.lastTimeMs = nowMs;
    if (this.paused) {
      this.render(0);
      return 0;
    }

    this.accumulator += deltaSeconds;
    let steps = 0;
    // Epsilon: summed frame deltas land a hair under exact step multiples
    // (0.29999999999999993 vs 0.3), which would eat one update per boundary.
    while (this.accumulator >= this.step - STEP_EPSILON) {
      this.onUpdate(this.step);
      this.updateCount += 1;
      steps += 1;
      this.accumulator -= this.step;
      if (Math.abs(this.accumulator) < STEP_EPSILON) this.accumulator = 0;
    }
    this.render(this.alpha);
    return steps;
  }

  /** Run exactly one fixed update immediately (pause menus, tests, tooling). */
  stepOnce(): void {
    this.onUpdate(this.step);
    this.updateCount += 1;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    // Drop the paused duration instead of simulating it all at once.
    this.lastTimeMs = null;
    this.paused = false;
  }

  /** Start driving frame() from requestAnimationFrame (RN + web both have it). */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = null;
    const tick = (nowMs: number) => {
      if (!this.running) return;
      this.frame(nowMs);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTimeMs = null;
    this.accumulator = 0;
  }

  private render(alpha: number): void {
    this.renderCount += 1;
    this.onRender?.(alpha);
  }
}
