import { PEN_WIDTH_SCALE } from "./elements";
import { boundsOf, expandRect, type Rect } from "./geometry";
import { angleOf, headOf, isLine, rotatedBounds } from "./rotation";
import { routePath } from "./route";
import type { DoodleElement, Size } from "./types";

const EXPORT_SCALE = 2;
const EXPORT_PADDING = 20;
/** Browsers refuse canvases with a longer side than this. */
const MAX_SIDE = 16384;

/** Everything an element's strokes may touch, which is a little more than its own bounds. */
export function visualBounds(element: DoodleElement): Rect {
  const { x, y, width, height, strokeWidth } = element;

  // Sketchy lines wander off course, and long ones also bend.
  const wobble = 4 + Math.max(width, height) / 100;
  const margin = strokeWidth / 2 + wobble;
  if (isLine(element)) {
    const head = element.type === "arrow" ? headOf(element) : [];
    const bounds = boundsOf([...routePath(element), ...head]);
    return expandRect({ ...bounds, x: x + bounds.x, y: y + bounds.y }, margin);
  }
  const level = { x, y, width, height };
  const around = (space: number) => rotatedBounds(expandRect(level, space), angleOf(element));
  if (element.type === "pen") return around((strokeWidth * PEN_WIDTH_SCALE) / 2);
  if (element.type === "image") return around(1);
  if (element.type === "text") return around(element.fontSize / 4);
  return around(margin);
}

/** The area a picture of the board should cover, in world coordinates. */
export function exportBounds(elements: readonly DoodleElement[]): Rect {
  const corners = elements.map(visualBounds).flatMap(({ x, y, width, height }) => [
    { x, y },
    { x: x + width, y: y + height },
  ]);
  return expandRect(boundsOf(corners), EXPORT_PADDING);
}

/** Pixel size of the picture: 2x, or less if that would be more than `maxPixels`. */
export function exportSize({ width, height }: Size, maxPixels: number): Size & { scale: number } {
  const scale = Math.min(
    EXPORT_SCALE,
    MAX_SIDE / Math.max(width, height),
    Math.sqrt(maxPixels / (width * height)),
  );
  return {
    scale,
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}
