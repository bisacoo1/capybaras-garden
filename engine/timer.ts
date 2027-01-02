// Delayed-callback scheduler driven by the game loop's fixed dt.
//
// Screens today chain `setTimeout` sequences (cast animation → waiting →
// bite window → escape…). Those keep firing while the game is paused or the
// tab is backgrounded. A TimerQueue instead advances only when the loop
// updates, so pause freezes every sequence together; unmount simply drops
// the queue (call clear(), or let it be garbage-collected with the screen).
//
// Scheduling from inside a callback is safe: timers created mid-update
// start counting from the NEXT update, they never fire in the same tick.

export type TimerHandle = number;

type ScheduledTimer = {
  id: TimerHandle;
  remaining: number;
  callback: () => void;
  cancelled: boolean;
};

// Absorbs float residue when delays are accumulated in 1/60 steps
// (e.g. 1.3s == 78 steps lands a hair above/below the exact boundary).
const DUE_EPSILON = 1e-9;

export class TimerQueue {
  private timers: ScheduledTimer[] = [];
  private nextId = 1;

  /** Schedule `callback` to run after `delaySeconds` of loop time. */
  after(delaySeconds: number, callback: () => void): TimerHandle {
    const timer: ScheduledTimer = {
      id: this.nextId,
      remaining: Math.max(0, delaySeconds),
      callback,
      cancelled: false,
    };
    this.nextId += 1;
    this.timers.push(timer);
    return timer.id;
  }

  /** Prevent a scheduled callback from firing. Returns false if unknown/fired. */
  cancel(handle: TimerHandle): boolean {
    const timer = this.timers.find((t) => t.id === handle);
    if (!timer) return false;
    timer.cancelled = true;
    return true;
  }

  get pendingCount(): number {
    return this.timers.filter((t) => !t.cancelled).length;
  }

  /** Drop every pending timer (screen unmount). */
  clear(): void {
    this.timers.length = 0;
  }

  /** Advance all timers by dt seconds; fire those that come due, in schedule order. */
  update(dt: number): void {
    const step = Math.max(0, dt);
    for (const timer of this.timers) {
      if (!timer.cancelled) timer.remaining -= step;
    }
    const due = this.timers.filter(
      (t) => !t.cancelled && t.remaining <= DUE_EPSILON,
    );
    if (due.length === 0) {
      // Sweep cancelled timers opportunistically so the list can't grow stale.
      if (this.timers.some((t) => t.cancelled)) {
        this.timers = this.timers.filter((t) => !t.cancelled);
      }
      return;
    }
    for (const timer of due) {
      // An earlier callback in this same tick may cancel a later one, so
      // due timers stay findable (and cancellable) until after firing.
      if (!timer.cancelled) timer.callback();
    }
    const dueSet = new Set(due);
    this.timers = this.timers.filter((t) => !dueSet.has(t) && !t.cancelled);
  }
}
