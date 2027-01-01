import type { Vec } from "./types";

export type Rect = { x: number; y: number; width: number; height: number };

/** The smallest rectangle containing every point. Width and height are never negative. */
export function boundsOf(points: readonly Vec[]): Rect {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const { x, y } of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  if (left > right) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Moves `end` so that it and `start` are opposite corners of a square. */
export function constrainToSquare(start: Vec, end: Vec): Vec {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: start.x + (dx < 0 ? -side : side),
    y: start.y + (dy < 0 ? -side : side),
  };
}

/** Rotates `end` around `start` to the nearest multiple of 45 degrees, keeping the length. */
export function constrainTo45Degrees(start: Vec, end: Vec): Vec {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const step = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const angle = step * (Math.PI / 4);
  // Exact zeros on the axes, where sin and cos would leave rounding noise.
  return {
    x: start.x + (Math.abs(step) === 2 ? 0 : Math.cos(angle) * length),
    y: start.y + (step % 4 === 0 ? 0 : Math.sin(angle) * length),
  };
}
