import { boundsOf } from "./geometry";
import type { BaseElement, DoodleElement, Point, Vec } from "./types";

export type ElementStyle = Pick<
  BaseElement,
  "strokeColor" | "fillColor" | "strokeWidth" | "opacity"
>;

/** Everything about an element that stays the same while it is being dragged out. */
export type ElementIdentity = ElementStyle & Pick<BaseElement, "id" | "seed">;

export const DEFAULT_STYLE: ElementStyle = {
  strokeColor: "#1f1d1a",
  fillColor: null,
  strokeWidth: 2,
  opacity: 1,
};

/** A pen stroke is drawn this much thicker than its strokeWidth, which it then varies. */
export const PEN_WIDTH_SCALE = 2.5;

/** Drags shorter than this many screen pixels are treated as accidental clicks. */
const MIN_DRAG = 4;
const MAX_SEED = 2 ** 31 - 1;

export function createIdentity(style: ElementStyle): ElementIdentity {
  return { ...style, id: createId(), seed: createSeed() };
}

/** Never 0, which roughjs would treat as "random every time". */
export function createSeed(random: () => number = Math.random): number {
  return 1 + Math.floor(random() * (MAX_SEED - 1));
}

/** Not crypto.randomUUID, which is missing when testing on a phone over plain http. */
export function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createBox(
  type: "rectangle" | "ellipse",
  identity: ElementIdentity,
  start: Vec,
  end: Vec,
): DoodleElement {
  return { ...identity, type, ...boundsOf([start, end]) };
}

export function createLine(
  type: "line" | "arrow",
  identity: ElementIdentity,
  start: Vec,
  end: Vec,
): DoodleElement {
  const bounds = boundsOf([start, end]);
  return {
    ...identity,
    type,
    ...bounds,
    points: [relativeTo(bounds, start), relativeTo(bounds, end)],
  };
}

export function createPen(identity: ElementIdentity, worldPoints: readonly Point[]): DoodleElement {
  const bounds = boundsOf(worldPoints);
  return {
    ...identity,
    type: "pen",
    ...bounds,
    points: worldPoints.map((point) => relativeTo(bounds, point)),
  };
}

function relativeTo(origin: Vec, point: Point): Point {
  return { ...point, x: point.x - origin.x, y: point.y - origin.y };
}

/** True for shapes left by a stray click. A pen dot is deliberate, so it always counts. */
export function isAccidental(element: DoodleElement, zoom: number): boolean {
  const { type, width, height } = element;
  if (type === "pen") return false;
  const isFlatBox = (type === "rectangle" || type === "ellipse") && (width === 0 || height === 0);
  return isFlatBox || Math.hypot(width, height) * zoom < MIN_DRAG;
}
