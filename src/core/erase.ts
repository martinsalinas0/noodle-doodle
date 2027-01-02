import { createId, createPen, PEN_WIDTH_SCALE } from "./elements";
import { boundsOf, expandRect, rectsOverlap } from "./geometry";
import { headOf, isLine, outerBounds, toWorld } from "./rotation";
import { bendOf, curveControl, endsOf, leanOf, MAX_CURVE, routeOf, routePath } from "./route";
import type { DoodleElement, LineElement, Point, Vec } from "./types";

/** Whether the eraser takes whole things, or only the parts that it touches. */
export type EraserMode = "whole" | "touched";

export const ERASER_MODES: readonly { value: EraserMode; name: string; label: string }[] = [
  { value: "whole", name: "Whole thing", label: "Erase the whole thing" },
  { value: "touched", name: "Only where I touch", label: "Erase only where I touch" },
];

export function parseEraserMode(value: string | null): EraserMode {
  return ERASER_MODES.find((mode) => mode.value === value)?.value ?? "whole";
}

/** The radius in screen pixels of the eraser when it only erases what it touches. */
export const ERASER_SIZES = [
  { name: "Small", value: 4 },
  { name: "Medium", value: 8 },
  { name: "Large", value: 16 },
  { name: "Extra large", value: 32 },
] as const;

export type EraserSize = (typeof ERASER_SIZES)[number]["value"];

export function parseEraserSize(value: string | null): EraserSize {
  return ERASER_SIZES.find((size) => String(size.value) === value)?.value ?? 8;
}

/** Part of a path. 1.5 is halfway between its second and third points. */
type Span = [from: number, to: number];

type PenElement = Extract<DoodleElement, { type: "pen" }>;

/**
 * Rubs out what a round eraser touches on its way between two points. Pen strokes, lines, and
 * arrows are cut into the pieces that are left. Everything else stays as it is, since part of a
 * shape or a picture isn't an element. Returns the same array if nothing was touched.
 */
export function eraseAlong(
  elements: readonly DoodleElement[],
  from: Vec,
  to: Vec,
  radius: number,
): readonly DoodleElement[] {
  let isChanged = false;
  const next = elements.flatMap((element) => {
    const pieces = cut(element, from, to, radius);
    if (!pieces) return [element];
    isChanged = true;
    return pieces;
  });
  return isChanged ? next : elements;
}

/** The pieces that are left, or null if the eraser missed. */
function cut(element: DoodleElement, from: Vec, to: Vec, radius: number): DoodleElement[] | null {
  if (element.locked || (element.type !== "pen" && !isLine(element))) return null;
  const thickness = element.strokeWidth * (element.type === "pen" ? PEN_WIDTH_SCALE : 1);
  const reach = radius + thickness / 2;
  // The head of an arrow sticks out of its bounds, but never further than it is long.
  const margin = reach + (element.type === "arrow" ? headSize(element) : 0);
  if (!rectsOverlap(expandRect(outerBounds(element), margin), boundsOf([from, to]))) return null;

  const path = (element.type === "pen" ? element.points : routePath(element)).map(
    (point): Point => ({ ...point, ...toWorld(element, point) }),
  );
  const isHeadTouched =
    element.type === "arrow" &&
    touchedSpans(headOf(element).map((point) => toWorld(element, point)), from, to, reach).length > 0;
  const touched = touchedSpans(path, from, to, reach);
  if (touched.length === 0 && !isHeadTouched) return null;

  const last = path.length - 1;
  return remainingSpans(touched, last)
    .map((span) => ({ span, points: slicePath(path, span) }))
    // Specks shorter than they are wide would only look like a mistake.
    .filter(({ points }) => touched.length === 0 || lengthOf(points) >= thickness)
    .map(({ span, points }, index) => {
      // The first piece stays the same element, and the others are new ones.
      const id = index === 0 ? element.id : createId();
      if (element.type === "pen") return penPiece({ ...element, id }, points);
      const keepsHead = element.type === "arrow" && span[1] === last && !isHeadTouched;
      return linePiece({ ...element, id }, span, points, keepsHead);
    });
}

function headSize(arrow: LineElement): number {
  const [side, tip] = headOf(arrow);
  return Math.hypot(side.x - tip.x, side.y - tip.y);
}

function penPiece(pen: PenElement, points: readonly Point[]): DoodleElement {
  // The points are already turned.
  const piece = { ...pen, ...createPen(pen, points) };
  delete piece.angle;
  return piece;
}

function linePiece(
  line: LineElement,
  [from, to]: Span,
  points: readonly Vec[],
  keepsHead: boolean,
): LineElement {
  const route = routeOf(line);
  const start = points[0] as Vec;
  const end = points.at(-1) as Vec;
  const bounds = boundsOf([start, end]);
  const piece: LineElement = {
    ...line,
    ...bounds,
    type: keepsHead ? "arrow" : "line",
    points: [
      { x: start.x - bounds.x, y: start.y - bounds.y },
      { x: end.x - bounds.x, y: end.y - bounds.y },
    ],
  };
  delete piece.startBinding;
  // A straight arrow still points the same way. Others would be bent again to fit.
  if (!keepsHead || route !== "straight") delete piece.endBinding;
  if (route === "curved") return { ...piece, ...curvePiece(line, from, to, start, end) };
  if (route === "elbow") {
    const [first, turn] = points as [Vec, Vec];
    delete piece.axis;
    delete piece.bend;
    if (points.length === 2) delete piece.route;
    else {
      const axis = Math.abs(turn.x - first.x) >= Math.abs(turn.y - first.y) ? "x" : "y";
      piece.axis = axis;
      const room = end[axis] - start[axis];
      piece.bend = room === 0 ? 1 : clamp((turn[axis] - start[axis]) / room, 0, 1);
    }
  }
  return piece;
}

