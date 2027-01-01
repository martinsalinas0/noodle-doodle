import { PEN_WIDTH_SCALE } from "./elements";
import { arrowHead, distanceToPath, expandRect, rectHasPoint } from "./geometry";
import type { DoodleElement, Vec } from "./types";

/** Enough straight pieces that even a huge ellipse is followed closely. */
const ELLIPSE_STEPS = 128;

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
  const local = { x: point.x - element.x, y: point.y - element.y };
  const { width, height, strokeWidth } = element;
  const bounds = { x: 0, y: 0, width, height };
  const reach = tolerance + strokeWidth / 2;

  switch (element.type) {
    case "text":
      return rectHasPoint(expandRect(bounds, tolerance), local);
    case "rectangle":
    case "ellipse": {
      // Skips measuring the outline of shapes that are nowhere near.
      if (!rectHasPoint(expandRect(bounds, reach), local)) return false;
      const isRectangle = element.type === "rectangle";
      if (element.fillColor !== null) {
        const inside = isRectangle
          ? rectHasPoint(bounds, local)
          : isInsideEllipse(width, height, local);
        if (inside) return true;
      }
      const outline = isRectangle
        ? rectangleOutline(width, height)
        : ellipseOutline(width, height);
      return distanceToPath(local, outline) <= reach;
    }
    case "line":
      return distanceToPath(local, element.points) <= reach;
    case "arrow": {
      const head = arrowHead(...element.points);
      return Math.min(distanceToPath(local, element.points), distanceToPath(local, head)) <= reach;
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

function isInsideEllipse(width: number, height: number, { x, y }: Vec): boolean {
  if (width === 0 || height === 0) return false;
  return ((2 * x) / width - 1) ** 2 + ((2 * y) / height - 1) ** 2 <= 1;
}

function rectangleOutline(width: number, height: number): Vec[] {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
    { x: 0, y: 0 },
  ];
}

function ellipseOutline(width: number, height: number): Vec[] {
  return Array.from({ length: ELLIPSE_STEPS + 1 }, (_, step) => {
    const angle = (step / ELLIPSE_STEPS) * 2 * Math.PI;
    return {
      x: (width / 2) * (1 + Math.cos(angle)),
      y: (height / 2) * (1 + Math.sin(angle)),
    };
  });
}
