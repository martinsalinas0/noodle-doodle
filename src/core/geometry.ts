import type { Vec } from "./types";

export type Rect = { x: number; y: number; width: number; height: number };

const ARROW_HEAD_LENGTH = 18;
const ARROW_HEAD_ANGLE = Math.PI / 7;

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

export function rectContains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width &&
    b.x <= a.x + a.width &&
    a.y <= b.y + b.height &&
    b.y <= a.y + a.height
  );
}

export function expandRect(rect: Rect, margin: number): Rect {
  return {
    x: rect.x - margin,
    y: rect.y - margin,
    width: rect.width + margin * 2,
    height: rect.height + margin * 2,
  };
}

export function rectHasPoint(rect: Rect, { x, y }: Vec): boolean {
  return rectContains(rect, { x, y, width: 0, height: 0 });
}

/** Shortest distance from `point` to a chain of connected segments. */
export function distanceToPath(point: Vec, path: readonly Vec[]): number {
  let shortest = Infinity;
  path.forEach((from, index) => {
    const to = path[index + 1] ?? from;
    shortest = Math.min(shortest, distanceToSegment(point, from, to));
  });
  return shortest;
}

function distanceToSegment(point: Vec, from: Vec, to: Vec): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const along =
    lengthSquared === 0
      ? 0
      : ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared;
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(point.x - (from.x + t * dx), point.y - (from.y + t * dy));
}

/** The head of an arrow as a path: one side, the tip, the other side. */
export function arrowHead(start: Vec, end: Vec): [Vec, Vec, Vec] {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const size = Math.min(ARROW_HEAD_LENGTH, length / 2);
  const side = (offset: number): Vec => ({
    x: end.x - size * Math.cos(angle + offset),
    y: end.y - size * Math.sin(angle + offset),
  });
  return [side(-ARROW_HEAD_ANGLE), end, side(ARROW_HEAD_ANGLE)];
}
