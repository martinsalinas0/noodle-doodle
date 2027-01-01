import type { Size, Vec } from "./types";

export type Rect = { x: number; y: number; width: number; height: number };

const ARROW_HEAD_LENGTH = 18;
const ARROW_HEAD_ANGLE = Math.PI / 7;
/** Enough straight pieces that even a huge ellipse is followed closely. */
const ELLIPSE_STEPS = 128;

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

/**
 * The head of an arrow that arrives from `start`, as a path: one side, the tip, the other side.
 * `length` is that of the whole arrow, since short ones get a smaller head.
 */
export function arrowHead(
  start: Vec,
  end: Vec,
  length = Math.hypot(end.x - start.x, end.y - start.y),
): [Vec, Vec, Vec] {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const size = Math.min(ARROW_HEAD_LENGTH, length / 2);
  const side = (offset: number): Vec => ({
    x: end.x - size * Math.cos(angle + offset),
    y: end.y - size * Math.sin(angle + offset),
  });
  return [side(-ARROW_HEAD_ANGLE), end, side(ARROW_HEAD_ANGLE)];
}

/** Anything that isn't an ellipse or a diamond counts as a rectangle. */
type OutlineType = "ellipse" | "diamond" | (string & {});

/** The closed outline of a shape whose top-left corner is at (0, 0). */
export function outlineOf(type: OutlineType, { width, height }: Size): Vec[] {
  if (type === "ellipse") {
    return Array.from({ length: ELLIPSE_STEPS + 1 }, (_, step) => {
      const angle = (step / ELLIPSE_STEPS) * 2 * Math.PI;
      return {
        x: (width / 2) * (1 + Math.cos(angle)),
        y: (height / 2) * (1 + Math.sin(angle)),
      };
    });
  }
  const corners =
    type === "diamond"
      ? diamondCorners({ width, height })
      : [
          { x: 0, y: 0 },
          { x: width, y: 0 },
          { x: width, y: height },
          { x: 0, y: height },
        ];
  return [...corners, corners[0] as Vec];
}

/** Top, right, bottom, left. */
export function diamondCorners({ width, height }: Size): Vec[] {
  return [
    { x: width / 2, y: 0 },
    { x: width, y: height / 2 },
    { x: width / 2, y: height },
    { x: 0, y: height / 2 },
  ];
}

/**
 * How far `point` is from the middle of a shape at (0, 0), as a fraction of the way to its
 * outline. Exactly 1 on the outline, less inside, more outside.
 */
export function reachWithin(type: OutlineType, { width, height }: Size, point: Vec): number {
  if (width === 0 || height === 0) return Infinity;
  const x = Math.abs((2 * point.x) / width - 1);
  const y = Math.abs((2 * point.y) / height - 1);
  if (type === "ellipse") return Math.hypot(x, y);
  return type === "diamond" ? x + y : Math.max(x, y);
}

export function isInsideShape(type: OutlineType, size: Size, point: Vec): boolean {
  return reachWithin(type, size, point) <= 1;
}

/** Where the way from one point to another first crosses a path, or null if it never does. */
export function firstCrossing(from: Vec, to: Vec, path: readonly Vec[]): Vec | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let nearest = Infinity;
  for (let index = 1; index < path.length; index++) {
    const a = path[index - 1] as Vec;
    const b = path[index] as Vec;
    const edgeX = b.x - a.x;
    const edgeY = b.y - a.y;
    const cross = dx * edgeY - dy * edgeX;
    if (cross === 0) continue;
    const along = ((a.x - from.x) * edgeY - (a.y - from.y) * edgeX) / cross;
    const onEdge = ((a.x - from.x) * dy - (a.y - from.y) * dx) / cross;
    if (along >= 0 && along <= 1 && onEdge >= 0 && onEdge <= 1) nearest = Math.min(nearest, along);
  }
  return nearest === Infinity ? null : { x: from.x + dx * nearest, y: from.y + dy * nearest };
}
