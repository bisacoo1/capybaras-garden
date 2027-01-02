// Pooled particle system — ripe sparkles, splash bursts, harvest pops,
// confetti. Replaces the ad-hoc {x,y,vx,vy,life} arrays each screen keeps
// (see MidnightCelebration sparks); one implementation, tuned in one place.
//
// Particles are plain data in world coordinates. The renderer decides how
// to draw them (Skia circles, sparkle images, confetti rects). `alpha` is
// precomputed per particle so fade-outs cost nothing at draw time.

import { createRng, rngRange, type Rng, type Vec2 } from './math.ts';

export type Particle = {
  position: Vec2;
  velocity: Vec2;
  /** Seconds remaining / total. Renderer fade = alpha. */
  life: number;
  maxLife: number;
  size: number;
  color: string;
  /** px/s^2 added to vy each second (positive falls down-screen). */
  gravity: number;
  /** Velocity retained per second (0..1-ish exponential drag). */
  drag: number;
  /** 0..1, derived from life — fade in the renderer. */
  alpha: number;
};

export type BurstOptions = {
  /** Particles per burst. */
  count: number;
  /** Initial speed range in world units/sec. */
  speed: [number, number];
  /** Lifetime range in seconds. */
  life: [number, number];
  /** Particle size range (renderer units). */
  size: [number, number];
  colors: readonly string[];
  /** Direction to aim. Default: full circle. */
  angle?: number;
  /** Cone half-width in radians around `angle`. Default PI (full circle). */
  spread?: number;
  gravity?: number;
  drag?: number;
};

export type ParticleSystemOptions = {
  /** Hard cap; bursts beyond the cap are dropped (oldest are never moved). */
  maxParticles?: number;
  /** Seed for reproducible bursts. Defaults to 1. */
  seed?: number;
};

export class ParticleSystem {
  private pool: Particle[] = [];
  private readonly maxParticles: number;
  private readonly rng: Rng;

  constructor(options: ParticleSystemOptions = {}) {
    this.maxParticles = options.maxParticles ?? 512;
    this.rng = createRng(options.seed ?? 1);
  }

  get count(): number {
    return this.pool.length;
  }

  /** Live particles (read-only view for renderers; copy if you must mutate). */
  get particles(): readonly Particle[] {
    return this.pool;
  }

  burst(at: Vec2, options: BurstOptions): void {
    const spread = options.spread ?? Math.PI;
    const baseAngle = options.angle ?? 0;
    for (let i = 0; i < options.count; i += 1) {
      if (this.pool.length >= this.maxParticles) return;
      const angle = baseAngle + rngRange(this.rng, -spread, spread);
      const speed = rngRange(this.rng, options.speed[0], options.speed[1]);
      const life = rngRange(this.rng, options.life[0], options.life[1]);
      this.pool.push({
        position: { x: at.x, y: at.y },
        velocity: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
        life,
        maxLife: life,
        size: rngRange(this.rng, options.size[0], options.size[1]),
        color:
          options.colors[Math.floor(this.rng() * options.colors.length)] ??
          options.colors[0] ??
          '#ffffff',
        gravity: options.gravity ?? 0,
        drag: options.drag ?? 0,
        alpha: 1,
      });
    }
  }

  update(dt: number): void {
    const step = Math.max(0, dt);
    for (let i = this.pool.length - 1; i >= 0; i -= 1) {
      const p = this.pool[i];
      p.life -= step;
      if (p.life <= 0) {
        this.pool.splice(i, 1);
        continue;
      }
      if (p.drag > 0) {
        const retain = Math.exp(-p.drag * step);
        p.velocity.x *= retain;
        p.velocity.y *= retain;
      }
      p.velocity.y += p.gravity * step;
      p.position.x += p.velocity.x * step;
      p.position.y += p.velocity.y * step;
      p.alpha = p.life / p.maxLife;
    }
  }

  clear(): void {
    this.pool.length = 0;
  }
}
