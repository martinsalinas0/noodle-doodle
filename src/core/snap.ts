import { boundsOf, type Rect } from "./geometry";
import { isLine } from "./rotation";
import type { ResizeHandleId } from "./transform";
import type { DoodleElement, Vec } from "./types";

/** A line to show where things line up, in world coordinates. */
export type Guide = { from: Vec; to: Vec };
export type Snap = { delta: Vec; guides: Guide[] };

type Axis = "x" | "y";

const ROUNDING = 1e-6;

/** Sketched lines have no edges that anyone would line something up with. */
export function canAlign(element: DoodleElement): boolean {
  const { type } = element;
  if (type === "text") return element.containerId === undefined;
  return !isLine(element) && type !== "pen";
}

/**
 * Adjusts a move so that an edge or the middle of `moving` lines up with one of `others`, if
 * that takes less than `reach`. Each direction snaps by itself.
 */
export function snapMove(moving: Rect, others: readonly Rect[], delta: Vec, reach: number): Snap {
  const moved = { ...moving, x: moving.x + delta.x, y: moving.y + delta.y };
  const snapped = {
    x: delta.x + nudge(linesOf(moved, "x"), others, "x", reach),
    y: delta.y + nudge(linesOf(moved, "y"), others, "y", reach),
  };
  const final = { ...moving, x: moving.x + snapped.x, y: moving.y + snapped.y };
  return {
    delta: snapped,
    guides: [
      ...guidesFor(final, linesOf(final, "x"), others, "x"),
      ...guidesFor(final, linesOf(final, "y"), others, "y"),
    ],
  };
}

/** The same for dragging a resize handle, where only the dragged sides move. */
export function snapResize(
  bounds: Rect,
  others: readonly Rect[],
  handle: ResizeHandleId,
  delta: Vec,
  reach: number,
): Snap {
  const { x, y, width, height } = bounds;
  const sideX = handle.includes("w") ? x : handle.includes("e") ? x + width : null;
  const sideY = handle.includes("n") ? y : handle.includes("s") ? y + height : null;
  const snapped = {
    x: sideX === null ? delta.x : delta.x + nudge([sideX + delta.x], others, "x", reach),
    y: sideY === null ? delta.y : delta.y + nudge([sideY + delta.y], others, "y", reach),
  };
  const fixed = { x: handle.includes("w") ? x + width : x, y: handle.includes("n") ? y + height : y };
  const final = boundsOf([
    fixed,
    {
      x: sideX === null ? x + width : sideX + snapped.x,
      y: sideY === null ? y + height : sideY + snapped.y,
    },
  ]);
  return {
    delta: snapped,
    guides: [
      ...(sideX === null ? [] : guidesFor(final, [sideX + snapped.x], others, "x")),
      ...(sideY === null ? [] : guidesFor(final, [sideY + snapped.y], others, "y")),
    ],
  };
}

/** Both edges and the middle. */
function linesOf(rect: Rect, axis: Axis): [number, number, number] {
  const start = rect[axis];
  const size = axis === "x" ? rect.width : rect.height;
  return [start, start + size / 2, start + size];
}

/** The smallest shift that lines anything up, or 0 if nothing is within reach. */
function nudge(lines: number[], others: readonly Rect[], axis: Axis, reach: number): number {
  let best: number | null = null;
  for (const other of others) {
    for (const target of linesOf(other, axis)) {
      for (const line of lines) {
        const shift = target - line;
        if (Math.abs(shift) <= reach && (best === null || Math.abs(shift) < Math.abs(best))) {
          best = shift;
        }
      }
    }
  }
  return best ?? 0;
}

/** One guide per lined-up position, reaching across everything that shares it. */
function guidesFor(rect: Rect, lines: number[], others: readonly Rect[], axis: Axis): Guide[] {
  const across = axis === "x" ? "y" : "x";
  const guides: Guide[] = [];
  for (const line of new Set(lines)) {
    const aligned = others.filter((other) =>
      linesOf(other, axis).some((target) => Math.abs(target - line) < ROUNDING),
    );
    if (aligned.length === 0) continue;
    const ends = [rect, ...aligned].flatMap((item) => {
      const [start, , end] = linesOf(item, across);
      return [start, end];
    });
    const point = (along: number): Vec =>
      axis === "x" ? { x: line, y: along } : { x: along, y: line };
    guides.push({ from: point(Math.min(...ends)), to: point(Math.max(...ends)) });
  }
  return guides;
}
