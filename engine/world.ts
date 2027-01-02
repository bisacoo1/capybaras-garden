// Tiny entity-component world ("ECS-lite") for a scene's ephemeral actors:
// the wandering capybara, animals, falling leaves, fishing bobber physics.
//
// Deliberate boundary: this world holds RUNTIME state only (positions,
// velocities, animation cursors). It is never persisted. The save game —
// coins, crops, unlocks, orders — stays in gameStore.ts (Zustand +
// AsyncStorage/Supabase), exactly as today. Each frame a scene may read
// store state and mirror what it needs into components; it must never write
// economy decisions from here. That keeps the proven save/sync path intact
// while scenes get a fast, allocation-light simulation space.
//
// Components are plain objects keyed by string name. Systems are plain
// functions (world, dt) => void run in registration order each update.

import type { Vec2 } from './math.ts';

export type EntityId = number;

export type System = (world: World, dt: number) => void;

export type Transform = Vec2 & { width?: number; height?: number };
export type Velocity = Vec2;

export const TRANSFORM = 'transform';
export const VELOCITY = 'velocity';

type ComponentMap = Map<string, unknown>;

export class World {
  private nextId = 1;
  private readonly entities = new Map<EntityId, ComponentMap>();
  private readonly systems: System[] = [];

  /** Create an entity, optionally seeding components from a record. */
  spawn<T extends Record<string, unknown>>(components?: T): EntityId {
    const id = this.nextId;
    this.nextId += 1;
    const map: ComponentMap = new Map();
    if (components) {
      for (const [name, value] of Object.entries(components)) map.set(name, value);
    }
    this.entities.set(id, map);
    return id;
  }

  despawn(id: EntityId): boolean {
    return this.entities.delete(id);
  }

  has(id: EntityId): boolean {
    return this.entities.has(id);
  }

  get size(): number {
    return this.entities.size;
  }

  addComponent<T>(id: EntityId, name: string, component: T): void {
    this.entities.get(id)?.set(name, component);
  }

  getComponent<T>(id: EntityId, name: string): T | undefined {
    return this.entities.get(id)?.get(name) as T | undefined;
  }

  hasComponent(id: EntityId, name: string): boolean {
    return this.entities.get(id)?.has(name) ?? false;
  }

  removeComponent(id: EntityId, name: string): boolean {
    return this.entities.get(id)?.delete(name) ?? false;
  }

  /** Typing helper: fetch a component or throw (for system authors). */
  requireComponent<T>(id: EntityId, name: string): T {
    const component = this.getComponent<T>(id, name);
    if (component === undefined) {
      throw new Error(`Entity ${id} is missing required component "${name}"`);
    }
    return component;
  }

  /** Snapshot of entity ids having ALL named components (safe to mutate during iteration). */
  query(...componentNames: string[]): EntityId[] {
    const result: EntityId[] = [];
    for (const [id, components] of this.entities) {
      if (componentNames.every((name) => components.has(name))) result.push(id);
    }
    return result;
  }

  addSystem(system: System): void {
    this.systems.push(system);
  }

  /** Run every registered system once, in registration order. */
  update(dt: number): void {
    for (const system of this.systems) system(this, dt);
  }

  clear(): void {
    this.entities.clear();
  }
}

/** Built-in system: integrate velocity into transform for every moving entity. */
export const movementSystem: System = (world, dt) => {
  for (const id of world.query(TRANSFORM, VELOCITY)) {
    const transform = world.requireComponent<Transform>(id, TRANSFORM);
    const velocity = world.requireComponent<Velocity>(id, VELOCITY);
    transform.x += velocity.x * dt;
    transform.y += velocity.y * dt;
  }
};

type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

/**
 * Built-in system: keep entities inside world bounds by clamping position
 * and reflecting velocity (bounce). Point-based; entities are treated as
 * points at their transform origin.
 */
export const createBoundsSystem = (bounds: Bounds): System => (world) => {
  for (const id of world.query(TRANSFORM, VELOCITY)) {
    const transform = world.requireComponent<Transform>(id, TRANSFORM);
    const velocity = world.requireComponent<Velocity>(id, VELOCITY);
    if (transform.x < bounds.minX) {
      transform.x = bounds.minX;
      velocity.x = Math.abs(velocity.x);
    } else if (transform.x > bounds.maxX) {
      transform.x = bounds.maxX;
      velocity.x = -Math.abs(velocity.x);
    }
    if (transform.y < bounds.minY) {
      transform.y = bounds.minY;
      velocity.y = Math.abs(velocity.y);
    } else if (transform.y > bounds.maxY) {
      transform.y = bounds.maxY;
      velocity.y = -Math.abs(velocity.y);
    }
  }
};
