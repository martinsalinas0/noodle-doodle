import { getStroke } from "perfect-freehand";
import rough from "roughjs";
import type { Drawable, Options } from "roughjs/bin/core";
import { FILL_GAP, PEN_WIDTH_SCALE } from "../core/elements";
import { arrowHead } from "../core/geometry";
import { themeColor, type Theme } from "../core/theme";
import type { DoodleElement, Point } from "../core/types";
import { paintText } from "./textLayout";

type Painter = (ctx: CanvasRenderingContext2D) => void;

/** Thickness of the fill's pencil lines. Fixed, so thick outlines don't change it. */
const FILL_WEIGHT = 3;

const generator = rough.generator();

/** Elements are never mutated, so the same object always looks the same within a theme. */
const painters: Record<Theme, WeakMap<DoodleElement, Painter>> = {
  light: new WeakMap(),
  dark: new WeakMap(),
};

/** Draws one element. The context must already be in world coordinates. */
export function drawElement(
  ctx: CanvasRenderingContext2D,
  element: DoodleElement,
  theme: Theme,
): void {
  let paint = painters[theme].get(element);
  if (!paint) {
    paint = createPainter(element, theme);
    painters[theme].set(element, paint);
  }
  ctx.save();
  ctx.translate(element.x, element.y);
  ctx.globalAlpha = element.opacity;
  paint(ctx);
  ctx.restore();
}

/** Builds shapes around (0, 0), so moving an element can't change how its sketch looks. */
function createPainter(element: DoodleElement, theme: Theme): Painter {
  const { width, height } = element;
  const strokeColor = themeColor(element.strokeColor, theme);
  const options: Options = {
    seed: element.seed,
    stroke: strokeColor,
    strokeWidth: element.strokeWidth,
    fill: element.fillColor === null ? undefined : themeColor(element.fillColor, theme),
    fillStyle: element.fillStyle === "solid" ? "solid" : "hachure",
    hachureGap: FILL_GAP,
    fillWeight: FILL_WEIGHT,
  };
  switch (element.type) {
    case "rectangle":
      return paintDrawables([generator.rectangle(0, 0, width, height, options)]);
    case "ellipse":
      return paintDrawables([
        generator.ellipse(width / 2, height / 2, width, height, options),
      ]);
    case "line":
    case "arrow": {
      const [start, end] = element.points;
      // Keep the sketchy strokes attached to the exact endpoints.
      const lineOptions: Options = { ...options, fill: undefined, preserveVertices: true };
      const drawables = [generator.line(start.x, start.y, end.x, end.y, lineOptions)];
      if (element.type === "arrow") {
        const head = arrowHead(start, end).map(({ x, y }): [number, number] => [x, y]);
        drawables.push(generator.linearPath(head, lineOptions));
      }
      return paintDrawables(drawables);
    }
    case "pen":
      return paintPen(element.points, strokeColor, element.strokeWidth);
    case "text":
      return (ctx) => {
        ctx.fillStyle = strokeColor;
        paintText(ctx, element);
      };
  }
}

/** Turns the sketch into native paths once, which are much faster to draw again. */
function paintDrawables(drawables: Drawable[]): Painter {
  const paths = drawables
    .flatMap((drawable) => generator.toPaths(drawable))
    .map(({ d, ...style }) => ({ path: new Path2D(d), ...style }));
  return (ctx) => {
    for (const { path, stroke, strokeWidth, fill } of paths) {
      // Solid fills are the only filled paths. Everything else is a stroke, pencil lines included.
      if (fill && fill !== "none") {
        ctx.fillStyle = fill;
        ctx.fill(path);
        continue;
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.stroke(path);
    }
  };
}

function paintPen(points: readonly Point[], color: string, strokeWidth: number): Painter {
  const hasPressure = points.some((point) => point.pressure !== undefined);
  const outline = getStroke(
    points.map(({ x, y, pressure = 0.5 }) => [x, y, pressure]),
    { size: strokeWidth * PEN_WIDTH_SCALE, simulatePressure: !hasPressure, last: true },
  );
  const path = smoothClosedPath(outline);
  return (ctx) => {
    ctx.fillStyle = color;
    ctx.fill(path);
  };
}

/** Curves through the midpoints of the outline, which hides its corners. */
function smoothClosedPath(outline: number[][]): Path2D {
  const path = new Path2D();
  outline.forEach(([x = 0, y = 0], index) => {
    const [nextX = 0, nextY = 0] = outline[(index + 1) % outline.length] ?? [];
    const midX = (x + nextX) / 2;
    const midY = (y + nextY) / 2;
    if (index === 0) path.moveTo(midX, midY);
    else path.quadraticCurveTo(x, y, midX, midY);
  });
  path.closePath();
  return path;
}
