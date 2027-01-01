import type { LineElement, LineRoute, Vec } from "./types";

/** How far a curve bows out at first, as a fraction of the distance between its ends. */
const DEFAULT_CURVE = 0.2;
/** An elbow turns halfway at first. */
const DEFAULT_TURN = 0.5;
export const MAX_CURVE = 2;
/** Enough straight pieces that even a huge curve is followed closely. */
const CURVE_STEPS = 48;

export function routeOf(line: LineElement): LineRoute {
  return line.route ?? "straight";
}

export function bendOf(line: LineElement): number {
  return line.bend ?? (line.route === "elbow" ? DEFAULT_TURN : DEFAULT_CURVE);
}

export function leanOf(line: LineElement): number {
  return line.lean ?? 0;
}

/** Both ends in world coordinates. */
export function endsOf({ x, y, points }: LineElement): [Vec, Vec] {
  const [start, end] = points;
  return [
    { x: x + start.x, y: y + start.y },
    { x: x + end.x, y: y + end.y },
  ];
}

/** The point that pulls a curve toward it. The curve itself passes halfway to it. */
export function curveControl(start: Vec, end: Vec, bend: number, lean: number): Vec {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return {
    x: (start.x + end.x) / 2 + (dx * lean - dy * bend) * 2,
    y: (start.y + end.y) / 2 + (dy * lean + dx * bend) * 2,
  };
}

/** The direction in which an elbow leaves and arrives. */
function elbowAxis({ axis, points: [start, end] }: LineElement): "x" | "y" {
  return axis ?? (Math.abs(end.x - start.x) >= Math.abs(end.y - start.y) ? "x" : "y");
}

/** The whole way from start to end in straight pieces, relative to the element like `points`. */
export function routePath(line: LineElement): Vec[] {
  const [start, end] = line.points;
  const bend = bendOf(line);
  switch (routeOf(line)) {
    case "straight":
      return [start, end];
    case "curved": {
      const control = curveControl(start, end, bend, leanOf(line));
      return Array.from({ length: CURVE_STEPS + 1 }, (_, step) => {
        const t = step / CURVE_STEPS;
        const blend = (a: number, b: number, c: number) =>
          (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t ** 2 * c;
        return { x: blend(start.x, control.x, end.x), y: blend(start.y, control.y, end.y) };
      });
    }
    case "elbow": {
      const turnX = start.x + (end.x - start.x) * bend;
      const turnY = start.y + (end.y - start.y) * bend;
      const turns =
        elbowAxis(line) === "x"
          ? [{ x: turnX, y: start.y }, { x: turnX, y: end.y }]
          : [{ x: start.x, y: turnY }, { x: end.x, y: turnY }];
      const path = [start, ...turns, end];
      // Without the corners that fall on the one before.
      const corners = path.filter((point, index) => {
        const last = path[index - 1];
        return !last || Math.hypot(point.x - last.x, point.y - last.y) > 1e-6;
      });
      return corners.length > 1 ? corners : [start, end];
    }
  }
}

/** Where to grab a bent line to bend it differently, in world coordinates. */
export function bendHandleOf(line: LineElement): Vec | null {
  if (routeOf(line) === "straight") return null;
  const [start, end] = endsOf(line);
  const bend = bendOf(line);
  if (line.route === "curved") {
    const control = curveControl(start, end, bend, leanOf(line));
    return {
      x: (start.x + end.x) / 4 + control.x / 2,
      y: (start.y + end.y) / 4 + control.y / 2,
    };
  }
  return elbowAxis(line) === "x"
    ? { x: start.x + (end.x - start.x) * bend, y: (start.y + end.y) / 2 }
    : { x: (start.x + end.x) / 2, y: start.y + (end.y - start.y) * bend };
}

/** Bends a line so that its handle is as close as possible to a world point. */
export function bendTo(line: LineElement, point: Vec): LineElement {
  const [start, end] = endsOf(line);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  let bend: number;
  if (line.route === "curved") {
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared === 0) return line;
    const offX = point.x - (start.x + end.x) / 2;
    const offY = point.y - (start.y + end.y) / 2;
    bend = clamp((offY * dx - offX * dy) / lengthSquared, -MAX_CURVE, MAX_CURVE);
  } else if (line.route === "elbow") {
    const axis = elbowAxis(line);
    const room = axis === "x" ? dx : dy;
    if (room === 0) return line;
    bend = clamp((point[axis] - start[axis]) / room, 0, 1);
  } else {
    return line;
  }
  return bend === bendOf(line) ? line : { ...line, bend };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
