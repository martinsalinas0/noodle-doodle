import { canHoldArrows } from "./attachments";
import { FILL_GAP, hasFill } from "./elements";
import { MAX_CURVE } from "./route";
import { withBindings } from "./transform";
import type { BaseElement, Binding, Camera, DoodleElement, DoodleFile, Point } from "./types";

export type ParsedBoard =
  | { ok: true; elements: DoodleElement[]; images: ReadonlyMap<string, string> }
  | { ok: false; error: string };

// Far beyond any real drawing. Without limits, a broken file could freeze the page
// while it tries to sketch a shape billions of units wide.
const MAX_POSITION = 1e7;
const MAX_SIZE = 1e6;
const MAX_STROKE_WIDTH = 1000;

/** In bytes. Room for plenty of pictures. */
export const MAX_FILE_SIZE = 40_000_000;
/** In roughly the number of lines to draw. About 8,000 filled shapes of an ordinary size. */
const MAX_DRAWING_WORK = 500_000;
const WORK_PER_ELEMENT = 10;
const WORK_PER_WRAPPED_LINE = 10;
/** Pictures take a lot of memory. */
const WORK_PER_IMAGE = 2000;
const MAX_ID_LENGTH = 200;
/** The only kinds the app makes. In particular not SVG, which can hold more than a picture. */
const IMAGE_DATA = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i;

export function serializeBoard(
  elements: readonly DoodleElement[],
  images?: ReadonlyMap<string, string>,
): string {
  const file: DoodleFile = { version: 1, elements: [...elements] };
  if (images && images.size > 0) file.images = Object.fromEntries(images);
  return JSON.stringify(file);
}

/** Reads a board file, which could hold anything. Either all of it is valid or none is used. */
export function parseBoard(text: string): ParsedBoard {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "it isn't a JSON file" };
  }
  if (!isRecord(data) || !Array.isArray(data.elements) || typeof data.version !== "number") {
    return { ok: false, error: "it isn't a Noodle Doodle board" };
  }
  if (data.version !== 1) {
    return { ok: false, error: "it was made by a different version of Noodle Doodle" };
  }

  const elements: DoodleElement[] = [];
  const ids = new Set<string>();
  for (const [index, item] of data.elements.entries()) {
    const element = parseElement(item);
    if (!element || ids.has(element.id)) {
      return { ok: false, error: `item ${index + 1} is damaged` };
    }
    ids.add(element.id);
    elements.push(element);
  }

  const images = new Map<string, string>();
  for (const [id, image] of Object.entries(isRecord(data.images) ? data.images : {})) {
    if (typeof image !== "string" || !IMAGE_DATA.test(image)) {
      return { ok: false, error: "one of its pictures is damaged" };
    }
    images.set(id, image);
  }
  return { ok: true, elements: dropBrokenLinks(elements), images };
}

/** Frees text and arrows from elements that aren't there or can't hold them. */
function dropBrokenLinks(elements: DoodleElement[]): DoodleElement[] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const labeled = new Set<string>();
  return elements.map((element) => {
    if (element.type === "text" && element.containerId !== undefined) {
      const { containerId, ...rest } = element;
      const container = byId.get(containerId);
      if (container && hasFill(container.type) && !labeled.has(containerId)) {
        labeled.add(containerId);
        return element;
      }
      return rest;
    }
    if (element.type === "arrow") {
      const { startBinding, endBinding } = element;
      const check = (binding?: Binding) => {
        const target = binding && byId.get(binding.id);
        return target && canHoldArrows(target) ? binding : undefined;
      };
      if (startBinding === check(startBinding) && endBinding === check(endBinding)) return element;
      return withBindings(element, check(startBinding), check(endBinding));
    }
    return element;
  });
}

/**
 * Reads a board file from outside. Unlike a saved board, which must always open again, it is
 * refused if drawing it would freeze the page.
 */
export function parseImportedBoard(text: string): ParsedBoard {
  const board = parseBoard(text);
  if (!board.ok) return board;
  const work = board.elements.reduce((total, element) => total + drawingWork(element), 0);
  return work > MAX_DRAWING_WORK ? { ok: false, error: "it's too big to draw" } : board;
}

function drawingWork(element: DoodleElement): number {
  let work = WORK_PER_ELEMENT;
  if (element.type === "pen") work += element.points.length;
  if (element.type === "text") {
    const { text, fontSize, wrapWidth } = element;
    work += text.length;
    if (wrapWidth !== undefined) {
      // At most one line per letter, for letters about half as wide as they are tall.
      const lines = text.length * Math.min(1, fontSize / 2 / wrapWidth);
      work += lines * WORK_PER_WRAPPED_LINE;
    }
  }
  if (element.type === "image") work += WORK_PER_IMAGE;
  const { fillColor, fillStyle } = element;
  if (hasFill(element.type) && fillColor !== null && fillStyle === "sketchy") {
    work += (element.width + element.height) / FILL_GAP;
  }
  return work;
}

export function parseCamera(text: string, minZoom: number, maxZoom: number): Camera | null {
  try {
    const data: unknown = JSON.parse(text);
    if (!isRecord(data)) return null;
    const { x, y, zoom } = data;
    if (!isNumber(x) || !isNumber(y) || !isNumber(zoom, minZoom, maxZoom)) return null;
    return { x, y, zoom };
  } catch {
    return null;
  }
}

