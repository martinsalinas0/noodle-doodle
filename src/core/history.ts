export const MAX_HISTORY = 100;

/** Snapshots on either side of the present one. The newest past and nearest future come last. */
export type History<T> = { past: readonly T[]; future: readonly T[] };

/** The snapshot to show after stepping, along with the updated history. */
export type HistoryStep<T> = { present: T; history: History<T> };

export const EMPTY_HISTORY: History<never> = { past: [], future: [] };

/** Call when a new action replaces `previous`. Anything that was undone can't be redone after. */
export function recordHistory<T>(history: History<T>, previous: T): History<T> {
  return { past: [...history.past, previous].slice(-MAX_HISTORY), future: [] };
}

export function undoHistory<T>({ past, future }: History<T>, present: T): HistoryStep<T> | null {
  if (past.length === 0) return null;
  return {
    present: past[past.length - 1] as T,
    history: { past: past.slice(0, -1), future: [...future, present] },
  };
}

export function redoHistory<T>({ past, future }: History<T>, present: T): HistoryStep<T> | null {
  if (future.length === 0) return null;
  return {
    present: future[future.length - 1] as T,
    history: { past: [...past, present], future: future.slice(0, -1) },
  };
}
