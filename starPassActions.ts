import type { StarPassTaskAction } from './starPassRules';

type Listener = (action: StarPassTaskAction, count: number) => void;

let listener: Listener | null = null;

export const setStarPassActionListener = (next: Listener | null) => {
  listener = next;
};

// Gameplay actions call this fire-and-forget. The Star Pass store listens and
// batches the counts for the server (or applies them locally for guests).
export const recordStarPassAction = (action: StarPassTaskAction, count = 1) => {
  if (!Number.isFinite(count) || count <= 0) return;
  listener?.(action, count);
};
