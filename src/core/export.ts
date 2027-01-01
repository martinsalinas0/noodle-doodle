import { PEN_WIDTH_SCALE } from "./elements";
import { arrowHead, boundsOf, expandRect, type Rect } from "./geometry";
import type { DoodleElement, Size } from "./types";

const EXPORT_SCALE = 2;
const EXPORT_PADDING = 20;
/** Browsers refuse canvases with a longer side than this. */
const MAX_SIDE = 16384;

/** Everything an element's strokes may touch, which is a little more than its own bounds. */
export function visualBounds(element: DoodleElement): Rect {
  const { type, x, y, width, height, strokeWidth } = element;
  if (type === "pen") return expandRect(element, (strokeWidth * PEN_WIDTH_SCALE) / 2);
  if (type === "image") return expandRect(element, 1);
  if (type === "text") return expandRect(element, element.fontSize / 4);

  // Sketchy lines wander off course, and long ones also bend.
  const wobble = 4 + Math.max(width, height) / 100;
  const margin = strokeWidth / 2 + wobble;
  if (type !== "arrow") return expandRect(element, margin);
  const head = arrowHead(...element.points).map((point) => ({ x: x + point.x, y: y + point.y }));
  return expandRect(boundsOf([{ x, y }, { x: x + width, y: y + height }, ...head]), margin);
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
