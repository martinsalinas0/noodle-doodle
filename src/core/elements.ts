import { boundsOf, type Rect } from "./geometry";
import type { BaseElement, DoodleElement, Point, TextElement, Vec } from "./types";

export type ElementStyle = Pick<
  BaseElement,
  "strokeColor" | "fillColor" | "fillStyle" | "strokeWidth" | "strokeStyle" | "opacity"
>;

/** Every choice in the style panel. Only text elements have a font size. */
export type StyleChoices = ElementStyle & { fontSize: number };

/** Everything about an element that stays the same while it is being dragged out. */
export type ElementIdentity = ElementStyle & Pick<BaseElement, "id" | "seed">;

export const DEFAULT_STYLE: StyleChoices = {
  strokeColor: "#1f1d1a",
  fillColor: null,
  fillStyle: "sketchy",
  strokeWidth: 2,
  strokeStyle: "solid",
  opacity: 1,
  fontSize: 28,
};

/** A pen stroke is drawn this much thicker than its strokeWidth, which it then varies. */
export const PEN_WIDTH_SCALE = 2.5;

/** Distance between the pencil lines of a fill. */
export const FILL_GAP = 6;

/**
 * Distance between lines of text, as a multiple of the font size. Patrick Hand's letters need
 * about 1.36. Any less and they would spill out of the text editor.
 */
export const TEXT_LINE_HEIGHT = 1.4;

/** Drags shorter than this many screen pixels are treated as accidental clicks. */
const MIN_DRAG = 4;
const MAX_SEED = 2 ** 31 - 1;

export function createIdentity(style: ElementStyle): ElementIdentity {
  // Picked one by one, since the style may hold choices that only matter to some elements.
  const { strokeColor, fillColor, fillStyle, strokeWidth, strokeStyle, opacity } = style;
  return {
    strokeColor,
    fillColor,
    fillStyle,
    strokeWidth,
    strokeStyle,
    opacity,
    id: createId(),
    seed: createSeed(),
  };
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
  type: "rectangle" | "ellipse" | "diamond",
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

export function createImage(identity: ElementIdentity, imageId: string, bounds: Rect): DoodleElement {
  return { ...identity, type: "image", ...bounds, imageId };
}

/** Empty text whose first line is centered on `position`. Its width is set once it is typed. */
export function createText(
  identity: ElementIdentity,
  position: Vec,
  fontSize: number = DEFAULT_STYLE.fontSize,
): TextElement {
  const height = fontSize * TEXT_LINE_HEIGHT;
  return {
    ...identity,
    type: "text",
    x: position.x,
    y: position.y - height / 2,
    width: 0,
    height,
    text: "",
    fontSize,
  };
}

/** Whether the fill color makes any difference to this type of element. */
export function hasFill(type: DoodleElement["type"]): boolean {
  return type === "rectangle" || type === "ellipse" || type === "diamond";
}

/** Whether a style choice makes any difference to this type of element. */
export function appliesTo(key: keyof StyleChoices, type: DoodleElement["type"]): boolean {
  if (key === "fillColor" || key === "fillStyle") return hasFill(type);
  if (key === "strokeColor") return type !== "image";
  if (key === "strokeWidth") return type !== "text" && type !== "image";
  if (key === "strokeStyle") return hasFill(type) || type === "line" || type === "arrow";
  if (key === "fontSize") return type === "text";
  return true;
}

/** Returns the same element if the change makes no difference to it. */
export function restyleElement<T extends DoodleElement>(
  element: T,
  change: Partial<StyleChoices>,
): T {
  const current = element as Partial<StyleChoices>;
  const relevant = Object.fromEntries(
    Object.entries(change).filter(
      ([key, value]) =>
        appliesTo(key as keyof StyleChoices, element.type) &&
        current[key as keyof StyleChoices] !== value,
    ),
  );
  return Object.keys(relevant).length > 0 ? { ...element, ...relevant } : element;
}

function relativeTo(origin: Vec, point: Point): Point {
  return { ...point, x: point.x - origin.x, y: point.y - origin.y };
}

/** True for shapes left by a stray click. A pen dot is deliberate, so it always counts. */
export function isAccidental(element: DoodleElement, zoom: number): boolean {
  const { type, width, height } = element;
  if (type === "pen") return false;
  const isFlatBox = hasFill(type) && (width === 0 || height === 0);
  return isFlatBox || Math.hypot(width, height) * zoom < MIN_DRAG;
}
