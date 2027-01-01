import { boundsOf, type Rect } from "./geometry";
import type {
  BaseElement,
  DoodleElement,
  LineElement,
  LineRoute,
  Point,
  TextAlign,
  TextElement,
  TextFont,
  Vec,
} from "./types";

export type ElementStyle = Pick<
  BaseElement,
  "strokeColor" | "fillColor" | "fillStyle" | "strokeWidth" | "strokeStyle" | "opacity"
>;

/** Every choice in the style panel. Some only exist on text or lines. */
export type StyleChoices = ElementStyle & {
  fontSize: number;
  font: TextFont;
  textAlign: TextAlign;
  route: LineRoute;
};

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
  font: "hand",
  textAlign: "left",
  route: "straight",
};

const NOTE_SIZE = 180;
export const NOTE_COLOR = "#ffd24a";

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
  type: "rectangle" | "ellipse" | "diamond" | "note",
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
): LineElement {
  const bounds = boundsOf([start, end]);
  return {
    ...identity,
    type,
    ...bounds,
    points: [relativeTo(bounds, start), relativeTo(bounds, end)],
  };
}

/** A sticky note with its middle at `center`. */
export function createNote(identity: ElementIdentity, center: Vec): DoodleElement {
  const half = NOTE_SIZE / 2;
  return {
    ...createBox(
      "note",
      identity,
      { x: center.x - half, y: center.y - half },
      { x: center.x + half, y: center.y + half },
    ),
    fillColor: identity.fillColor ?? NOTE_COLOR,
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
  return type === "rectangle" || type === "ellipse" || type === "diamond" || type === "note";
}

/** Whether a style choice makes any difference to this type of element. */
export function appliesTo(key: keyof StyleChoices, type: DoodleElement["type"]): boolean {
  const isLine = type === "line" || type === "arrow";
  switch (key) {
    case "fillColor":
      return hasFill(type);
    case "opacity":
      return true;
    case "strokeColor":
      return type !== "image" && type !== "note";
    case "strokeWidth":
      return type !== "text" && type !== "image" && type !== "note";
    case "fillStyle":
      return hasFill(type) && type !== "note";
    case "strokeStyle":
      return isLine || (hasFill(type) && type !== "note");
    case "route":
      return isLine;
    default:
      return type === "text";
  }
}

/** Choices that elements leave out while they have the usual value. */
function usualChoice(key: string, element: DoodleElement): unknown {
  if (key === "font") return DEFAULT_STYLE.font;
  if (key === "route") return DEFAULT_STYLE.route;
  const isLabel = element.type === "text" && element.containerId !== undefined;
  return key === "textAlign" ? (isLabel ? "center" : DEFAULT_STYLE.textAlign) : undefined;
}

/** What an element uses for a style choice, whether or not it says so. */
export function styleOf<K extends keyof StyleChoices>(
  element: DoodleElement,
  key: K,
): StyleChoices[K] {
  const chosen = (element as Partial<StyleChoices>)[key];
  return (chosen ?? usualChoice(key, element)) as StyleChoices[K];
}

/** Returns the same element if the change makes no difference to it. */
export function restyleElement<T extends DoodleElement>(
  element: T,
  change: Partial<StyleChoices>,
): T {
  const relevant = Object.entries(change).filter(
    ([key, value]) =>
      appliesTo(key as keyof StyleChoices, element.type) &&
      styleOf(element, key as keyof StyleChoices) !== value &&
      // There is no such thing as a see-through note.
      !(element.type === "note" && value === null),
  );
  if (relevant.length === 0) return element;
  const next: Record<string, unknown> = { ...element };
  for (const [key, value] of relevant) {
    if (value === usualChoice(key, element)) delete next[key];
    else next[key] = value;
    // The same bend would mean something else on another kind of line.
    if (key === "route") {
      delete next.bend;
      delete next.lean;
    }
  }
  return next as T;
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
