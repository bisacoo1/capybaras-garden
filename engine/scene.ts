// Scene stack — the way engines organize Garden / House / Fishing / menus.
//
// Capybara's Garden today navigates with a `screen` union in App.tsx plus
// in-screen modals. That works; scenes here are for what lives UNDER a
// screen: an engine-driven playfield (e.g. the fishing pond simulation) can
// push an overlay scene (pause, catch-celebration) without the screen
// knowing. Screens remain the router; scenes organize simulation.

export interface Scene {
  /** Called when the scene becomes active (pushed or uncovered). */
  enter?: () => void;
  /** Called when the scene stops being active (popped or replaced). */
  exit?: () => void;
  /** Advance the simulation by `dt` seconds (fixed step from GameLoop). */
  update: (dt: number) => void;
}

export class SceneManager {
  private stack: Scene[] = [];

  get current(): Scene | undefined {
    return this.stack[this.stack.length - 1];
  }

  get depth(): number {
    return this.stack.length;
  }

  push(scene: Scene): void {
    this.current?.exit?.();
    this.stack.push(scene);
    scene.enter?.();
  }

  /** Remove the active scene and re-enter the one beneath, if any. */
  pop(): Scene | undefined {
    const active = this.stack.pop();
    if (!active) return undefined;
    active.exit?.();
    this.current?.enter?.();
    return active;
  }

  replace(scene: Scene): void {
    const active = this.stack.pop();
    active?.exit?.();
    this.stack.push(scene);
    scene.enter?.();
  }

  /** Update only the top scene. Lower scenes are suspended, not simulated. */
  update(dt: number): void {
    this.current?.update(dt);
  }

  clear(): void {
    while (this.stack.length > 0) this.pop();
  }
}
