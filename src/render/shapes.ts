import { getStroke } from "perfect-freehand";
import rough from "roughjs";
import type { Drawable, Options } from "roughjs/bin/core";
import { FILL_GAP, PEN_WIDTH_SCALE } from "../core/elements";
import { arrowHead, diamondCorners } from "../core/geometry";
import { themeColor, type Theme } from "../core/theme";
import type { DoodleElement, Point, StrokeStyle } from "../core/types";

/** One path of a sketch, either filled or stroked. The screen and every export draw these. */
export type SketchPath =
  | { kind: "fill"; d: string; color: string }
  | { kind: "stroke"; d: string; color: string; width: number; dash: number[] };

/** Thickness of the fill's pencil lines. Fixed, so thick outlines don't change it. */
const FILL_WEIGHT = 3;

const generator = rough.generator();

/** Built around (0, 0), so moving an element can't change how its sketch looks. */
export function sketch(element: DoodleElement, theme: Theme): SketchPath[] {
  const { width, height, strokeWidth, strokeStyle } = element;
  const color = themeColor(element.strokeColor, theme);
  const dash = dashPattern(strokeStyle, strokeWidth);
  const options: Options = {
    seed: element.seed,
    stroke: color,
    strokeWidth,
    fill: element.fillColor === null ? undefined : themeColor(element.fillColor, theme),
    fillStyle: element.fillStyle === "solid" ? "solid" : "hachure",
    hachureGap: FILL_GAP,
    fillWeight: FILL_WEIGHT,
    // A second wobbly line would fill in the gaps.
    disableMultiStroke: strokeStyle !== "solid",
  };

  switch (element.type) {
    case "rectangle":
      return toPaths(generator.rectangle(0, 0, width, height, options), dash);
    case "ellipse":
      return toPaths(generator.ellipse(width / 2, height / 2, width, height, options), dash);
    case "diamond": {
      const corners = diamondCorners(element).map(({ x, y }): [number, number] => [x, y]);
      return toPaths(generator.polygon(corners, options), dash);
    }
    case "line":
    case "arrow": {
      const [start, end] = element.points;
      // Keep the sketchy strokes attached to the exact endpoints.
      const lineOptions: Options = { ...options, fill: undefined, preserveVertices: true };
      const line = generator.line(start.x, start.y, end.x, end.y, lineOptions);
      if (element.type === "line") return toPaths(line, dash);
      const head = arrowHead(start, end).map(({ x, y }): [number, number] => [x, y]);
      const headOptions = { ...lineOptions, disableMultiStroke: false };
      return [
        ...toPaths(line, dash),
        ...toPaths(generator.linearPath(head, headOptions), []),
      ];
    }
    case "pen":
      return [{ kind: "fill", d: penOutline(element.points, strokeWidth), color }];
    case "text":
    case "image":
      return [];
  }
}

/** Lengths of the strokes and gaps. Round ends add the stroke's width to each stroke. */
function dashPattern(style: StrokeStyle, strokeWidth: number): number[] {
  if (style === "dashed") return [strokeWidth * 3 + 4, strokeWidth * 2.5 + 4];
  return style === "dotted" ? [0.01, strokeWidth * 2 + 3] : [];
}

function toPaths(drawable: Drawable, dash: number[]): SketchPath[] {
  return generator.toPaths(drawable).map(({ d, stroke, strokeWidth, fill }, index): SketchPath => {
    if (fill && fill !== "none") return { kind: "fill", d, color: fill };
    // The pencil lines of a fill are strokes too, but never dashed.
    const isOutline = drawable.sets[index]?.type === "path";
    return { kind: "stroke", d, color: stroke, width: strokeWidth, dash: isOutline ? dash : [] };
  });
}

function penOutline(points: readonly Point[], strokeWidth: number): string {
  const hasPressure = points.some((point) => point.pressure !== undefined);
  const outline = getStroke(
    points.map(({ x, y, pressure = 0.5 }) => [x, y, pressure]),
    { size: strokeWidth * PEN_WIDTH_SCALE, simulatePressure: !hasPressure, last: true },
  );
  return smoothClosedPath(outline);
}

/** Curves through the midpoints of the outline, which hides its corners. */
function smoothClosedPath(outline: number[][]): string {
  const parts = outline.map(([x = 0, y = 0], index) => {
    const [nextX = 0, nextY = 0] = outline[(index + 1) % outline.length] ?? [];
    const midX = (x + nextX) / 2;
    const midY = (y + nextY) / 2;
    return index === 0 ? `M${midX} ${midY}` : `Q${x} ${y} ${midX} ${midY}`;
  });
  return `${parts.join("")}Z`;
}
