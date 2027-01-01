import { FILL_GAP, hasFill } from "./elements";
import type { BaseElement, Camera, DoodleElement, DoodleFile, Point } from "./types";

export type ParsedBoard =
  | { ok: true; elements: DoodleElement[] }
  | { ok: false; error: string };

// Far beyond any real drawing. Without limits, a broken file could freeze the page
// while it tries to sketch a shape billions of units wide.
const MAX_POSITION = 1e7;
const MAX_SIZE = 1e6;
const MAX_STROKE_WIDTH = 1000;

/** In bytes. Several times more than a browser can autosave. */
export const MAX_FILE_SIZE = 20_000_000;
/** In roughly the number of lines to draw. About 8,000 filled shapes of an ordinary size. */
const MAX_DRAWING_WORK = 500_000;
const WORK_PER_ELEMENT = 10;
const WORK_PER_WRAPPED_LINE = 10;

export function serializeBoard(elements: readonly DoodleElement[]): string {
  const file: DoodleFile = { version: 1, elements: [...elements] };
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
  return { ok: true, elements };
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
      return { ...base, type: data.type };
    case "line":
    case "arrow": {
      const [start, end, ...extra] = parsePoints(data.points) ?? [];
      if (!start || !end || extra.length > 0) return null;
      return { ...base, type: data.type, points: [start, end] };
    }
    case "pen": {
      const points = parsePoints(data.points);
      return points && points.length > 0 ? { ...base, type: "pen", points } : null;
    }
    case "text": {
      const { text, fontSize, wrapWidth, minHeight } = data;
      if (
        typeof text !== "string" ||
        !isNumber(fontSize, 0.01, MAX_SIZE) ||
        !(wrapWidth === undefined || isNumber(wrapWidth, 0.01, MAX_SIZE)) ||
        !(minHeight === undefined || isNumber(minHeight, 0, MAX_SIZE))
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
      };
    }
    default:
      return null;
  }
}

function parseBase(data: Record<string, unknown>): BaseElement | null {
  const { id, x, y, width, height, strokeColor, fillColor, strokeWidth, opacity, seed } = data;
  // Boards from before solid fills existed don't say.
  const { fillStyle = "sketchy" } = data;
  if (
    typeof id !== "string" ||
    id === "" ||
    !isNumber(x, -MAX_POSITION, MAX_POSITION) ||
    !isNumber(y, -MAX_POSITION, MAX_POSITION) ||
    !isNumber(width, 0, MAX_SIZE) ||
    !isNumber(height, 0, MAX_SIZE) ||
    !isColor(strokeColor) ||
    !(fillColor === null || isColor(fillColor)) ||
    !(fillStyle === "sketchy" || fillStyle === "solid") ||
    !isNumber(strokeWidth, 0.01, MAX_STROKE_WIDTH) ||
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
    opacity,
    seed,
  };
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown, min = -Infinity, max = Infinity): value is number {
  return Number.isFinite(value) && (value as number) >= min && (value as number) <= max;
}

function isColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}
