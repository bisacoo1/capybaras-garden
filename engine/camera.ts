// Screen-space-agnostic 2D camera: converts between world coordinates
// (where gameplay lives — tiles, pixels, whatever the scene uses) and
// screen coordinates (where Skia draws).
//
// This generalizes the pattern already proven by gardenCameraRules.ts /
// useGardenCamera.ts (clamp to world bounds, deadzone follow) so new scenes
// don't re-implement it. The garden keeps its tile-based camera for now —
// it is tuned and tested; the engine camera is for new scenes, and the two
// can converge later behind the same interface.

import { clamp, damp, type Vec2 } from './math.ts';

export type WorldBounds = { minX: number; minY: number; maxX: number; maxY: number };

export type Camera2DOptions = {
  viewportWidth: number;
  viewportHeight: number;
  /** World point shown at the center of the screen. */
  center?: Vec2;
  /** Screen pixels per world unit. Default 1. */
  zoom?: number;
  bounds?: WorldBounds;
};

export class Camera2D {
  center: Vec2;
  zoom: number;
  viewportWidth: number;
  viewportHeight: number;
  bounds?: WorldBounds;

  constructor(options: Camera2DOptions) {
    this.viewportWidth = Math.max(1, options.viewportWidth);
    this.viewportHeight = Math.max(1, options.viewportHeight);
    this.center = options.center ?? { x: 0, y: 0 };
    this.zoom = options.zoom && options.zoom > 0 ? options.zoom : 1;
    this.bounds = options.bounds;
    this.clampToBounds();
  }

  setViewport(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.clampToBounds();
  }

  get visibleWorldWidth(): number {
    return this.viewportWidth / this.zoom;
  }

  get visibleWorldHeight(): number {
    return this.viewportHeight / this.zoom;
  }

  /** Visible world rectangle as bounds — handy for culling off-screen sprites. */
  get visibleRect(): WorldBounds {
    const halfW = this.visibleWorldWidth / 2;
    const halfH = this.visibleWorldHeight / 2;
    return {
      minX: this.center.x - halfW,
      minY: this.center.y - halfH,
      maxX: this.center.x + halfW,
      maxY: this.center.y + halfH,
    };
  }

  worldToScreen(point: Vec2): Vec2 {
    return {
      x: (point.x - this.center.x) * this.zoom + this.viewportWidth / 2,
      y: (point.y - this.center.y) * this.zoom + this.viewportHeight / 2,
    };
  }

  screenToWorld(point: Vec2): Vec2 {
    return {
      x: (point.x - this.viewportWidth / 2) / this.zoom + this.center.x,
      y: (point.y - this.viewportHeight / 2) / this.zoom + this.center.y,
    };
  }

  /** Keep the whole viewport inside the world when the world is larger. */
  clampToBounds(): void {
    if (!this.bounds) return;
    this.center.x = clampAxis(
      this.center.x,
      this.visibleWorldWidth,
      this.bounds.minX,
      this.bounds.maxX,
    );
    this.center.y = clampAxis(
      this.center.y,
      this.visibleWorldHeight,
      this.bounds.minY,
      this.bounds.maxY,
    );
  }

  panByScreenDelta(dx: number, dy: number): void {
    this.center.x -= dx / this.zoom;
    this.center.y -= dy / this.zoom;
    this.clampToBounds();
  }

  /**
   * Ease the camera so `target` sits inside a centered deadzone of
   * `deadzone` world units (either axis). The player can wander the deadzone
   * without the camera jittering — same trick useGardenCamera uses.
   */
  follow(target: Vec2, deadzone: Vec2, dt: number, lambda = 6): void {
    const excessX =
      Math.sign(target.x - this.center.x) *
      Math.max(0, Math.abs(target.x - this.center.x) - deadzone.x / 2);
    const excessY =
      Math.sign(target.y - this.center.y) *
      Math.max(0, Math.abs(target.y - this.center.y) - deadzone.y / 2);
    this.center.x = damp(this.center.x, this.center.x + excessX, lambda, dt);
    this.center.y = damp(this.center.y, this.center.y + excessY, lambda, dt);
    this.clampToBounds();
  }

  /** True when a world-space rect intersects what the screen can show. */
  isVisible(min: Vec2, max: Vec2): boolean {
    const view = this.visibleRect;
    return min.x <= view.maxX && max.x >= view.minX && min.y <= view.maxY && max.y >= view.minY;
  }
}

const clampAxis = (value: number, visibleSize: number, min: number, max: number): number => {
  const worldSize = max - min;
  if (visibleSize >= worldSize) return (min + max) / 2;
  if (!Number.isFinite(value)) return (min + max) / 2;
  return clamp(value, min + visibleSize / 2, max - visibleSize / 2);
};