/** Bends a piece of a curve exactly like the part of the curve that it was. */
function curvePiece(
  line: LineElement,
  from: number,
  to: number,
  start: Vec,
  end: Vec,
): Pick<LineElement, "bend" | "lean"> {
  const [first, last] = endsOf(line);
  const control = curveControl(first, last, bendOf(line), leanOf(line));
  const steps = routePath(line).length - 1;
  const t = from / steps;
  const u = to / steps;
  const blend = (axis: "x" | "y") =>
    (1 - t) * (1 - u) * first[axis] +
    ((1 - t) * u + t * (1 - u)) * control[axis] +
    t * u * last[axis];
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const offX = blend("x") - (start.x + end.x) / 2;
  const offY = blend("y") - (start.y + end.y) / 2;
  const scale = 2 * (dx * dx + dy * dy);
  return {
    bend: clamp((offY * dx - offX * dy) / scale, -MAX_CURVE, MAX_CURVE),
    lean: clamp((offX * dx + offY * dy) / scale, -MAX_CURVE, MAX_CURVE),
  };
}

/** The parts of a path that are within `reach` of the way between two points, in order. */
function touchedSpans(path: readonly Vec[], from: Vec, to: Vec, reach: number): Span[] {
  const spans: Span[] = [];
  const segments = Math.max(1, path.length - 1);
  for (let index = 0; index < segments; index++) {
    const a = path[index] as Vec;
    const span = touchedPart(a, path[index + 1] ?? a, from, to, reach);
    if (!span) continue;
    const start = index + span[0];
    const end = index + span[1];
    const previous = spans.at(-1);
    if (previous && start <= previous[1]) previous[1] = end;
    else spans.push([start, end]);
  }
  return spans;
}

/**
 * Which part of the segment from `a` to `b` is touched, from 0 to 1. It is always in one piece,
 * since the area that a round eraser sweeps over has no dents.
 */
function touchedPart(a: Vec, b: Vec, from: Vec, to: Vec, reach: number): Span | null {
  const spans = [insideCircle(a, b, from, reach), insideCircle(a, b, to, reach)];
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length > 0) {
    // The straight part between the two ends, seen along the way the eraser moves.
    const x = (to.x - from.x) / length;
    const y = (to.y - from.y) / length;
    const along = (point: Vec) => (point.x - from.x) * x + (point.y - from.y) * y;
    const across = (point: Vec) => (point.y - from.y) * x - (point.x - from.x) * y;
    const inLength = insideRange(along(a), along(b), 0, length);
    const inWidth = insideRange(across(a), across(b), -reach, reach);
    if (inLength && inWidth) {
      spans.push([Math.max(inLength[0], inWidth[0]), Math.min(inLength[1], inWidth[1])]);
    }
  }
  const found = spans.filter((span): span is Span => span !== null && span[0] <= span[1]);
  if (found.length === 0) return null;
  return [Math.min(...found.map(([start]) => start)), Math.max(...found.map(([, end]) => end))];
}

function insideCircle(a: Vec, b: Vec, center: Vec, radius: number): Span | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const x = a.x - center.x;
  const y = a.y - center.y;
  const lengthSquared = dx * dx + dy * dy;
  const outside = x * x + y * y - radius * radius;
  if (lengthSquared === 0) return outside <= 0 ? [0, 1] : null;
  const half = (x * dx + y * dy) / lengthSquared;
  const root = half * half - outside / lengthSquared;
  if (root < 0) return null;
  const start = Math.max(0, -half - Math.sqrt(root));
  const end = Math.min(1, -half + Math.sqrt(root));
  return start <= end ? [start, end] : null;
}

/** When a value that goes from `a` to `b` is between `min` and `max`. */
function insideRange(a: number, b: number, min: number, max: number): Span | null {
  if (a === b) return a >= min && a <= max ? [0, 1] : null;
  const t = (min - a) / (b - a);
  const u = (max - a) / (b - a);
  const start = Math.max(0, Math.min(t, u));
  const end = Math.min(1, Math.max(t, u));
  return start <= end ? [start, end] : null;
}

function remainingSpans(touched: readonly Span[], last: number): Span[] {
  if (touched.length === 0) return [[0, last]];
  const starts = [0, ...touched.map(([, end]) => end)];
  const ends = [...touched.map(([start]) => start), last];
  return starts
    .map((start, index): Span => [start, ends[index] as number])
    .filter(([start, end]) => end > start);
}

function slicePath(path: readonly Point[], [from, to]: Span): Point[] {
  const between = path.filter((_, index) => index > from && index < to);
  return [pointAt(path, from), ...between, pointAt(path, to)];
}

function pointAt(path: readonly Point[], position: number): Point {
  const index = Math.floor(position);
  const a = path[index] as Point;
  const b = path[index + 1];
  const t = position - index;
  if (!b || t === 0) return a;
  const blend = (from: number, to: number) => from + (to - from) * t;
  const point: Point = { x: blend(a.x, b.x), y: blend(a.y, b.y) };
  if (a.pressure !== undefined && b.pressure !== undefined) {
    point.pressure = blend(a.pressure, b.pressure);
  }
  return point;
}

function lengthOf(path: readonly Vec[]): number {
  return path.reduce((length, point, index) => {
    const last = path[index - 1] ?? point;
    return length + Math.hypot(point.x - last.x, point.y - last.y);
  }, 0);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
