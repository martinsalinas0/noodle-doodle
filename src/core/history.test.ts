import { describe, expect, it } from "vitest";
import {
  EMPTY_HISTORY,
  MAX_HISTORY,
  recordHistory,
  redoHistory,
  undoHistory,
  type History,
} from "./history";

/** The history after showing 0, 1, 2, ... up to `present`. */
function historyUpTo(present: number): History<number> {
  let history: History<number> = EMPTY_HISTORY;
  for (let value = 0; value < present; value++) history = recordHistory(history, value);
  return history;
}

describe("history", () => {
  it("steps back and forth through every snapshot", () => {
    let present = 3;
    let history = historyUpTo(present);
    for (const [step, expected] of [
      [undoHistory, 2],
      [undoHistory, 1],
      [redoHistory, 2],
      [undoHistory, 1],
      [undoHistory, 0],
      [redoHistory, 1],
      [redoHistory, 2],
      [redoHistory, 3],
    ] as const) {
      ({ present, history } = step(history, present)!);
      expect(present).toBe(expected);
    }
    expect(history).toEqual(historyUpTo(3));
  });

  it("has nothing to do at either end", () => {
    expect(undoHistory(EMPTY_HISTORY, 0)).toBeNull();
    expect(redoHistory(historyUpTo(3), 3)).toBeNull();
  });

  it("clears the redo stack on a new action", () => {
    const { present, history } = undoHistory(historyUpTo(3), 3)!;
    expect(history.future).toEqual([3]);
    expect(recordHistory(history, present)).toEqual({ past: [0, 1, 2], future: [] });
  });

  it("drops the oldest snapshots past the limit", () => {
    const { past } = historyUpTo(MAX_HISTORY + 5);
    expect(past).toHaveLength(MAX_HISTORY);
    expect(past[0]).toBe(5);
    expect(past.at(-1)).toBe(MAX_HISTORY + 4);
  });
});
