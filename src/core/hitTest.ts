import { PEN_WIDTH_SCALE } from "./elements";
import {
  distanceToPath,
  expandRect,
  isInsideShape,
  outlineOf,
  rectHasPoint,
} from "./geometry";
import { headOf, toLocal } from "./rotation";
import { routePath } from "./route";
import type { DoodleElement, Vec } from "./types";

/** The topmost element under `point`. `tolerance` is in world units. */
export function findElementAt(
  elements: readonly DoodleElement[],
  point: Vec,
  tolerance: number,
): DoodleElement | undefined {
  return elements.findLast((element) => hitsElement(element, point, tolerance));
}

/** Filled shapes and text are hit anywhere inside, everything else on its strokes. */
export function hitsElement(element: DoodleElement, point: Vec, tolerance: number): boolean {
  const local = toLocal(element, point);
  const { width, height, strokeWidth } = element;
  const bounds = { x: 0, y: 0, width, height };
  const reach = tolerance + strokeWidth / 2;

  switch (element.type) {
    case "text":
    case "image":
      return rectHasPoint(expandRect(bounds, tolerance), local);
    case "rectangle":
    case "ellipse":
    case "diamond":
    case "note": {
      // Skips measuring the outline of shapes that are nowhere near.
      if (!rectHasPoint(expandRect(bounds, reach), local)) return false;
      const size = { width, height };
      if (element.fillColor !== null && isInsideShape(element.type, size, local)) return true;
      return distanceToPath(local, outlineOf(element.type, size)) <= reach;
    }
    case "line":
      return distanceToPath(local, routePath(element)) <= reach;
    case "arrow": {
      const line = distanceToPath(local, routePath(element));
      return Math.min(line, distanceToPath(local, headOf(element))) <= reach;
    }
    case "pen": {
      const penReach = tolerance + (strokeWidth * PEN_WIDTH_SCALE) / 2;
      return (
        rectHasPoint(expandRect(bounds, penReach), local) &&
        distanceToPath(local, element.points) <= penReach
      );
    }
  }
}
