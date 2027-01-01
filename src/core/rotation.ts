import { arrowHead, boundsOf, type Rect } from "./geometry";
import { routePath } from "./route";
import type { DoodleElement, LineElement, Vec } from "./types";

/** Angles closer to zero than this are only rounding noise. */
const SMALLEST_ANGLE = 1e-9;

export function rotatePoint(point: Vec, center: Vec, angle: number): Vec {
  if (angle === 0) return { x: point.x, y: point.y };
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = point.x - center.x;
  const y = point.y - center.y;
  return { x: center.x + x * cos - y * sin, y: center.y + x * sin + y * cos };
}

export function centerOf({ x, y, width, height }: Rect): Vec {
  return { x: x + width / 2, y: y + height / 2 };
}

export function isLine(element: DoodleElement): element is LineElement {
  return element.type === "line" || element.type === "arrow";
}

/** In radians, clockwise. Lines turn by moving their ends instead. */
export function angleOf(element: DoodleElement): number {
  return element.angle ?? 0;
}

/** Keeps the angle within half a turn, and leaves it out entirely when there is none. */
export function withAngle<T extends DoodleElement>(element: T, angle: number): T {
  const turns = Math.round(angle / (2 * Math.PI));
  const next = { ...element, angle: angle - turns * 2 * Math.PI };
  if (Math.abs(next.angle) < SMALLEST_ANGLE) delete (next as DoodleElement).angle;
  return next;
}

/** From world coordinates to the element's own, where its box starts at (0, 0) and is level. */
export function toLocal(element: DoodleElement, point: Vec): Vec {
  const level = rotatePoint(point, centerOf(element), -angleOf(element));
  return { x: level.x - element.x, y: level.y - element.y };
}

export function toWorld(element: DoodleElement, { x, y }: Vec): Vec {
  return rotatePoint({ x: element.x + x, y: element.y + y }, centerOf(element), angleOf(element));
}

/** The level rectangle around an element as it looks, with its rotation and bends. */
export function outerBounds(element: DoodleElement): Rect {
  if (isLine(element)) {
    // Only curves reach outside the box of their ends.
    if (element.route !== "curved") return element;
    const { x, y, ...size } = boundsOf(routePath(element));
    return { ...size, x: element.x + x, y: element.y + y };
  }
  return rotatedBounds(element, angleOf(element));
}

/** The level rectangle around another one that is turned around its middle. */
export function rotatedBounds(rect: Rect, angle: number): Rect {
  if (angle === 0) return rect;
  const { x, y, width, height } = rect;
  const corners = [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
  return boundsOf(corners.map((corner) => rotatePoint(corner, centerOf(rect), angle)));
}

/**
 * After changing the box of a rotated element as if it were level, moves it so that whatever
 * stayed put in the box also stays put on the board. Its middle, which it turns around, moved.
 */
export function reanchor<T extends DoodleElement>(before: DoodleElement, after: T): T {
  const angle = angleOf(before);
  if (angle === 0) return after;
  const center = centerOf(after);
  const moved = rotatePoint(center, centerOf(before), angle);
  return { ...after, x: after.x + moved.x - center.x, y: after.y + moved.y - center.y };
}

/** The head of an arrow, relative to the element like its points. */
export function headOf(arrow: LineElement): [Vec, Vec, Vec] {
  const path = routePath(arrow);
  const end = path.at(-1) as Vec;
  const before = path.at(-2) as Vec;
  let length = 0;
  path.forEach((point, index) => {
    const last = path[index - 1];
    if (last) length += Math.hypot(point.x - last.x, point.y - last.y);
  });
  return arrowHead(before, end, length);
}