/** Copies only the known fields, so nothing unexpected gets onto the board. */
function parseElement(data: unknown): DoodleElement | null {
  if (!isRecord(data)) return null;
  const base = parseBase(data);
  if (!base) return null;

  switch (data.type) {
    case "rectangle":
    case "ellipse":
    case "diamond":
    case "note":
      return { ...base, type: data.type };
    case "line":
    case "arrow": {
      const [start, end, ...extra] = parsePoints(data.points) ?? [];
      if (!start || !end || extra.length > 0) return null;
      const startBinding = parseBinding(data.startBinding);
      const endBinding = parseBinding(data.endBinding);
      if (startBinding === null || endBinding === null) return null;
      const { route, bend, lean, axis } = data;
      if (
        !isOneOf(route, [undefined, "straight", "curved", "elbow"]) ||
        !(bend === undefined || isNumber(bend, -MAX_CURVE, MAX_CURVE)) ||
        !(lean === undefined || isNumber(lean, -MAX_CURVE, MAX_CURVE)) ||
        // An elbow can only turn between its ends.
        (route === "elbow" && typeof bend === "number" && (bend < 0 || bend > 1)) ||
        !isOneOf(axis, [undefined, "x", "y"])
      ) {
        return null;
      }
      const line = {
        ...base,
        type: data.type,
        points: [start, end] as [Point, Point],
        ...(route !== undefined && { route }),
        ...(bend !== undefined && { bend }),
        ...(lean !== undefined && { lean }),
        ...(axis !== undefined && { axis }),
      };
      // Turned by moving the ends instead.
      delete line.angle;
      return data.type === "line" ? line : withBindings(line, startBinding, endBinding);
    }
    case "pen": {
      const points = parsePoints(data.points);
      return points && points.length > 0 ? { ...base, type: "pen", points } : null;
    }
    case "text": {
      const { text, fontSize, wrapWidth, minHeight, containerId, font, textAlign } = data;
      if (
        typeof text !== "string" ||
        !isNumber(fontSize, 0.01, MAX_SIZE) ||
        !(wrapWidth === undefined || isNumber(wrapWidth, 0.01, MAX_SIZE)) ||
        !(minHeight === undefined || isNumber(minHeight, 0, MAX_SIZE)) ||
        !(containerId === undefined || isId(containerId)) ||
        !isOneOf(font, [undefined, "hand", "plain"]) ||
        !isOneOf(textAlign, [undefined, "left", "center", "right"])
      ) {
        return null;
      }
      return {
        ...base,
        type: "text",
        text,
        fontSize,
        ...(wrapWidth !== undefined && { wrapWidth }),
        ...(minHeight !== undefined && { minHeight }),
        ...(containerId !== undefined && { containerId }),
        ...(font !== undefined && { font }),
        ...(textAlign !== undefined && { textAlign }),
      };
    }
    case "image":
      return isId(data.imageId) ? { ...base, type: "image", imageId: data.imageId } : null;
    default:
      return null;
  }
}

function parseBase(data: Record<string, unknown>): BaseElement | null {
  const { id, x, y, width, height, strokeColor, fillColor, strokeWidth, opacity, seed } = data;
  // Boards from before these existed don't say.
  const { fillStyle = "sketchy", strokeStyle = "solid", groupId, angle, locked } = data;
  if (
    !isId(id) ||
    !isNumber(x, -MAX_POSITION, MAX_POSITION) ||
    !isNumber(y, -MAX_POSITION, MAX_POSITION) ||
    !isNumber(width, 0, MAX_SIZE) ||
    !isNumber(height, 0, MAX_SIZE) ||
    !isColor(strokeColor) ||
    !(fillColor === null || isColor(fillColor)) ||
    !(fillStyle === "sketchy" || fillStyle === "solid") ||
    !isNumber(strokeWidth, 0.01, MAX_STROKE_WIDTH) ||
    !(strokeStyle === "solid" || strokeStyle === "dashed" || strokeStyle === "dotted") ||
    !(groupId === undefined || isId(groupId)) ||
    !(angle === undefined || isNumber(angle, -Math.PI, Math.PI)) ||
    !(locked === undefined || locked === true) ||
    !isNumber(opacity, 0, 1) ||
    !isNumber(seed, 1, 2 ** 31) ||
    !Number.isInteger(seed)
  ) {
    return null;
  }
  return {
    id,
    x,
    y,
    width,
    height,
    strokeColor,
    fillColor,
    fillStyle,
    strokeWidth,
    strokeStyle,
    opacity,
    seed,
    ...(groupId !== undefined && { groupId }),
    ...(angle !== undefined && { angle }),
    ...(locked !== undefined && { locked }),
  };
}

/** Undefined if there is none, and null if it is damaged. */
function parseBinding(data: unknown): Binding | undefined | null {
  if (data === undefined) return undefined;
  if (!isRecord(data)) return null;
  const { id, x, y } = data;
  return isId(id) && isNumber(x, 0, 1) && isNumber(y, 0, 1) ? { id, x, y } : null;
}

function parsePoints(data: unknown): Point[] | null {
  if (!Array.isArray(data)) return null;
  const points: Point[] = [];
  for (const item of data) {
    if (!isRecord(item)) return null;
    const { x, y, pressure } = item;
    if (!isNumber(x, -MAX_SIZE, MAX_SIZE) || !isNumber(y, -MAX_SIZE, MAX_SIZE)) return null;
    if (pressure === undefined) points.push({ x, y });
    else if (isNumber(pressure, 0, 1)) points.push({ x, y, pressure });
    else return null;
  }
  return points;
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value !== "" && value.length <= MAX_ID_LENGTH;
}

function isOneOf<const T>(value: unknown, options: readonly T[]): value is T {
  return (options as readonly unknown[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown, min = -Infinity, max = Infinity): value is number {
  return Number.isFinite(value) && (value as number) >= min && (value as number) <= max;
}

function isColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}
