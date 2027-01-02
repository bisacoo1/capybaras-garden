// React binding for GameLoop — the only engine file that knows about React.
// Kept out of engine/index.ts so the pure core stays testable in Node.
//
// Typical screen wiring (mirrors the snapshot pattern already used by
// MidnightCelebration: simulate into refs, publish a snapshot for render):
//
//   const worldRef = useRef(createWorld());
//   const [frame, setFrame] = useState<Snapshot>(initial);
//   useGameLoop({
//     onUpdate: (dt) => worldRef.current.update(dt),
//     onRender: () => setFrame(snapshotOf(worldRef.current)),
//   });
//
// The loop is created and started in an effect (and stopped on unmount), so
// it always calls the LATEST handlers you pass: a ref is kept in sync from
// an effect, and fresh closures each render never restart the loop.

import { useEffect, useRef, useState } from 'react';
import { GameLoop } from './loop.ts';

export type UseGameLoopHandlers = {
  onUpdate: (dt: number) => void;
  onRender?: (alpha: number) => void;
};

export type UseGameLoopOptions = {
  /** Fixed simulation step in seconds. Default 1/60. */
  step?: number;
  /** Start paused (e.g. behind a menu). Default false. */
  paused?: boolean;
};

/**
 * Returns the running loop handle (null until the mounting effect runs),
 * e.g. to pause()/resume() from UI events.
 */
export function useGameLoop(
  handlers: UseGameLoopHandlers,
  options: UseGameLoopOptions = {},
): GameLoop | null {
  const handlersRef = useRef(handlers);
  const [loop, setLoop] = useState<GameLoop | null>(null);
  const step = options.step;
  const paused = options.paused ?? false;

  // Keep the handler ref pointing at the latest render's closures.
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const created = new GameLoop({
      step,
      onUpdate: (dt) => handlersRef.current.onUpdate(dt),
      onRender: (alpha) => handlersRef.current.onRender?.(alpha),
    });
    if (paused) created.pause();
    setLoop(created);
    created.start();
    return () => {
      created.stop();
      setLoop(null);
    };
  }, [paused, step]);

  return loop;
}
